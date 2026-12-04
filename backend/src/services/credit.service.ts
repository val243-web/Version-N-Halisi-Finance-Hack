import type { Prisma } from '@prisma/client';
import {
  HALISI_OFFICIAL_CURRENCY,
  HALISI_OFFICIAL_PRODUCT,
} from '../constants/halisi.ts';
import { prisma } from '../repositories/prisma.ts';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.ts';
import type { CreateCreditAssessmentRequestDto } from '../validators/credit.validator.ts';
import { halisiApiService, type HalisiApiService } from './halisi.service.ts';

export class CreditAssessmentService {
  private readonly halisi: HalisiApiService;

  constructor(halisi: HalisiApiService = halisiApiService) {
    this.halisi = halisi;
  }

  public async submitAndAssessCreditRequest(
    userId: string,
    dto: CreateCreditAssessmentRequestDto
  ) {
    const project = await prisma.project.findUnique({ where: { id: dto.projectId } });
    if (!project) throw new NotFoundError('Projet introuvable.');
    if (project.userId !== userId) throw new ForbiddenError();

    // Fundamental HALISI business rule: verification MUST have match === true
    const verification = await prisma.biometricVerificationAttempt.findUnique({
      where: { id: dto.biometricVerificationId },
    });

    if (!verification || verification.userId !== userId) {
      throw new ForbiddenError("Vérification biométrique introuvable pour cet utilisateur.");
    }
    if (verification.matched !== true) {
      throw new AppError(
        "Impossible de poursuivre : la vérification biométrique n'a pas confirmé votre identité (match !== true).",
        403,
        'BIOMETRIC_MATCH_REQUIRED'
      );
    }
    if (verification.consumedForRequestId) {
      throw new AppError(
        'Cette vérification biométrique a déjà été utilisée. Veuillez effectuer une nouvelle capture.',
        409,
        'BIOMETRIC_VERIFICATION_ALREADY_USED'
      );
    }
    if (verification.expiresAt.getTime() < Date.now()) {
      throw new AppError(
        'La vérification biométrique a expiré. Veuillez effectuer une nouvelle capture.',
        400,
        'BIOMETRIC_VERIFICATION_EXPIRED'
      );
    }

    // Call official HALISI Credit Risk Assessment endpoint (USD, loan_amount, annual_income, q001..q010)
    const halisiResult = await this.halisi.assessCreditRisk({
      currency: HALISI_OFFICIAL_CURRENCY,
      loan_amount: dto.loan_amount,
      annual_income: dto.annual_income,
      answers: dto.answers,
    });

    const saved = await prisma.$transaction(async (tx) => {
      const creditRequest = await tx.creditRequest.create({
        data: {
          projectId: dto.projectId,
          userId,
          biometricVerificationId: verification.id,
          loanAmountUsd: dto.loan_amount,
          annualIncomeUsd: dto.annual_income,
          purpose: dto.purpose,
          answersJson: dto.answers as unknown as Prisma.InputJsonValue,
          status: 'ASSESSED',
        },
      });

      await tx.biometricVerificationAttempt.update({
        where: { id: verification.id },
        data: { consumedForRequestId: creditRequest.id },
      });

      const enrichedApplication = {
        ...(halisiResult.application ?? { product: HALISI_OFFICIAL_PRODUCT }),
        raw_final_risk_level: halisiResult.raw_final_risk_level,
        ...(halisiResult.raw_risk_level ? { raw_risk_level: halisiResult.raw_risk_level } : {}),
      };

      const assessment = await tx.halisiRiskAssessment.create({
        data: {
          creditRequestId: creditRequest.id,
          productName: HALISI_OFFICIAL_PRODUCT,
          currency: HALISI_OFFICIAL_CURRENCY,
          riskLevel: halisiResult.riskLevel,
          finalRiskLevel: halisiResult.final_risk_level,
          finalInterestRate: halisiResult.final_interest_rate,
          decisionReason: halisiResult.decision_reason,
          applicationJson: enrichedApplication as Prisma.InputJsonValue,
          advisoryJson: (halisiResult.advisory ?? null) as Prisma.InputJsonValue,
          requestId: halisiResult.requestId ?? null,
        },
      });

      await tx.project.update({
        where: { id: project.id },
        data: { status: 'IN_EVALUATION' },
      });

      await tx.notification.create({
        data: {
          userId,
          type: 'CREDIT_REQUEST',
          title: 'Évaluation HALISI disponible',
          message: `Votre demande de ${dto.loan_amount} USD a été analysée par HALISI (évaluation indicative).`,
        },
      });

      return { creditRequest, assessment };
    });

    return {
      creditRequest: {
        id: saved.creditRequest.id,
        projectId: saved.creditRequest.projectId,
        loanAmountUsd: Number(saved.creditRequest.loanAmountUsd.toString()),
        annualIncomeUsd: Number(saved.creditRequest.annualIncomeUsd.toString()),
        purpose: saved.creditRequest.purpose,
        status: saved.creditRequest.status,
        submittedAt: saved.creditRequest.submittedAt.toISOString(),
      },
      assessment: {
        id: saved.assessment.id,
        productName: saved.assessment.productName,
        currency: saved.assessment.currency,
        riskLevel: saved.assessment.riskLevel,
        final_risk_level: saved.assessment.finalRiskLevel,
        final_interest_rate: saved.assessment.finalInterestRate
          ? Number(saved.assessment.finalInterestRate.toString())
          : null,
        decision_reason: saved.assessment.decisionReason,
        application: saved.assessment.applicationJson,
        advisory: saved.assessment.advisoryJson,
        request_id: saved.assessment.requestId,
        indicativeNotice:
          'Cette évaluation est indicative. Elle ne constitue ni une approbation ni un refus de prêt.',
        createdAt: saved.assessment.createdAt.toISOString(),
      },
    };
  }

