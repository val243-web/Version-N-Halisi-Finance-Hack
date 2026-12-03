import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  Info,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreditRequestStatus,
  EvaluationFactorCategory,
  type CreditRequestSummary,
  type EvaluationReport,
} from '../../../shared/contracts/index.ts';
import { apiRequest } from '../../services/api.ts';
import { formatMoney, getCreditRequestStatusLabel } from '../../utils/format.ts';
import { Button, Card, FormField, inputBaseClass } from '../../components/ui/Primitives.tsx';

export const EvaluationScreen: React.FC<{
  creditRequestId: string;
  onBack: () => void;
  onViewCredits: () => void;
}> = ({ creditRequestId, onBack, onViewCredits }) => {
  const queryClient = useQueryClient();
  const [partnerName, setPartnerName] = useState('Institution Partenaire Microfinance');
  const [interestRatePercent, setInterestRatePercent] = useState(5);
  const [partnerFeesAmount, setPartnerFeesAmount] = useState(10);

  const reqQuery = useQuery({
    queryKey: ['credit-request', creditRequestId],
    queryFn: () =>
      apiRequest<{ creditRequest: CreditRequestSummary }>(
        `/credit-requests/${creditRequestId}`
      ),
  });

  const evalQuery = useQuery({
    queryKey: ['evaluations', creditRequestId],
    queryFn: () =>
      apiRequest<{ evaluations: EvaluationReport[] }>(
        `/credit-requests/${creditRequestId}/evaluations`
      ),
  });

  const runEvalMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ evaluation: EvaluationReport }>(
        `/credit-requests/${creditRequestId}/evaluate`,
        { method: 'POST' }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluations', creditRequestId] });
      queryClient.invalidateQueries({ queryKey: ['credit-request', creditRequestId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const sandboxDecisionMutation = useMutation({
    mutationFn: (approved: boolean) =>
      apiRequest('/integrations/sandbox/partner-decision', {
        method: 'POST',
        body: JSON.stringify({
          creditRequestId,
          approved,
          partnerName,
          interestRatePercent,
          partnerFeesAmount,
        }),
      }),
    onSuccess: (_data, approved) => {
      queryClient.invalidateQueries({ queryKey: ['credit-request', creditRequestId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['credits'] });
      if (approved) {
        onViewCredits();
      }
    },
  });

  const request = reqQuery.data?.creditRequest;
  const latestReport = evalQuery.data?.evaluations?.[0] ?? null;

  return (
    <div className="px-4 py-6 sm:px-8 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#171717]" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-[#171717]">Évaluation du projet</h1>
          {request && (
            <p className="text-xs text-[#777777]">
              Statut :{' '}
              <span className="font-semibold text-[#8B1E3F]">
                {getCreditRequestStatusLabel(request.status)}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Analysis Visual Header matching mockup Screen 7 */}
      <Card className="flex flex-col sm:flex-row items-center gap-5">
        <img
          src="/src/assets/images/evaluation_assistant_bot_1796282046934.jpg"
          alt="Analyse explicable du dossier FoundCredit"
          referrerPolicy="no-referrer"
          className="w-36 h-36 rounded-2xl object-cover border border-[#E8E8E8] bg-white shrink-0"
        />
        <div className="flex-1 space-y-2.5 text-center sm:text-left">
          <h2 className="text-base font-bold text-[#171717]">
            {latestReport ? 'Analyse explicable générée' : 'Évaluation en attente'}
          </h2>
          <div className="space-y-1.5 text-xs text-[#171717]">
            <p className="flex items-center justify-center sm:justify-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>Analyse du projet et des prévisions</span>
            </p>
            <p className="flex items-center justify-center sm:justify-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>Vérification du profil et du statut Halisi</span>
            </p>
            <p className="flex items-center justify-center sm:justify-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>Estimation de la capacité de remboursement</span>
            </p>
          </div>
          {!latestReport && (
            <Button
              loading={runEvalMutation.isPending}
              onClick={() => runEvalMutation.mutate()}
            >
              Lancer l’analyse explicable
            </Button>
          )}
        </div>
      </Card>

      {latestReport && (
        <div className="space-y-4">
          {/* Metrics Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card>
              <p className="text-xs text-[#777777]">Excédent mensuel net</p>
              <p className="text-lg font-bold tabular-nums text-[#171717] mt-1">
                {formatMoney(
                  latestReport.estimatedMonthlyNetCashflow,
                  latestReport.currency
                )}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-[#777777]">Capacité prudente / mois</p>
              <p className="text-lg font-bold tabular-nums text-[#10B981] mt-1">
                {formatMoney(
                  latestReport.estimatedRepaymentCapacity,
                  latestReport.currency
                )}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-[#777777]">Complétude du dossier</p>
              <p className="text-lg font-bold tabular-nums text-[#8B1E3F] mt-1">
                {latestReport.completenessScore} / 100
              </p>
            </Card>
          </div>

          {/* Summary & Non-Official Notice */}
          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-[#171717]">Synthèse explicable</h3>
            <p className="text-xs text-[#171717] leading-relaxed">
              {latestReport.advisorySummary}
            </p>
            <div className="p-3 rounded-xl bg-[#FAF4F5] border border-[#E8E8E8] flex items-start gap-2.5 text-xs text-[#171717]">
              <Info className="w-4 h-4 text-[#8B1E3F] shrink-0 mt-0.5" />
              <span>{latestReport.decisionNotice}</span>
            </div>
          </Card>

          {/* Explainable Factors */}
          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-[#171717]">
              Facteurs retenus et points de vigilance
            </h3>
            <div className="divide-y divide-[#E8E8E8]">
              {latestReport.factors.map((factor) => (
                <div key={factor.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                  {factor.category === EvaluationFactorCategory.STRENGTH && (
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  )}
                  {factor.category === EvaluationFactorCategory.RISK && (
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  )}
                  {factor.category === EvaluationFactorCategory.MISSING_INFO && (
                    <HelpCircle className="w-4 h-4 text-[#8B1E3F] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="text-xs font-bold text-[#171717]">{factor.title}</p>
                    <p className="text-xs text-[#777777] mt-0.5 leading-relaxed">
                      {factor.explanation}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Explicit Partner Decision Sandbox Helper (when awaiting real partner webhook) */}
          {request &&
            request.status !== CreditRequestStatus.APPROVED &&
            request.status !== CreditRequestStatus.REJECTED && (
              <Card className="space-y-4 bg-[#FFFBEB] border-[#F59E0B]/40">
                <div>
                  <h3 className="text-sm font-bold text-[#171717]">
                    En attente de décision du partenaire financier habilité
                  </h3>
                  <p className="text-xs text-[#777777] mt-1">
                    Outil de démonstration Sandbox (non officiel) : saisissez les
                    conditions communiquées par le partenaire pour tester la suite
                    du parcours (création de crédit et échéancier).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <FormField label="Nom du partenaire">
                    <input
                      type="text"
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField label="Taux partenaire (%)">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      value={interestRatePercent}
                      onChange={(e) => setInterestRatePercent(Number(e.target.value))}
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField label={`Frais dossier (${request.currency})`}>
                    <input
                      type="number"
                      min={0}
                      value={partnerFeesAmount}
                      onChange={(e) => setPartnerFeesAmount(Number(e.target.value))}
                      className={inputBaseClass}
                    />
                  </FormField>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    loading={sandboxDecisionMutation.isPending}
                    onClick={() => sandboxDecisionMutation.mutate(true)}
                  >
                    Simuler approbation partenaire
                  </Button>
                  <Button
                    variant="secondary"
                    loading={sandboxDecisionMutation.isPending}
                    onClick={() => sandboxDecisionMutation.mutate(false)}
                  >
                    Simuler refus partenaire
                  </Button>
                </div>
              </Card>
            )}
        </div>
      )}
    </div>
  );
};
