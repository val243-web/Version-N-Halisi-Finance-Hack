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
}

export const creditAssessmentService = new CreditAssessmentService();
