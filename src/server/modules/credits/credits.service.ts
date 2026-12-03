import crypto from 'node:crypto';
import {
  CreditRequestStatus,
  CreditStatus,
  Currency,
  NotificationType,
  PaymentTransactionStatus,
  ProjectStatus,
  RepaymentInstallmentStatus,
  type CreditContract,
  type PaymentTransactionRecord,
  type RepaymentInstallment,
} from '../../../shared/contracts/index.ts';
import {
  fromCents,
  getDb,
  toCents,
  withTransaction,
  writeAuditLog,
} from '../../db/database.ts';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../common/errors.ts';
import { paymentAdapter } from '../integrations/adapters.ts';
import { createNotification } from '../notifications/notifications.service.ts';
import { getUserProfile } from '../users/users.service.ts';
import type {
  PartnerDecisionWebhookDto,
  PaymentWebhookDto,
} from './credits.dto.ts';

interface CreditRow {
  id: string;
  credit_request_id: string;
  user_id: string;
  partner_name: string;
  principal_amount_cents: number;
  interest_rate_percent: number | null;
  partner_fees_cents: number | null;
  total_repayable_cents: number;
  remaining_balance_cents: number;
  currency: Currency;
  duration_months: number;
  status: CreditStatus;
  disbursed_at: string | null;
}

interface InstallmentRow {
  id: string;
  credit_id: string;
  installment_number: number;
  due_date: string;
  amount_due_cents: number;
  amount_paid_cents: number;
  currency: Currency;
  status: RepaymentInstallmentStatus;
}

interface TransactionRow {
  id: string;
  installment_id: string;
  user_id: string;
  idempotency_key: string;
  amount_cents: number;
  currency: Currency;
  partner_reference: string | null;
  status: PaymentTransactionStatus;
  confirmed_at: string | null;
  created_at: string;
}

function mapCredit(row: CreditRow): CreditContract {
  return {
    id: row.id,
    creditRequestId: row.credit_request_id,
    userId: row.user_id,
    partnerName: row.partner_name,
    principalAmount: fromCents(row.principal_amount_cents),
    interestRatePercent: row.interest_rate_percent,
    partnerFeesAmount:
      row.partner_fees_cents !== null ? fromCents(row.partner_fees_cents) : null,
    totalRepayableAmount: fromCents(row.total_repayable_cents),
    remainingBalance: fromCents(row.remaining_balance_cents),
    currency: row.currency,
    durationMonths: row.duration_months,
    status: row.status,
    disbursedAt: row.disbursed_at,
  };
}

function mapInstallment(row: InstallmentRow): RepaymentInstallment {
  return {
    id: row.id,
    creditId: row.credit_id,
    installmentNumber: row.installment_number,
    dueDate: row.due_date,
    amountDue: fromCents(row.amount_due_cents),
    amountPaid: fromCents(row.amount_paid_cents),
    currency: row.currency,
    status: row.status,
  };
}

function mapTransaction(row: TransactionRow): PaymentTransactionRecord {
  return {
    id: row.id,
    installmentId: row.installment_id,
    idempotencyKey: row.idempotency_key,
    amount: fromCents(row.amount_cents),
    currency: row.currency,
    partnerReference: row.partner_reference,
    status: row.status,
    confirmedAt: row.confirmed_at,
    createdAt: row.created_at,
  };
}

export function listUserCredits(userId: string): CreditContract[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM credits WHERE user_id = ? ORDER BY created_at DESC`)
    .all(userId) as unknown as CreditRow[];
  return rows.map(mapCredit);
}

export function getCreditById(userId: string, creditId: string): CreditContract {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM credits WHERE id = ?`)
    .get(creditId) as unknown as CreditRow | undefined;

  if (!row) {
    throw new NotFoundError('Crédit introuvable.');
  }
  if (row.user_id !== userId) {
    throw new ForbiddenError();
  }
  return mapCredit(row);
}

