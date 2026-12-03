import crypto from 'node:crypto';
import {
  CreditRequestStatus,
  Currency,
  EvaluationFactorCategory,
  IdentityVerificationStatus,
  NotificationType,
  ProjectPathway,
  type EvaluationFactorItem,
  type EvaluationReport,
} from '../../../shared/contracts/index.ts';
import {
  fromCents,
  getDb,
  toCents,
  withTransaction,
  writeAuditLog,
} from '../../db/database.ts';
import { getCreditRequestById } from '../credit-requests/credit-requests.service.ts';
import { getProjectById } from '../projects/projects.service.ts';
import { getLatestIdentityStatus } from '../auth/auth.service.ts';
import { createNotification } from '../notifications/notifications.service.ts';

interface EvaluationRow {
  id: string;
  credit_request_id: string;
  currency: Currency;
  estimated_monthly_net_cashflow_cents: number;
  estimated_repayment_capacity_cents: number;
  debt_service_coverage_ratio: number | null;
  completeness_score: number;
  advisory_summary: string;
  decision_notice: string;
  created_at: string;
}

interface FactorRow {
  id: string;
  evaluation_id: string;
  category: EvaluationFactorCategory;
  title: string;
  explanation: string;
  impact_weight: number;
}

const OFFICIAL_DECISION_NOTICE =
  "Analyse explicative uniquement : ce rapport ne constitue pas une décision officielle d'octroi de crédit. Seul l'organisme financier partenaire habilité est compétent pour approuver le financement et fixer les conditions contractuelles.";

