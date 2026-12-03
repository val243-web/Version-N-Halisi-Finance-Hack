import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreditRequestSummary, ProjectSummary } from '../../../shared/contracts/index.ts';
import { apiRequest } from '../../services/api.ts';
import { formatMoney } from '../../utils/format.ts';
import {
  AmountStepper,
  Button,
  Card,
  FormField,
  inputBaseClass,
  StepIndicator,
} from '../../components/ui/Primitives.tsx';

export const CreditRequestScreen: React.FC<{
  initialProjectId?: string;
  onBack: () => void;
  onSubmitted: (creditRequestId: string) => void;
}> = ({ initialProjectId, onBack, onSubmitted }) => {
  const queryClient = useQueryClient();
  const projectsQuery = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiRequest<{ projects: ProjectSummary[] }>('/projects'),
  });

  const projects = projectsQuery.data?.projects ?? [];
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    initialProjectId || ''
  );
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [requestedAmount, setRequestedAmount] = useState<number>(300);
  const [durationMonths, setDurationMonths] = useState<number>(6);
  const [purpose, setPurpose] = useState<string>('Démarrage d’activité');
  const [error, setError] = useState<string | null>(null);

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
      setRequestedAmount(projects[0].financials.requestedFinancing);
    } else if (selectedProject) {
      setRequestedAmount((prev) =>
        prev > selectedProject.financials.requestedFinancing
          ? selectedProject.financials.requestedFinancing
          : prev
      );
    }
  }, [projects, selectedProjectId, selectedProject]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!selectedProject) {
        throw new Error('Veuillez d’abord créer un projet.');
      }
      const created = await apiRequest<{ creditRequest: CreditRequestSummary }>(
        '/credit-requests',
        {
          method: 'POST',
          body: JSON.stringify({
            projectId: selectedProject.id,
            requestedAmount,
            durationMonths,
            purpose,
          }),
        }
      );

      await apiRequest(`/credit-requests/${created.creditRequest.id}/submit`, {
        method: 'POST',
      });

      await apiRequest(`/credit-requests/${created.creditRequest.id}/evaluate`, {
        method: 'POST',
      });

      return created.creditRequest.id;
    },
    onSuccess: (creditRequestId) => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      onSubmitted(creditRequestId);
    },
    onError: (err) => {
      setError(
        err instanceof Error ? err.message : 'Erreur lors de la soumission.'
      );
    },
  });

  return (
    <div className="px-4 py-6 sm:px-8 max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : onBack())}
          aria-label="Retour"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#171717]" />
        </button>
        <h1 className="text-xl font-bold text-[#171717]">Demande de crédit</h1>
      </div>

      <StepIndicator currentStep={step} totalSteps={3} />

      {projectsQuery.isLoading ? (
        <Card className="py-10 text-center text-sm text-[#777777]">
          Chargement de vos projets...
        </Card>
      ) : projects.length === 0 ? (
        <Card className="py-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#171717]">
            Créez d’abord un projet entrepreneurial avant de soumettre une demande.
          </p>
          <Button onClick={onBack}>Retour au tableau de bord</Button>
        </Card>
      ) : (
        <Card className="space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626] font-medium">
              {error}
            </div>
          )}

          {step === 1 && selectedProject && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#171717]">
                Détail de votre demande
              </h2>

              <FormField label="Projet concerné">
                <select
                  value={selectedProject.id}
                  onChange={(e) => {
                    const next = projects.find((p) => p.id === e.target.value);
                    setSelectedProjectId(e.target.value);
                    if (next) {
                      setRequestedAmount(next.financials.requestedFinancing);
                    }
                  }}
                  className={inputBaseClass}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatMoney(p.financials.requestedFinancing, p.financials.currency)})
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                label="Montant demandé"
                helperText={`Maximum selon le projet : ${formatMoney(
                  selectedProject.financials.requestedFinancing,
                  selectedProject.financials.currency
                )}`}
              >
                <AmountStepper
                  value={requestedAmount}
                  onChange={setRequestedAmount}
                  step={selectedProject.financials.currency === 'USD' ? 50 : 50000}
                  min={1}
                  max={selectedProject.financials.requestedFinancing}
                  currencyLabel={selectedProject.financials.currency}
                />
              </FormField>

              <FormField label="Durée de remboursement envisagée">
                <select
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(Number(e.target.value))}
                  className={inputBaseClass}
                >
                  {[3, 6, 9, 12, 18, 24].map((m) => (
                    <option key={m} value={m}>
                      {m} mois
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Motif du financement">
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className={inputBaseClass}
                >
                  <option value="Démarrage d’activité">Démarrage d’activité</option>
                  <option value="Renforcement de stock">Renforcement de stock</option>
                  <option value="Achat d’équipement">Achat d’équipement</option>
                  <option value="Extension du point de vente">
                    Extension du point de vente
                  </option>
                </select>
              </FormField>

              <Button
                fullWidth
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
              >
                Vérifier les informations
              </Button>
            </div>
          )}

          {step === 2 && selectedProject && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#171717]">
                Données financières associées
              </h2>

              <div className="p-4 rounded-2xl bg-[#F8F9FA] border border-[#E8E8E8] space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#777777]">Revenus mensuels prévus</span>
                  <span className="font-bold text-[#10B981] tabular-nums">
                    {formatMoney(
                      selectedProject.financials.projectedMonthlyRevenue,
                      selectedProject.financials.currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Dépenses mensuelles prévues</span>
                  <span className="font-bold text-[#171717] tabular-nums">
                    {formatMoney(
                      selectedProject.financials.projectedMonthlyExpenses,
                      selectedProject.financials.currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Capital personnel engagé</span>
                  <span className="font-bold text-[#171717] tabular-nums">
                    {formatMoney(
                      selectedProject.financials.availableCapital,
                      selectedProject.financials.currency
                    )}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#777777] leading-relaxed">
                Les taux d’intérêt et frais applicables seront communiqués
                exclusivement par l’organisme financier partenaire habilité lors
                de son étude finale.
              </p>

              <Button fullWidth onClick={() => setStep(3)}>
                Afficher le récapitulatif
              </Button>
            </div>
          )}

          {step === 3 && selectedProject && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-[#10B981]">
                <CheckCircle2 className="w-5 h-5" />
                <h2 className="text-base font-bold text-[#171717]">
                  Récapitulatif avant soumission
                </h2>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF4F5] border border-[#E8E8E8] space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#777777]">Projet</span>
                  <span className="font-bold text-[#171717]">{selectedProject.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Montant souhaité</span>
                  <span className="font-bold text-[#8B1E3F] tabular-nums">
                    {formatMoney(requestedAmount, selectedProject.financials.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Durée envisagée</span>
                  <span className="font-bold text-[#171717]">{durationMonths} mois</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777777]">Motif</span>
                  <span className="font-medium text-[#171717]">{purpose}</span>
                </div>
              </div>

              <Button
                fullWidth
                loading={submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
              >
                Soumettre ma demande
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
