import React, { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Bot,
  FileText,
  FolderPlus,
  MapPin,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Currency,
  ProjectPathway,
  ProjectSector,
  type ProjectSummary,
} from '../../../shared/contracts/index.ts';
import { apiRequest } from '../../services/api.ts';
import {
  formatMoney,
  getPathwayLabel,
  getProjectStatusLabel,
  getSectorLabel,
} from '../../utils/format.ts';
import {
  AmountStepper,
  Button,
  Card,
  FormField,
  inputBaseClass,
  StepIndicator,
} from '../../components/ui/Primitives.tsx';

interface ProjectDetailResponse {
  project: ProjectSummary & {
    documents: Array<{
      id: string;
      title: string;
      documentType: string;
      fileName: string;
      mimeType: string;
      createdAt: string;
    }>;
  };
}

interface AssistantResponse {
  aiPowered: boolean;
  answer: string;
  missingInformation: string[];
  budgetChecklist: string[];
  disclaimer: string;
}

export const ProjectsListScreen: React.FC<{
  onNewProject: () => void;
  onSelectProject: (projectId: string) => void;
  onBack: () => void;
}> = ({ onNewProject, onSelectProject, onBack }) => {
  const query = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiRequest<{ projects: ProjectSummary[] }>('/projects'),
  });

  const projects = query.data?.projects ?? [];

  return (
    <div className="px-4 py-6 sm:px-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-[#171717]" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-[#171717]">Mes projets</h1>
            <p className="text-xs text-[#777777]">
              Structurez vos activités et suivez vos besoins financiers
            </p>
          </div>
        </div>
        <Button onClick={onNewProject}>
          <Plus className="w-4 h-4" />
          <span>Nouveau</span>
        </Button>
      </div>

      {query.isLoading ? (
        <Card className="py-12 text-center text-sm text-[#777777]">
          Chargement de vos projets...
        </Card>
      ) : projects.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <FolderPlus className="w-10 h-10 text-[#8B1E3F] mx-auto" />
          <div className="space-y-1 max-w-sm mx-auto">
            <h2 className="text-base font-bold text-[#171717]">
              Aucun projet enregistré
            </h2>
            <p className="text-xs text-[#777777]">
              Que vous disposiez déjà d’un capital partiel ou non, créez votre
              fiche projet en 3 étapes simples.
            </p>
          </div>
          <Button onClick={onNewProject}>Créer un projet</Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((p) => (
            <Card
              key={p.id}
              onClick={() => onSelectProject(p.id)}
              className="space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#171717] truncate">
                    {p.name}
                  </h2>
                  <p className="text-xs text-[#777777] mt-0.5">
                    {getSectorLabel(p.sector)} · {p.location}
                  </p>
                </div>
                <span className="text-sm font-bold text-[#8B1E3F] tabular-nums whitespace-nowrap">
                  {formatMoney(p.financials.requestedFinancing, p.financials.currency)}
                </span>
              </div>

              <p className="text-xs text-[#777777] line-clamp-2">{p.description}</p>

              <div className="pt-2 border-t border-[#E8E8E8] flex items-center justify-between text-xs">
                <span className="text-[#777777]">{getPathwayLabel(p.pathway)}</span>
                <span className="font-semibold text-[#10B981]">
                  {getProjectStatusLabel(p.status)}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const ProjectWizardScreen: React.FC<{
  defaultCurrency: Currency;
  onCancel: () => void;
  onCreated: (projectId: string) => void;
}> = ({ defaultCurrency, onCancel, onCreated }) => {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);

  const [pathway, setPathway] = useState<ProjectPathway>(
    ProjectPathway.WITH_EXISTING_CAPITAL
  );
  const [name, setName] = useState('');
  const [sector, setSector] = useState<ProjectSector>(ProjectSector.COMMERCE);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [totalProjectCost, setTotalProjectCost] = useState(500);
  const [availableCapital, setAvailableCapital] = useState(200);
  const [projectedMonthlyRevenue, setProjectedMonthlyRevenue] = useState(450);
  const [projectedMonthlyExpenses, setProjectedMonthlyExpenses] = useState(220);
  const [documents, setDocuments] = useState<
    Array<{
      title: string;
      documentType: 'QUOTE' | 'BUSINESS_PLAN' | 'ID_PROOF' | 'ACTIVITY_PHOTO' | 'OTHER';
      fileName: string;
      mimeType: string;
    }>
  >([]);
  const [docTitle, setDocTitle] = useState('');

  const effectiveCapital =
    pathway === ProjectPathway.WITHOUT_CAPITAL ? 0 : availableCapital;
  const computedFinancing = Math.max(0, totalProjectCost - effectiveCapital);

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ project: ProjectSummary }>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          pathway,
          sector,
          description,
          location,
          targetAudience,
          currency,
          totalProjectCost,
          availableCapital: effectiveCapital,
          projectedMonthlyRevenue,
          projectedMonthlyExpenses,
          documents,
        }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onCreated(res.project.id);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création.');
    },
  });

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (name.trim().length < 3) {
        setError('Veuillez indiquer le nom de votre projet (min. 3 caractères).');
        return;
      }
      if (description.trim().length < 15) {
        setError('Veuillez décrire votre projet (min. 15 caractères).');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (location.trim().length < 2 || targetAudience.trim().length < 3) {
        setError('Veuillez renseigner la localisation et la clientèle cible.');
        return;
      }
      if (totalProjectCost <= 0 || computedFinancing <= 0) {
        setError(
          'Le coût total et le besoin de financement calculé doivent être supérieurs à 0.'
        );
        return;
      }
      setStep(3);
    }
  };

  const handleAddDocFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocuments((prev) => [
      ...prev,
      {
        title: docTitle.trim() || file.name,
        documentType: 'QUOTE',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
      },
    ]);
    setDocTitle('');
  };

  return (
    <div className="px-4 py-6 sm:px-8 max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : onCancel())}
          aria-label="Retour"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#171717]" />
        </button>
        <h1 className="text-xl font-bold text-[#171717]">Créer mon projet</h1>
      </div>

      <StepIndicator currentStep={step} totalSteps={3} />

      <Card className="space-y-5">
        {error && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626] font-medium">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#171717]">
                Parlez-nous de votre projet
              </h2>
              <p className="text-xs text-[#777777] mt-0.5">
                Sélectionnez votre situation actuelle pour adapter l’accompagnement.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPathway(ProjectPathway.WITH_EXISTING_CAPITAL)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  pathway === ProjectPathway.WITH_EXISTING_CAPITAL
                    ? 'border-[#8B1E3F] bg-[#FAF4F5]'
                    : 'border-[#E8E8E8] bg-white hover:bg-[#F8F9FA]'
                }`}
              >
                <p className="text-xs font-bold text-[#8B1E3F]">Parcours 1</p>
                <p className="text-xs font-medium text-[#171717] mt-1">
                  J’ai déjà un capital, mais il est insuffisant.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPathway(ProjectPathway.WITHOUT_CAPITAL);
                  setAvailableCapital(0);
                }}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  pathway === ProjectPathway.WITHOUT_CAPITAL
                    ? 'border-[#8B1E3F] bg-[#FAF4F5]'
                    : 'border-[#E8E8E8] bg-white hover:bg-[#F8F9FA]'
                }`}
              >
                <p className="text-xs font-bold text-[#8B1E3F]">Parcours 2</p>
                <p className="text-xs font-medium text-[#171717] mt-1">
                  Je veux entreprendre, mais je n’ai pas encore de capital.
                </p>
              </button>
            </div>

            <FormField label="Nom du projet">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Boutique de vêtements à Bukavu"
                className={inputBaseClass}
              />
            </FormField>

            <FormField label="Quel est votre type d’activité ?">
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value as ProjectSector)}
                className={inputBaseClass}
              >
                {Object.values(ProjectSector).map((s) => (
                  <option key={s} value={s}>
                    {getSectorLabel(s)}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Décrivez votre projet">
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ouverture ou développement d'une boutique de vêtements et accessoires..."
                className={inputBaseClass}
              />
            </FormField>

            <Button fullWidth onClick={handleNext}>
              <span>Suivant</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#171717]">
              Marché et prévisions financières
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Localisation">
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Bukavu, Sud-Kivu"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField label="Clientèle cible">
                <input
                  type="text"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  placeholder="Jeunes actifs et familles"
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <FormField label="Devise du budget">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className={inputBaseClass}
              >
                <option value={Currency.USD}>USD ($)</option>
                <option value={Currency.CDF}>Franc congolais (CDF)</option>
              </select>
            </FormField>

            <FormField label="Coût total du projet">
              <AmountStepper
                value={totalProjectCost}
                onChange={setTotalProjectCost}
                step={currency === Currency.USD ? 50 : 50000}
                currencyLabel={currency}
              />
            </FormField>

            {pathway === ProjectPathway.WITH_EXISTING_CAPITAL && (
              <FormField label="Capital personnel disponible">
                <AmountStepper
                  value={availableCapital}
                  onChange={setAvailableCapital}
                  step={currency === Currency.USD ? 50 : 50000}
                  max={totalProjectCost}
                  currencyLabel={currency}
                />
              </FormField>
            )}

            <div className="p-3.5 rounded-xl bg-[#FAF4F5] border border-[#E8E8E8] flex items-center justify-between">
              <span className="text-xs font-medium text-[#777777]">
                Financement recherché (calculé)
              </span>
              <span className="text-base font-bold text-[#8B1E3F] tabular-nums">
                {formatMoney(computedFinancing, currency)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Revenus mensuels prévisionnels">
                <AmountStepper
                  value={projectedMonthlyRevenue}
                  onChange={setProjectedMonthlyRevenue}
                  step={currency === Currency.USD ? 50 : 50000}
                  currencyLabel={currency}
                />
              </FormField>
              <FormField label="Dépenses mensuelles prévisionnelles">
                <AmountStepper
                  value={projectedMonthlyExpenses}
                  onChange={setProjectedMonthlyExpenses}
                  step={currency === Currency.USD ? 25 : 25000}
                  currencyLabel={currency}
                />
              </FormField>
            </div>

            <Button fullWidth onClick={handleNext}>
              <span>Suivant</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h2 className="text-base font-bold text-[#171717]">
              Justificatifs et récapitulatif
            </h2>

            <div className="space-y-3">
              <FormField label="Ajouter un justificatif (devis, facture proforma, plan)">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Libellé (ex: Devis stock initial)"
                    className={inputBaseClass}
                  />
                  <label className="min-h-[46px] px-4 rounded-xl border border-[#E8E8E8] bg-[#F8F9FA] inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#8B1E3F] hover:bg-[#FAF4F5] cursor-pointer whitespace-nowrap shrink-0">
                    <FileText className="w-4 h-4" />
                    <span>Choisir un fichier</span>
                    <input
                      type="file"
                      onChange={handleAddDocFile}
                      className="sr-only"
                    />
                  </label>
                </div>
              </FormField>

              {documents.length > 0 && (
                <ul className="space-y-2">
                  {documents.map((doc, idx) => (
                    <li
                      key={`${doc.fileName}-${idx}`}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[#F8F9FA] border border-[#E8E8E8] text-xs"
                    >
                      <span className="truncate font-medium text-[#171717]">
                        {doc.title} ({doc.fileName})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDocuments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Retirer"
                        className="p-1 text-[#777777] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FA] border border-[#E8E8E8] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#777777]">Projet</span>
                <span className="font-bold text-[#171717]">{name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777777]">Parcours</span>
                <span className="font-medium text-[#171717]">
                  {getPathwayLabel(pathway)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777777]">Coût total</span>
                <span className="font-medium tabular-nums">
                  {formatMoney(totalProjectCost, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#777777]">Capital personnel</span>
                <span className="font-medium tabular-nums">
                  {formatMoney(effectiveCapital, currency)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E8E8E8]">
                <span className="font-semibold text-[#171717]">Financement recherché</span>
                <span className="font-bold text-[#8B1E3F] tabular-nums">
                  {formatMoney(computedFinancing, currency)}
                </span>
              </div>
            </div>

            <Button
              fullWidth
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Enregistrer mon projet
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
};

export const ProjectDetailScreen: React.FC<{
  projectId: string;
  onBack: () => void;
  onStartCreditRequest: (projectId: string) => void;
}> = ({ projectId, onBack, onStartCreditRequest }) => {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState('');
  const [assistantResult, setAssistantResult] = useState<AssistantResponse | null>(null);

  const detailQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => apiRequest<ProjectDetailResponse>(`/projects/${projectId}`),
  });

  const assistantMutation = useMutation({
    mutationFn: (q: string) =>
      apiRequest<AssistantResponse>(`/projects/${projectId}/assistant`, {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      }),
    onSuccess: (res) => {
      setAssistantResult(res);
      setQuestion('');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/projects/${projectId}/archive`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onBack();
    },
  });

  const project = detailQuery.data?.project;

  if (detailQuery.isLoading || !project) {
    return (
      <div className="px-4 py-12 text-center text-sm text-[#777777]">
        Chargement du dossier projet...
      </div>
    );
  }

  const netCashflow =
    project.financials.projectedMonthlyRevenue -
    project.financials.projectedMonthlyExpenses;

  return (
    <div className="px-4 py-6 sm:px-8 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-[#171717]" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-[#171717] truncate">
              {project.name}
            </h1>
            <p className="text-xs text-[#777777] flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {project.location} · {getSectorLabel(project.sector)}
              </span>
            </p>
          </div>
        </div>
        <Button onClick={() => onStartCreditRequest(project.id)}>
          Demander un crédit
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Project Financials & Info */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#8B1E3F]">
                {getPathwayLabel(project.pathway)}
              </span>
              <span className="text-xs font-semibold text-[#10B981]">
                {getProjectStatusLabel(project.status)}
              </span>
            </div>

            <p className="text-sm text-[#171717] leading-relaxed">
              {project.description}
            </p>

            <div className="text-xs text-[#777777]">
              Clientèle cible :{' '}
              <span className="font-medium text-[#171717]">
                {project.targetAudience}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E8E8E8]">
              <div className="p-3 rounded-xl bg-[#F8F9FA]">
                <p className="text-xs text-[#777777]">Coût total</p>
                <p className="text-base font-bold tabular-nums text-[#171717]">
                  {formatMoney(
                    project.financials.totalProjectCost,
                    project.financials.currency
                  )}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF4F5]">
                <p className="text-xs text-[#777777]">Financement recherché</p>
                <p className="text-base font-bold tabular-nums text-[#8B1E3F]">
                  {formatMoney(
                    project.financials.requestedFinancing,
                    project.financials.currency
                  )}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F9FA]">
                <p className="text-xs text-[#777777]">Revenus mensuels prévus</p>
                <p className="text-sm font-bold tabular-nums text-[#10B981]">
                  {formatMoney(
                    project.financials.projectedMonthlyRevenue,
                    project.financials.currency
                  )}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F9FA]">
                <p className="text-xs text-[#777777]">Excédent mensuel estimé</p>
                <p className="text-sm font-bold tabular-nums text-[#171717]">
                  {formatMoney(netCashflow, project.financials.currency)}
                </p>
              </div>
            </div>
          </Card>

          <div className="flex justify-end">
            <Button
              variant="ghost"
              loading={archiveMutation.isPending}
              onClick={() => archiveMutation.mutate()}
            >
              <Archive className="w-4 h-4" />
              <span>Archiver ce projet</span>
            </Button>
          </div>
        </div>

        {/* Intelligent Entrepreneur Assistant */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FAF4F5] flex items-center justify-center text-[#8B1E3F]">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#171717]">
                  Assistant de présentation
                </h2>
                <p className="text-xs text-[#777777]">
                  Structurez votre budget et identifiez les manques
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                'Quelles informations manquent ?',
                'Comment estimer mes dépenses ?',
                'Expliquez ma capacité de remboursement',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => assistantMutation.mutate(preset)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-[#F8F9FA] border border-[#E8E8E8] text-[#171717] hover:border-[#8B1E3F]/50 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (question.trim().length >= 2) {
                  assistantMutation.mutate(question.trim());
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Posez une question financière..."
                className={inputBaseClass}
              />
              <Button
                type="submit"
                loading={assistantMutation.isPending}
                aria-label="Envoyer la question"
              >
                <Send className="w-4 h-4" />
              </Button>
            </form>

            {assistantMutation.isError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] text-xs text-[#DC2626]">
                {assistantMutation.error instanceof Error
                  ? assistantMutation.error.message
                  : "Impossible de joindre l'assistant."}
              </div>
            )}

            {assistantResult && (
              <div className="space-y-3 pt-3 border-t border-[#E8E8E8] text-xs">
                <p className="text-[#171717] leading-relaxed">
                  {assistantResult.answer}
                </p>

                {assistantResult.missingInformation.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-bold text-[#F59E0B]">
                      Éléments à compléter :
                    </p>
                    <ul className="list-disc pl-4 text-[#777777] space-y-1">
                      {assistantResult.missingInformation.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[11px] text-[#777777] bg-[#F8F9FA] p-2.5 rounded-xl">
                  {assistantResult.disclaimer}
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