export function evaluateCreditRequest(
  userId: string,
  creditRequestId: string,
  ipAddress?: string | null
): EvaluationReport {
  const request = getCreditRequestById(userId, creditRequestId);
  const project = getProjectById(userId, request.projectId);
  const identityStatus = getLatestIdentityStatus(userId);

  const revenue = project.financials.projectedMonthlyRevenue;
  const expenses = project.financials.projectedMonthlyExpenses;
  const netCashflow = Number((revenue - expenses).toFixed(2));
  // Conservative prudent repayment capacity: 45% of positive monthly net cashflow
  const repaymentCapacity = netCashflow > 0 ? Number((netCashflow * 0.45).toFixed(2)) : 0;
  // Principal-only monthly installment baseline (partner rate is never invented)
  const monthlyPrincipalEstimate =
    request.durationMonths > 0 ? request.requestedAmount / request.durationMonths : request.requestedAmount;
  const dscr =
    monthlyPrincipalEstimate > 0 && netCashflow > 0
      ? Number((netCashflow / monthlyPrincipalEstimate).toFixed(2))
      : null;

  const factors: Omit<EvaluationFactorItem, 'id'>[] = [];
  let completenessScore = 40;

  if (identityStatus === IdentityVerificationStatus.VERIFIED) {
    completenessScore += 20;
    factors.push({
      category: EvaluationFactorCategory.STRENGTH,
      title: 'Identité vérifiée via Halisi',
      explanation: "La vérification d'identité du porteur de projet est confirmée.",
      impactWeight: 20,
    });
  } else {
    factors.push({
      category: EvaluationFactorCategory.MISSING_INFO,
      title: "Vérification d'identité Halisi en attente",
      explanation:
        "Le statut Halisi n'est pas encore confirmé. Les partenaires financiers exigent généralement une identité vérifiée avant déblocage.",
      impactWeight: -15,
    });
  }

  if (project.pathway === ProjectPathway.WITH_EXISTING_CAPITAL && project.financials.availableCapital > 0) {
    const ownShare = Math.round(
      (project.financials.availableCapital / project.financials.totalProjectCost) * 100
    );
    completenessScore += 15;
    factors.push({
      category: EvaluationFactorCategory.STRENGTH,
      title: `Apport personnel mobilisé (${ownShare} %)`,
      explanation: `Vous engagez ${project.financials.availableCapital} ${project.financials.currency} sur un coût total de ${project.financials.totalProjectCost} ${project.financials.currency}, ce qui réduit le risque pour le partenaire.`,
      impactWeight: 15,
    });
  } else {
    completenessScore += 5;
    factors.push({
      category: EvaluationFactorCategory.RISK,
      title: 'Démarrage sans capital initial',
      explanation:
        'Ce parcours nécessite un suivi particulier sur la trésorerie des premiers mois et des devis fournisseurs détaillés.',
      impactWeight: -5,
    });
  }

  if (netCashflow > 0) {
    completenessScore += 15;
    factors.push({
      category: EvaluationFactorCategory.STRENGTH,
      title: 'Excédent mensuel prévisionnel positif',
      explanation: `Vos prévisions dégagent ${netCashflow} ${project.financials.currency}/mois avant service de la dette (capacité prudente estimée : ${repaymentCapacity} ${project.financials.currency}/mois).`,
      impactWeight: 20,
    });
  } else {
    factors.push({
      category: EvaluationFactorCategory.RISK,
      title: 'Marge mensuelle insuffisante ou négative',
      explanation:
        'Les dépenses mensuelles déclarées égalent ou dépassent les revenus prévisionnels. Ajustez le modèle économique avant soumission finale.',
      impactWeight: -25,
    });
  }

  if (dscr !== null && dscr < 1.3) {
    factors.push({
      category: EvaluationFactorCategory.RISK,
      title: 'Charge de remboursement élevée par rapport au cashflow',
      explanation: `La mensualité de base (${monthlyPrincipalEstimate.toFixed(2)} ${request.currency}/mois hors frais partenaire) représente une part importante de votre excédent mensuel.`,
      impactWeight: -15,
    });
  } else if (dscr !== null && dscr >= 1.5) {
    factors.push({
      category: EvaluationFactorCategory.STRENGTH,
      title: 'Couverture de remboursement confortable',
      explanation: `Votre excédent mensuel couvre ${dscr}x la mensualité estimée en principal, laissant une marge pour les imprévus.`,
      impactWeight: 15,
    });
  }

  if (project.documents.length > 0) {
    completenessScore += 10;
    factors.push({
      category: EvaluationFactorCategory.STRENGTH,
      title: `${project.documents.length} justificatif(s) joint(s)`,
      explanation: 'Des pièces justificatives appuient les coûts déclarés.',
      impactWeight: 10,
    });
  } else {
    factors.push({
      category: EvaluationFactorCategory.MISSING_INFO,
      title: 'Aucun justificatif financier joint',
      explanation:
        'Joindre un devis fournisseur ou une facture proforma renforce fortement le dossier auprès du partenaire.',
      impactWeight: -10,
    });
  }

  completenessScore = Math.max(10, Math.min(100, completenessScore));

  const nextRequestStatus =
    netCashflow <= 0
      ? CreditRequestStatus.NEEDS_MORE_INFO
      : CreditRequestStatus.PARTNER_REVIEW;

  const advisorySummary =
    netCashflow <= 0
      ? `Dossier incomplet ou fragile : l'excédent mensuel déclaré (${netCashflow} ${request.currency}) ne permet pas d'estimer une capacité de remboursement positive.`
      : `Analyse transmise au partenaire : capacité de remboursement prudente estimée à ${repaymentCapacity} ${request.currency}/mois pour une demande de ${request.requestedAmount} ${request.currency} sur ${request.durationMonths} mois.`;

  const evaluationId = crypto.randomUUID();
  const now = new Date().toISOString();
  const factorRecords: EvaluationFactorItem[] = factors.map((f) => ({
    id: crypto.randomUUID(),
    ...f,
  }));

  withTransaction((tx) => {
    tx.prepare(
      `INSERT INTO evaluations (
        id, credit_request_id, currency, estimated_monthly_net_cashflow_cents, estimated_repayment_capacity_cents,
        debt_service_coverage_ratio, completeness_score, advisory_summary, decision_notice, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      evaluationId,
      request.id,
      request.currency,
      toCents(netCashflow),
      toCents(repaymentCapacity),
      dscr,
      completenessScore,
      advisorySummary,
      OFFICIAL_DECISION_NOTICE,
      now
    );

    const insertFactor = tx.prepare(
      `INSERT INTO evaluation_factors (id, evaluation_id, category, title, explanation, impact_weight)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const factor of factorRecords) {
      insertFactor.run(
        factor.id,
        evaluationId,
        factor.category,
        factor.title,
        factor.explanation,
        factor.impactWeight
      );
    }

    tx.prepare(
      `UPDATE credit_requests SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?`
    ).run(nextRequestStatus, now, request.id, userId);
  });

  createNotification({
    userId,
    type: NotificationType.CREDIT_REQUEST,
    title: 'Évaluation du projet disponible',
    message: advisorySummary,
  });

  writeAuditLog({
    userId,
    action: 'CREDIT_REQUEST_EVALUATED',
    entityType: 'evaluation',
    entityId: evaluationId,
    metadata: { creditRequestId: request.id, completenessScore, nextRequestStatus },
    ipAddress,
  });

  return {
    id: evaluationId,
    creditRequestId: request.id,
    currency: request.currency,
    estimatedMonthlyNetCashflow: netCashflow,
    estimatedRepaymentCapacity: repaymentCapacity,
    debtServiceCoverageRatio: dscr,
    completenessScore,
    advisorySummary,
    decisionNotice: OFFICIAL_DECISION_NOTICE,
    factors: factorRecords,
    createdAt: now,
  };
}

export function listEvaluationsForRequest(
  userId: string,
  creditRequestId: string
): EvaluationReport[] {
  getCreditRequestById(userId, creditRequestId);
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM evaluations WHERE credit_request_id = ? ORDER BY created_at DESC`
    )
    .all(creditRequestId) as unknown as EvaluationRow[];

  return rows.map((row) => {
    const factorRows = db
      .prepare(`SELECT * FROM evaluation_factors WHERE evaluation_id = ?`)
      .all(row.id) as unknown as FactorRow[];

    return {
      id: row.id,
      creditRequestId: row.credit_request_id,
      currency: row.currency,
      estimatedMonthlyNetCashflow: fromCents(row.estimated_monthly_net_cashflow_cents),
      estimatedRepaymentCapacity: fromCents(row.estimated_repayment_capacity_cents),
      debtServiceCoverageRatio: row.debt_service_coverage_ratio,
      completenessScore: row.completeness_score,
      advisorySummary: row.advisory_summary,
      decisionNotice: row.decision_notice,
      factors: factorRows.map((f) => ({
        id: f.id,
        category: f.category,
        title: f.title,
        explanation: f.explanation,
        impactWeight: f.impact_weight,
      })),
      createdAt: row.created_at,
    };
  });
}
