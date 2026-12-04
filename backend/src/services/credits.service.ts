import crypto from 'node:crypto';
import { prisma } from '../repositories/prisma.ts';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.ts';

export function formatCredit(c: {
  id: string;
  creditRequestId: string;
  partnerName: string;
  principalAmount: { toString(): string };
  interestRatePercent: { toString(): string } | null;
  partnerFeesAmount: { toString(): string } | null;
  totalRepayable: { toString(): string };
  remainingBalance: { toString(): string };
  currency: 'USD' | 'CDF';
  durationMonths: number;
  status: string;
  disbursedAt: Date | null;
  installments: Array<{
    id: string;
    installmentNumber: number;
    dueDate: Date;
    amountDue: { toString(): string };
    amountPaid: { toString(): string };
    currency: 'USD' | 'CDF';
    status: string;
  }>;
}) {
  return {
    id: c.id,
    creditRequestId: c.creditRequestId,
    partnerName: c.partnerName,
    principalAmount: Number(c.principalAmount.toString()),
    interestRatePercent: c.interestRatePercent ? Number(c.interestRatePercent.toString()) : null,
    partnerFeesAmount: c.partnerFeesAmount ? Number(c.partnerFeesAmount.toString()) : null,
    totalRepayableAmount: Number(c.totalRepayable.toString()),
    remainingBalance: Number(c.remainingBalance.toString()),
    currency: c.currency,
    durationMonths: c.durationMonths,
    status: c.status,
    disbursedAt: c.disbursedAt?.toISOString() ?? null,
    installments: c.installments.map((i) => ({
      id: i.id,
      installmentNumber: i.installmentNumber,
      dueDate: i.dueDate.toISOString(),
      amountDue: Number(i.amountDue.toString()),
      amountPaid: Number(i.amountPaid.toString()),
      currency: i.currency,
      status: i.status,
    })),
  };
}

export async function listUserCredits(userId: string) {
  const credits = await prisma.credit.findMany({
    where: { userId },
    include: { installments: { orderBy: { installmentNumber: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  });

  return credits.map(formatCredit);
}

export async function getCreditRepayments(userId: string, creditId: string) {
  const credit = await prisma.credit.findUnique({
    where: { id: creditId },
    include: { installments: { orderBy: { installmentNumber: 'asc' } } },
  });
  if (!credit) throw new NotFoundError('Crédit introuvable.');
  if (credit.userId !== userId) throw new ForbiddenError();

  const transactions = await prisma.paymentTransaction.findMany({
    where: { installment: { creditId } },
    orderBy: { createdAt: 'desc' },
  });

  return {
    credit: formatCredit(credit),
    transactions: transactions.map((t) => ({
      id: t.id,
      installmentId: t.installmentId,
      amount: Number(t.amount.toString()),
      currency: t.currency,
      partnerReference: t.partnerReference,
      status: t.status,
      confirmedAt: t.confirmedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
    })),
  };
}

export async function initiateInstallmentPayment(params: {
  userId: string;
  creditId: string;
  installmentId: string;
  idempotencyKey: string;
  requestedAmount?: number;
}) {
  if (!params.idempotencyKey || params.idempotencyKey.trim().length < 6) {
    throw new AppError('En-tête Idempotency-Key requis.', 400, 'IDEMPOTENCY_KEY_REQUIRED');
  }

  const existingTx = await prisma.paymentTransaction.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
  });
  if (existingTx) {
    return {
      transactionId: existingTx.id,
      partnerReference: existingTx.partnerReference,
      status: existingTx.status,
      amount: Number(existingTx.amount.toString()),
      idempotentReplay: true,
    };
  }

  const credit = await prisma.credit.findUnique({
    where: { id: params.creditId },
    include: { installments: true },
  });
  if (!credit) throw new NotFoundError('Crédit introuvable.');
  if (credit.userId !== params.userId) throw new ForbiddenError();

  const installment = credit.installments.find((i) => i.id === params.installmentId);
  if (!installment) throw new NotFoundError('Échéance introuvable.');
  if (installment.status === 'PAID') {
    throw new AppError('Cette échéance est déjà entièrement réglée.', 400, 'INSTALLMENT_ALREADY_PAID');
  }

  const remainingForInstallment =
    Number(installment.amountDue.toString()) - Number(installment.amountPaid.toString());
  const payAmount = Number((params.requestedAmount ?? remainingForInstallment).toFixed(2));
  if (payAmount <= 0 || payAmount > remainingForInstallment + 0.01) {
    throw new AppError(
      'Le montant saisi dépasse le solde dû pour cette échéance.',
      400,
      'INVALID_REPAYMENT_AMOUNT'
    );
  }

  const nextPaid = Number((Number(installment.amountPaid.toString()) + payAmount).toFixed(2));
  const nextRemainingBalance = Math.max(
    0,
    Number((Number(credit.remainingBalance.toString()) - payAmount).toFixed(2))
  );
  const installmentPaid = nextPaid >= Number(installment.amountDue.toString()) - 0.01;

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.paymentTransaction.create({
      data: {
        installmentId: installment.id,
        userId: params.userId,
        idempotencyKey: params.idempotencyKey,
        amount: payAmount,
        currency: credit.currency,
        partnerReference: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'CONFIRMED',
        confirmedAt: new Date(),
      },
    });

    await tx.repaymentSchedule.update({
      where: { id: installment.id },
      data: {
        amountPaid: nextPaid,
        status: installmentPaid ? 'PAID' : installment.status,
      },
    });

    await tx.credit.update({
      where: { id: credit.id },
      data: {
        remainingBalance: nextRemainingBalance,
        status: nextRemainingBalance <= 0.01 ? 'COMPLETED' : credit.status,
      },
    });

    await tx.notification.create({
      data: {
        userId: params.userId,
        type: 'PAYMENT',
        title: 'Remboursement enregistré',
        message: `Votre paiement de ${payAmount} ${credit.currency} a été enregistré (réf. ${payment.partnerReference}).`,
      },
    });

    return payment;
  });

  return {
    transactionId: result.id,
    partnerReference: result.partnerReference,
    status: result.status,
    amount: Number(result.amount.toString()),
    idempotentReplay: false,
  };
}

export async function listUserNotifications(userId: string) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

export async function markNotificationRead(userId: string, id: string) {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Notification introuvable.');
  if (existing.userId !== userId) throw new ForbiddenError();

  return prisma.notification.update({
    where: { id },
    data: { readAt: existing.readAt ?? new Date() },
  });
}

