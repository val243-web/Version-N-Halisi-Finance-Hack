import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.ts';
import { AppError } from '../../common/errors.ts';
import { getProjectById } from './projects.service.ts';

export interface AssistantAdviceResponse {
  aiPowered: boolean;
  answer: string;
  missingInformation: string[];
  budgetChecklist: string[];
  disclaimer: string;
}

const DISCLAIMER =
  "Rappel FoundCredit : cet assistant vous aide à structurer votre dossier et comprendre les notions financières. Il n'invente aucun chiffre, ne garantit jamais l'obtention d'un crédit et ne remplace pas la décision de l'organisme financier partenaire.";

function hasValidGeminiKey(): boolean {
  return Boolean(
    env.geminiApiKey &&
      env.geminiApiKey !== 'MY_GEMINI_API_KEY' &&
      env.geminiApiKey.trim().length > 10
  );
}

function buildMissingChecklist(project: ReturnType<typeof getProjectById>): string[] {
  const missing: string[] = [];
  if (project.description.length < 40) {
    missing.push('Détaillez davantage votre offre de produits/services et vos fournisseurs.');
  }
  if (project.financials.projectedMonthlyRevenue <= 0) {
    missing.push('Renseignez une estimation prudente de vos revenus mensuels prévisionnels.');
  }
  if (project.financials.projectedMonthlyExpenses <= 0) {
    missing.push('Listez vos charges mensuelles (loyer, stock, transport, communication).');
  }
  if (project.documents.length === 0) {
    missing.push('Ajoutez au moins un devis fournisseur ou justificatif pour renforcer la crédibilité.');
  }
  return missing;
}

function buildBudgetChecklist(project: ReturnType<typeof getProjectById>): string[] {
  const netCashflow =
    project.financials.projectedMonthlyRevenue - project.financials.projectedMonthlyExpenses;
  return [
    `Besoin de financement calculé : ${project.financials.requestedFinancing} ${project.financials.currency} (coût total moins capital disponible).`,
    `Excédent mensuel estimé : ${netCashflow.toFixed(2)} ${project.financials.currency} avant remboursement.`,
    'Vérifiez que la mensualité envisagée reste inférieure à 50 % de votre excédent mensuel net.',
  ];
}

export async function askProjectAssistant(
  userId: string,
  projectId: string,
  question: string
): Promise<AssistantAdviceResponse> {
  const project = getProjectById(userId, projectId);
  const missingInformation = buildMissingChecklist(project);
  const budgetChecklist = buildBudgetChecklist(project);

  if (!hasValidGeminiKey()) {
    const net =
      project.financials.projectedMonthlyRevenue - project.financials.projectedMonthlyExpenses;
    const guidance = [
      `Pour votre projet « ${project.name} » (${project.sector}, ${project.location}), votre besoin de financement est de ${project.financials.requestedFinancing} ${project.financials.currency}.`,
      net > 0
        ? `Avec ${project.financials.projectedMonthlyRevenue} ${project.financials.currency} de revenus mensuels prévus et ${project.financials.projectedMonthlyExpenses} ${project.financials.currency} de dépenses, votre marge opérationnelle brute déclarée est de ${net.toFixed(2)} ${project.financials.currency}/mois.`
        : `Vos dépenses mensuelles déclarées (${project.financials.projectedMonthlyExpenses} ${project.financials.currency}) couvrent ou dépassent vos revenus prévus (${project.financials.projectedMonthlyRevenue} ${project.financials.currency}) : il est conseillé de revoir le poste de coûts ou la stratégie commerciale avant de soumettre.`,
      'Astuce : préparez les devis précis de votre stock ou équipement initial ainsi qu’une réserve pour le premier mois d’exploitation.',
    ].join(' ');

    return {
      aiPowered: false,
      answer: guidance,
      missingInformation,
      budgetChecklist,
      disclaimer: DISCLAIMER,
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: env.geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `Tu es l'assistant pédagogique de FoundCredit pour des entrepreneurs en Afrique francophone / RDC.
Règles strictes :
- Réponds en français simple, clair, rassurant et concis (maximum 150 mots).
- N'invente JAMAIS de revenus, de chiffres de vente ou de taux d'intérêt.
- Ne promets JAMAIS l'octroi d'un crédit et ne prends jamais de décision finale de financement.
- Aide uniquement à structurer le budget, repérer les éléments manquants et expliquer les notions financières (marge, besoin en fonds de roulement, capacité de remboursement).`;

    const prompt = `Contexte du projet déclaré par l'entrepreneur :
- Nom : ${project.name}
- Parcours : ${project.pathway}
- Secteur : ${project.sector}
- Localisation : ${project.location}
- Clientèle cible : ${project.targetAudience}
- Description : ${project.description}
- Devise : ${project.financials.currency}
- Coût total : ${project.financials.totalProjectCost}
- Capital personnel disponible : ${project.financials.availableCapital}
- Financement recherché : ${project.financials.requestedFinancing}
- Revenus mensuels prévus : ${project.financials.projectedMonthlyRevenue}
- Dépenses mensuelles prévues : ${project.financials.projectedMonthlyExpenses}
- Justificatifs joints : ${project.documents.length}

Question de l'entrepreneur : ${question}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new AppError("L'assistant n'a pas renvoyé de réponse exploitable.", 502, 'AI_EMPTY_RESPONSE');
    }

    return {
      aiPowered: true,
      answer: text,
      missingInformation,
      budgetChecklist,
      disclaimer: DISCLAIMER,
    };
  } catch (error) {
    console.error('Gemini assistant error:', error);
    throw new AppError(
      "Le service d'assistant IA est momentanément indisponible. Vérifiez la clé GEMINI_API_KEY dans les paramètres.",
      502,
      'AI_PROVIDER_ERROR'
    );
  }
}