  public async listUserCreditRequests(userId: string) {
    const items = await prisma.creditRequest.findMany({
      where: { userId },
      include: {
        project: { select: { name: true } },
        assessments: { orderBy: { createdAt: 'desc' }, take: 1 },
        credit: { select: { id: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return items.map((item) => ({
      id: item.id,
      projectId: item.projectId,
      projectName: item.project.name,
      loanAmountUsd: Number(item.loanAmountUsd.toString()),
      annualIncomeUsd: Number(item.annualIncomeUsd.toString()),
      purpose: item.purpose,
      status: item.status,
      submittedAt: item.submittedAt.toISOString(),
      creditId: item.credit?.id ?? null,
      latestAssessment: item.assessments[0]
        ? {
            id: item.assessments[0].id,
            riskLevel: item.assessments[0].riskLevel,
            final_risk_level: item.assessments[0].finalRiskLevel,
            final_interest_rate: item.assessments[0].finalInterestRate
              ? Number(item.assessments[0].finalInterestRate.toString())
              : null,
            decision_reason: item.assessments[0].decisionReason,
            application: item.assessments[0].applicationJson,
            advisory: item.assessments[0].advisoryJson,
            request_id: item.assessments[0].requestId,
            indicativeNotice:
              'Cette évaluation est indicative. Elle ne constitue ni une approbation ni un refus de prêt.',
            createdAt: item.assessments[0].createdAt.toISOString(),
          }
        : null,
    }));
  }

  public async getCreditRequestById(userId: string, creditRequestId: string) {
    const item = await prisma.creditRequest.findUnique({
      where: { id: creditRequestId },
      include: {
        project: { select: { name: true, sector: true, location: true } },
        assessments: { orderBy: { createdAt: 'desc' }, take: 1 },
        credit: true,
      },
    });

    if (!item) throw new NotFoundError('Demande de crédit introuvable.');
    if (item.userId !== userId) throw new ForbiddenError();

    const latest = item.assessments[0];
    return {
      id: item.id,
      projectId: item.projectId,
      projectName: item.project.name,
      projectSector: item.project.sector,
      projectLocation: item.project.location,
      loanAmountUsd: Number(item.loanAmountUsd.toString()),
      annualIncomeUsd: Number(item.annualIncomeUsd.toString()),
      purpose: item.purpose,
      status: item.status,
      submittedAt: item.submittedAt.toISOString(),
      creditId: item.credit?.id ?? null,
      latestAssessment: latest
        ? {
            id: latest.id,
            productName: latest.productName,
            currency: latest.currency,
            riskLevel: latest.riskLevel,
            final_risk_level: latest.finalRiskLevel,
            final_interest_rate: latest.finalInterestRate
              ? Number(latest.finalInterestRate.toString())
              : null,
            decision_reason: latest.decisionReason,
            application: latest.applicationJson,
            advisory: latest.advisoryJson,
            request_id: latest.requestId,
            indicativeNotice:
              'Cette évaluation est indicative. Elle ne constitue ni une approbation ni un refus de prêt.',
            createdAt: latest.createdAt.toISOString(),
          }
        : null,
    };
  }

  /**
   * Décision partenaire explicite après l'évaluation indicative HALISI :
   * génère le contrat de crédit et son échéancier de remboursement.
   */
  public async activatePartnerCredit(
    userId: string,
    creditRequestId: string,
    options: { durationMonths: number; partnerName: string }
  ) {
    const item = await prisma.creditRequest.findUnique({
      where: { id: creditRequestId },
      include: {
        project: true,
        assessments: { orderBy: { createdAt: 'desc' }, take: 1 },
        credit: { include: { installments: { orderBy: { installmentNumber: 'asc' } } } },
      },
    });

    if (!item) throw new NotFoundError('Demande de crédit introuvable.');
    if (item.userId !== userId) throw new ForbiddenError();

    if (item.credit) {
      return {
        alreadyActivated: true,
        creditRequestId: item.id,
        credit: {
          id: item.credit.id,
          creditRequestId: item.credit.creditRequestId,
          partnerName: item.credit.partnerName,
          principalAmount: Number(item.credit.principalAmount.toString()),
          interestRatePercent: item.credit.interestRatePercent
            ? Number(item.credit.interestRatePercent.toString())
            : null,
          partnerFeesAmount: item.credit.partnerFeesAmount
            ? Number(item.credit.partnerFeesAmount.toString())
            : null,
          totalRepayableAmount: Number(item.credit.totalRepayable.toString()),
          remainingBalance: Number(item.credit.remainingBalance.toString()),
          currency: item.credit.currency,
          durationMonths: item.credit.durationMonths,
          status: item.credit.status,
          disbursedAt: item.credit.disbursedAt?.toISOString() ?? null,
          installments: item.credit.installments.map((i) => ({
            id: i.id,
            installmentNumber: i.installmentNumber,
            dueDate: i.dueDate.toISOString(),
            amountDue: Number(i.amountDue.toString()),
            amountPaid: Number(i.amountPaid.toString()),
            currency: i.currency,
            status: i.status,
          })),
        },
      };
    }

    const latestAssessment = item.assessments[0];
    if (!latestAssessment) {
      throw new AppError(
        "La demande doit d'abord passer l'évaluation HALISI.",
        400,
        'ASSESSMENT_REQUIRED'
      );
    }

    if (latestAssessment.finalRiskLevel === 'high') {
      throw new AppError(
        'Le niveau de risque élevé évalué par HALISI ne permet pas une activation directe sans garanties complémentaires auprès du partenaire.',
        400,
        'PARTNER_CREDIT_DECLINED'
      );
    }

    const principal = Number(item.loanAmountUsd.toString());
    const annualRate =
      latestAssessment.finalInterestRate !== null
        ? Number(latestAssessment.finalInterestRate.toString())
        : 16;
    const duration = options.durationMonths;
    const totalInterest = principal * (annualRate / 100) * (duration / 12);
    const totalRepayable = Number((principal + totalInterest).toFixed(2));
    const baseInstallment = Number((totalRepayable / duration).toFixed(2));
    const now = new Date();

    const createdCredit = await prisma.$transaction(async (tx) => {
      const credit = await tx.credit.create({
        data: {
          creditRequestId: item.id,
          userId,
          partnerName: options.partnerName,
          principalAmount: principal,
          interestRatePercent: annualRate,
          partnerFeesAmount: 0,
          totalRepayable,
          remainingBalance: totalRepayable,
          currency: HALISI_OFFICIAL_CURRENCY,
          durationMonths: duration,
          status: 'ACTIVE',
          disbursedAt: now,
        },
      });

      let allocated = 0;
      for (let idx = 1; idx <= duration; idx += 1) {
        const isLast = idx === duration;
        const amountDue = isLast
          ? Number((totalRepayable - allocated).toFixed(2))
          : baseInstallment;
        allocated = Number((allocated + amountDue).toFixed(2));

        const dueDate = new Date(now.getFullYear(), now.getMonth() + idx, now.getDate());
        await tx.repaymentSchedule.create({
          data: {
            creditId: credit.id,
            installmentNumber: idx,
            dueDate,
            amountDue,
            amountPaid: 0,
            currency: HALISI_OFFICIAL_CURRENCY,
            status: idx === 1 ? 'DUE' : 'UPCOMING',
          },
        });
      }

      await tx.creditRequest.update({
        where: { id: item.id },
        data: { status: 'APPROVED' },
      });

      await tx.project.update({
        where: { id: item.projectId },
        data: { status: 'FUNDED' },
      });

      await tx.notification.create({
        data: {
          userId,
          type: 'CREDIT_REQUEST',
          title: 'Crédit activé par le partenaire',
          message: `Votre financement de ${principal} USD sur ${duration} mois (${options.partnerName}) est actif dans « Mes crédits ».`,
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'PARTNER_CREDIT_ACTIVATED',
          entityType: 'credit',
          entityId: credit.id,
          metadataJson: {
            creditRequestId: item.id,
            durationMonths: duration,
            partnerName: options.partnerName,
          },
        },
      });

      return tx.credit.findUniqueOrThrow({
        where: { id: credit.id },
        include: { installments: { orderBy: { installmentNumber: 'asc' } } },
      });
    });

    return {
      alreadyActivated: false,
      creditRequestId: item.id,
      credit: {
        id: createdCredit.id,
        creditRequestId: createdCredit.creditRequestId,
        partnerName: createdCredit.partnerName,
        principalAmount: Number(createdCredit.principalAmount.toString()),
        interestRatePercent: createdCredit.interestRatePercent
          ? Number(createdCredit.interestRatePercent.toString())
          : null,
        partnerFeesAmount: createdCredit.partnerFeesAmount
          ? Number(createdCredit.partnerFeesAmount.toString())
          : null,
        totalRepayableAmount: Number(createdCredit.totalRepayable.toString()),
        remainingBalance: Number(createdCredit.remainingBalance.toString()),
        currency: createdCredit.currency,
        durationMonths: createdCredit.durationMonths,
        status: createdCredit.status,
        disbursedAt: createdCredit.disbursedAt?.toISOString() ?? null,
        installments: createdCredit.installments.map((i) => ({
          id: i.id,
          installmentNumber: i.installmentNumber,
          dueDate: i.dueDate.toISOString(),
          amountDue: Number(i.amountDue.toString()),
          amountPaid: Number(i.amountPaid.toString()),
          currency: i.currency,
          status: i.status,
        })),
      },
    };
  }
}

export const creditAssessmentService = new CreditAssessmentService();