export function getCreditRepayments(userId: string, creditId: string) {
  const credit = getCreditById(userId, creditId);
  const db = getDb();

  const installments = (
    db
      .prepare(
        `SELECT * FROM repayment_schedules WHERE credit_id = ? ORDER BY installment_number ASC`
      )
      .all(creditId) as unknown as InstallmentRow[]
  ).map(mapInstallment);

  const transactions = (
    db
      .prepare(
        `SELECT pt.*
         FROM payment_transactions pt
         JOIN repayment_schedules rs ON rs.id = pt.installment_id
         WHERE rs.credit_id = ?
         ORDER BY pt.created_at DESC`
      )
      .all(creditId) as unknown as TransactionRow[]
  ).map(mapTransaction);

  return {
    credit,
    installments,
    transactions,
  };
}

export async function initiateInstallmentPayment(params: {
  userId: string;
  creditId: string;
  installmentId: string;
  idempotencyKey: string;
  requestedAmount?: number;
  ipAddress?: string | null;
}) {
  if (!params.idempotencyKey || params.idempotencyKey.trim().length < 6) {
    throw new AppError(
      'En-tête Idempotency-Key requis pour sécuriser la transaction.',
      400,
      'IDEMPOTENCY_KEY_REQUIRED'
    );
  }

  const credit = getCreditById(params.userId, params.creditId);
  const db = getDb();

  // Check idempotency key first
  const existingTx = db
    .prepare(`SELECT * FROM payment_transactions WHERE idempotency_key = ?`)
    .get(params.idempotencyKey) as unknown as TransactionRow | undefined;

  if (existingTx) {
    if (existingTx.user_id !== params.userId) {
      throw new ForbiddenError();
    }
    return {
      transaction: mapTransaction(existingTx),
      notice: 'Requête idempotente : transaction existante retournée sans double débit.',
    };
  }

  const installment = db
    .prepare(`SELECT * FROM repayment_schedules WHERE id = ? AND credit_id = ?`)
    .get(params.installmentId, credit.id) as unknown as InstallmentRow | undefined;

  if (!installment) {
    throw new NotFoundError('Échéance introuvable pour ce crédit.');
  }

  if (installment.status === RepaymentInstallmentStatus.PAID) {
    throw new ConflictError('Cette échéance est déjà réglée.');
  }

  const remainingForInstallmentCents = Math.max(
    0,
    installment.amount_due_cents - installment.amount_paid_cents
  );
  const amountCents = params.requestedAmount
    ? toCents(params.requestedAmount)
    : remainingForInstallmentCents;

  if (amountCents <= 0 || amountCents > remainingForInstallmentCents) {
    throw new AppError(
      'Le montant saisi est invalide ou dépasse le solde dû pour cette échéance.',
      400,
      'INVALID_PAYMENT_AMOUNT'
    );
  }

  const user = getUserProfile(params.userId);
  const transactionId = crypto.randomUUID();
  const adapterResult = await paymentAdapter.initiatePayment({
    transactionId,
    idempotencyKey: params.idempotencyKey,
    amount: fromCents(amountCents),
    currency: credit.currency,
    phone: user.phone,
  });

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO payment_transactions (
      id, installment_id, user_id, idempotency_key, amount_cents, currency, partner_reference, status, confirmed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
  ).run(
    transactionId,
    installment.id,
    params.userId,
    params.idempotencyKey,
    amountCents,
    credit.currency,
    adapterResult.partnerReference,
    adapterResult.status,
    now
  );

  writeAuditLog({
    userId: params.userId,
    action: 'REPAYMENT_INITIATED',
    entityType: 'payment_transaction',
    entityId: transactionId,
    metadata: {
      creditId: credit.id,
      installmentId: installment.id,
      amountCents,
      partnerReference: adapterResult.partnerReference,
    },
    ipAddress: params.ipAddress,
  });

  const created = db
    .prepare(`SELECT * FROM payment_transactions WHERE id = ?`)
    .get(transactionId) as unknown as TransactionRow;

  return {
    transaction: mapTransaction(created),
    providerConfigured: adapterResult.providerConfigured,
    notice: adapterResult.notice,
  };
}

