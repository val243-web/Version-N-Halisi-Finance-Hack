import 'dotenv/config';
import crypto from 'node:crypto';
import { prisma } from '../repositories/prisma.ts';

async function main() {
  const targetArg = process.argv[2]?.trim();
  const user = targetArg
    ? await prisma.user.findFirst({
        where: {
          OR: [{ phone: targetArg }, { email: targetArg.toLowerCase() }],
        },
      })
    : await prisma.user.findFirst({ orderBy: { createdAt: 'asc' } });

  if (!user) {
    console.log(
      'Aucun utilisateur trouvé en base. Créez d’abord un compte dans l’app puis relancez `npm run db:seed:demo`.'
    );
    return;
  }

  const existingCredit = await prisma.credit.findFirst({
    where: { userId: user.id },
  });
  if (existingCredit) {
    console.log(`Un crédit de démonstration existe déjà pour ${user.fullName} (${user.phone}).`);
    return;
  }

  await prisma.$transaction(async (tx) => {
    let project = await tx.project.findFirst({
      where: { userId: user.id, archivedAt: null },
      orderBy: { createdAt: 'asc' },
    });

    if (!project) {
      project = await tx.project.create({
        data: {
          userId: user.id,
          name: 'Boutique Alimentaire Bukavu (Démo)',
          pathway: 'WITH_EXISTING_CAPITAL',
          sector: 'COMMERCE',
          description:
            'Approvisionnement de produits de première nécessité et extension du fonds de roulement.',
          location: 'Bukavu, Ibanda',
          targetAudience: 'Ménages et commerçants locaux',
          status: 'FUNDED',
          financials: {
            create: {
              currency: 'USD',
              totalProjectCost: 600,
              availableCapital: 200,
              requestedFinancing: 400,
              projectedMonthlyRevenue: 850,
              projectedMonthlyExpenses: 480,
            },
          },
        },
      });
    }

    const creditRequest = await tx.creditRequest.create({
      data: {
        projectId: project.id,
        userId: user.id,
        biometricVerificationId: crypto.randomUUID(),
        loanAmountUsd: 400,
        annualIncomeUsd: 4800,
        purpose: 'Extension stock boutique (données fictives de démonstration)',
        answersJson: {
          q001: 'less than 12 months',
          q002: 'Tenant',
          q003: 'Always repaid on time',
          q004: 'No existing debt',
          q005: 'Stable throughout the year',
          q006: '1-6 months of expenses',
          q007: 'Two income sources',
          q008: 'Increasing',
          q009: 'Consistently positive',
          q010: 'Diversified customer base',
        },
        status: 'APPROVED',
      },
    });

    const durationMonths = 6;
    const installmentAmount = 72; // 6 * 72 = 432 USD (400 principal + 32 intérêts/frais démo)
    const paidMonths = 2;
    const totalRepayable = durationMonths * installmentAmount;
    const remainingBalance = (durationMonths - paidMonths) * installmentAmount;

    const now = new Date();
    const credit = await tx.credit.create({
      data: {
        creditRequestId: creditRequest.id,
        userId: user.id,
        partnerName: 'Partenaire Microfinance Bukavu (Démo)',
        principalAmount: 400,
        interestRatePercent: 16,
        partnerFeesAmount: 0,
        totalRepayable,
        remainingBalance,
        currency: 'USD',
        durationMonths,
        status: 'ACTIVE',
        disbursedAt: new Date(now.getFullYear(), now.getMonth() - 2, 1),
      },
    });

    for (let i = 1; i <= durationMonths; i += 1) {
      const dueDate = new Date(now.getFullYear(), now.getMonth() - paidMonths + i, 5);
      const isPaid = i <= paidMonths;
      const isDue = i === paidMonths + 1;
      const schedule = await tx.repaymentSchedule.create({
        data: {
          creditId: credit.id,
          installmentNumber: i,
          dueDate,
          amountDue: installmentAmount,
          amountPaid: isPaid ? installmentAmount : 0,
          currency: 'USD',
          status: isPaid ? 'PAID' : isDue ? 'DUE' : 'UPCOMING',
        },
      });

      if (isPaid) {
        await tx.paymentTransaction.create({
          data: {
            installmentId: schedule.id,
            userId: user.id,
            idempotencyKey: `demo-seed-${credit.id}-${i}`,
            amount: installmentAmount,
            currency: 'USD',
            partnerReference: `DEMO-${i}00${i}`,
            status: 'CONFIRMED',
            confirmedAt: dueDate,
          },
        });
      }
    }

    await tx.notification.create({
      data: {
        userId: user.id,
        type: 'REPAYMENT_REMINDER',
        title: 'Échéance de démonstration disponible',
        message: `Un crédit de démonstration fictif de 400 USD (6 mois) est visible dans « Mes crédits ».`,
      },
    });
  });

  console.log(`Crédit de démonstration créé pour ${user.fullName} (${user.phone}).`);
}

main()
  .catch((err) => {
    console.error('Échec du seed démo :', err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