export function processPartnerDecisionWebhook(
  rawBody: string,
  signature: string,
  dto: PartnerDecisionWebhookDto
) {
  if (!paymentAdapter.verifyWebhookSignature(rawBody, signature)) {
    throw new UnauthorizedError('Signature webhook partenaire invalide.');
  }

  const db = getDb();
  const request = db
    .prepare(`SELECT * FROM credit_requests WHERE id = ?`)
    .get(dto.creditRequestId) as unknown as
    | {
        id: string;
        project_id: string;
        user_id: string;
        currency: Currency;
        status: CreditRequestStatus;
      }
    | undefined;

  if (!request) {
    throw new NotFoundError('Demande de crédit introuvable.');
  }

  const now = new Date().toISOString();

  if (!dto.approved) {
    db.prepare(
      `UPDATE credit_requests SET status = ?, updated_at = ? WHERE id = ?`
    ).run(CreditRequestStatus.REJECTED, now, request.id);

    createNotification({
      userId: request.user_id,
      type: NotificationType.CREDIT_REQUEST,
      title: 'Décision du partenaire financier',
      message: `Le partenaire ${dto.partnerName} n'a pas retenu votre demande pour le moment.`,
    });

    return { approved: false };
  }

  const existingCredit = db
    .prepare(`SELECT id FROM credits WHERE credit_request_id = ?`)
    .get(request.id) as unknown as { id: string } | undefined;

  if (existingCredit) {
    throw new ConflictError('Un crédit existe déjà pour cette demande.');
  }

  const principalCents = toCents(dto.principalAmount);
  const feesCents = toCents(dto.partnerFeesAmount);
  const interestCents = Math.round(principalCents * (dto.interestRatePercent / 100));
  const totalRepayableCents = principalCents + feesCents + interestCents;
  const creditId = crypto.randomUUID();

  withTransaction((tx) => {
    tx.prepare(
      `UPDATE credit_requests SET status = ?, updated_at = ? WHERE id = ?`
    ).run(CreditRequestStatus.APPROVED, now, request.id);

    tx.prepare(
      `UPDATE projects SET status = ?, updated_at = ? WHERE id = ?`
    ).run(ProjectStatus.FUNDED, now, request.project_id);

    tx.prepare(
      `INSERT INTO credits (
        id, credit_request_id, user_id, partner_name, principal_amount_cents, interest_rate_percent,
        partner_fees_cents, total_repayable_cents, remaining_balance_cents, currency, duration_months,
        status, disbursed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      creditId,
      request.id,
      request.user_id,
      dto.partnerName,
      principalCents,
      dto.interestRatePercent,
      feesCents,
      totalRepayableCents,
      totalRepayableCents,
      request.currency,
      dto.durationMonths,
      CreditStatus.ACTIVE,
      now,
      now,
      now
    );

    const baseInstallmentCents = Math.floor(totalRepayableCents / dto.durationMonths);
    let remainderCents = totalRepayableCents - baseInstallmentCents * dto.durationMonths;
    const insertInstallment = tx.prepare(
      `INSERT INTO repayment_schedules (
        id, credit_id, installment_number, due_date, amount_due_cents, amount_paid_cents, currency, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
    );

    const baseDate = new Date();
    for (let i = 1; i <= dto.durationMonths; i += 1) {
      const dueDate = new Date(baseDate);
      dueDate.setMonth(dueDate.getMonth() + i);
      const dueCents = baseInstallmentCents + (remainderCents > 0 ? 1 : 0);
      if (remainderCents > 0) remainderCents -= 1;

      insertInstallment.run(
        crypto.randomUUID(),
        creditId,
        i,
        dueDate.toISOString().slice(0, 10),
        dueCents,
        request.currency,
        i === 1 ? RepaymentInstallmentStatus.DUE : RepaymentInstallmentStatus.UPCOMING,
        now,
        now
      );
    }
  });

  createNotification({
    userId: request.user_id,
    type: NotificationType.CREDIT_REQUEST,
    title: 'Financement approuvé par le partenaire',
    message: `${dto.partnerName} a approuvé ${dto.principalAmount} ${request.currency} remboursables sur ${dto.durationMonths} mois.`,
  });

  writeAuditLog({
    userId: request.user_id,
    action: 'PARTNER_CREDIT_APPROVED',
    entityType: 'credit',
    entityId: creditId,
    metadata: { partnerName: dto.partnerName, principalAmount: dto.principalAmount },
  });

  return { approved: true, creditId };
}

export function processPaymentConfirmationWebhook(
  rawBody: string,
  signature: string,
  dto: PaymentWebhookDto
) {
  if (!paymentAdapter.verifyWebhookSignature(rawBody, signature)) {
    throw new UnauthorizedError('Signature webhook paiement invalide.');
  }

  const db = getDb();
  const txRow = db
    .prepare(`SELECT * FROM payment_transactions WHERE id = ?`)
    .get(dto.transactionId) as unknown as TransactionRow | undefined;

  if (!txRow) {
    throw new NotFoundError('Transaction de paiement introuvable.');
  }

  if (txRow.status === PaymentTransactionStatus.CONFIRMED) {
    return { alreadyProcessed: true, status: txRow.status };
  }

  const now = new Date().toISOString();

  if (dto.status === PaymentTransactionStatus.FAILED) {
    db.prepare(
      `UPDATE payment_transactions SET status = ? WHERE id = ?`
    ).run(PaymentTransactionStatus.FAILED, txRow.id);

    createNotification({
      userId: txRow.user_id,
      type: NotificationType.PAYMENT,
      title: 'Échec de paiement',
      message: "Le paiement n'a pas été confirmé par le partenaire.",
    });

    return { updated: true, status: PaymentTransactionStatus.FAILED };
  }

  withTransaction((tx) => {
    const installment = tx
      .prepare(`SELECT * FROM repayment_schedules WHERE id = ?`)
      .get(txRow.installment_id) as unknown as InstallmentRow;

    const nextPaidCents = installment.amount_paid_cents + txRow.amount_cents;
    const nextInstStatus =
      nextPaidCents >= installment.amount_due_cents
        ? RepaymentInstallmentStatus.PAID
        : installment.status;

    tx.prepare(
      `UPDATE payment_transactions
       SET status = ?, partner_reference = COALESCE(?, partner_reference), confirmed_at = ?
       WHERE id = ?`
    ).run(
      PaymentTransactionStatus.CONFIRMED,
      dto.partnerReference ?? null,
      now,
      txRow.id
    );

    tx.prepare(
      `UPDATE repayment_schedules
       SET amount_paid_cents = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextPaidCents, nextInstStatus, now, installment.id);

    const credit = tx
      .prepare(`SELECT * FROM credits WHERE id = ?`)
      .get(installment.credit_id) as unknown as CreditRow;

    const nextRemaining = Math.max(0, credit.remaining_balance_cents - txRow.amount_cents);
    const nextCreditStatus = nextRemaining === 0 ? CreditStatus.COMPLETED : credit.status;

    tx.prepare(
      `UPDATE credits
       SET remaining_balance_cents = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextRemaining, nextCreditStatus, now, credit.id);

    // Promote next upcoming installment to DUE if current is paid
    if (nextInstStatus === RepaymentInstallmentStatus.PAID) {
      tx.prepare(
        `UPDATE repayment_schedules
         SET status = ?, updated_at = ?
         WHERE id = (
           SELECT id FROM repayment_schedules
           WHERE credit_id = ? AND status = ?
           ORDER BY installment_number ASC LIMIT 1
         )`
      ).run(
        RepaymentInstallmentStatus.DUE,
        now,
        credit.id,
        RepaymentInstallmentStatus.UPCOMING
      );
    }
  });

  createNotification({
    userId: txRow.user_id,
    type: NotificationType.PAYMENT,
    title: 'Paiement confirmé',
    message: `Votre remboursement de ${fromCents(txRow.amount_cents)} ${txRow.currency} a été confirmé.`,
  });

  writeAuditLog({
    userId: txRow.user_id,
    action: 'PAYMENT_CONFIRMED',
    entityType: 'payment_transaction',
    entityId: txRow.id,
    metadata: { amountCents: txRow.amount_cents },
  });

  return { updated: true, status: PaymentTransactionStatus.CONFIRMED };
}
