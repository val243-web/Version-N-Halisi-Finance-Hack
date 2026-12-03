import React from 'react';
import {
  ArrowRight,
  Bell,
  ChevronRight,
  ClipboardList,
  FolderPlus,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  CreditContract,
  CreditRequestSummary,
  NotificationItem,
  ProjectSummary,
  RepaymentInstallment,
  UserProfile,
} from '../../../shared/contracts/index.ts';
import {
  CreditRequestStatus,
  IdentityVerificationStatus,
  ProjectStatus,
} from '../../../shared/contracts/index.ts';
import type { AppRoute } from '../../layouts/AppShell.tsx';
import {
  formatDateFr,
  formatMoney,
  getCreditRequestStatusLabel,
  getIdentityStatusLabel,
  getProjectStatusLabel,
} from '../../utils/format.ts';
import { Card } from '../../components/ui/Primitives.tsx';

export interface DashboardData {
  user: UserProfile;
  availableBalance: {
    amount: number;
    currency: UserProfile['preferredCurrency'];
    source: string;
  } | null;
  projects: ProjectSummary[];
  creditRequests: CreditRequestSummary[];
  credits: CreditContract[];
  activeRepaymentSummary: {
    credit: CreditContract;
    paidInstallments: number;
    totalInstallments: number;
    nextInstallment: RepaymentInstallment | null;
  } | null;
  recentNotifications: NotificationItem[];
  unreadNotificationsCount: number;
}

interface DashboardScreenProps {
  data: DashboardData;
  onNavigate: (route: AppRoute, payload?: { projectId?: string; creditRequestId?: string }) => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  data,
  onNavigate,
}) => {
  const firstName = data.user.fullName.split(' ')[0] || data.user.fullName;

  const quickActions: Array<{
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      label: 'Nouveau projet',
      icon: <FolderPlus className="w-5 h-5 text-[#8B1E3F]" />,
      onClick: () => onNavigate('project-new'),
    },
    {
      label: 'Demande de crédit',
      icon: <ClipboardList className="w-5 h-5 text-[#8B1E3F]" />,
      onClick: () => onNavigate('credit-request'),
    },
    {
      label: 'Suivi',
      icon: <TrendingUp className="w-5 h-5 text-[#8B1E3F]" />,
      onClick: () => onNavigate('credits'),
    },
    {
      label: 'Identité',
      icon: <ShieldCheck className="w-5 h-5 text-[#8B1E3F]" />,
      onClick: () => onNavigate('identity'),
    },
  ];

  const getProjectProgressPercent = (status: ProjectStatus): number => {
    switch (status) {
      case ProjectStatus.FUNDED:
        return 100;
      case ProjectStatus.IN_EVALUATION:
        return 75;
      case ProjectStatus.READY:
        return 50;
      default:
        return 25;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bordeaux Header matching mockup */}
      <section className="bg-[#8B1E3F] text-white px-5 pt-6 pb-8 rounded-b-[28px] lg:rounded-3xl lg:mt-6 lg:mx-6">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Bonjour, {firstName}
            </h1>
            <p className="text-xs sm:text-sm text-white/85 mt-0.5">
              Voici un aperçu de votre activité
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="shrink-0 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Ouvrir mon profil"
          >
            <img
              src="/src/assets/images/entrepreneur_avatar_1796282047457.jpg"
              alt={data.user.fullName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border-2 border-white/80 bg-white"
            />
          </button>
        </div>

        {/* Balance Card (only displays real ledger balance when credits exist) */}
        <div className="bg-[#FAF4F5] text-[#171717] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#8B1E3F] text-white flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-[#777777] font-medium">
                {data.availableBalance
                  ? 'Solde restant des crédits actifs'
                  : 'Solde disponible (aucun crédit débloqué)'}
              </p>
              <p className="text-2xl sm:text-3xl font-bold tabular-nums text-[#171717] mt-0.5">
                {data.availableBalance
                  ? formatMoney(data.availableBalance.amount, data.availableBalance.currency)
                  : formatMoney(0, data.user.preferredCurrency)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('credits')}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-[#8B1E3F] hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Détails
          </button>
        </div>
      </section>

      <div className="px-4 sm:px-6 space-y-6">
        {/* Identity Banner if not yet verified */}
        {data.user.identityStatus !== IdentityVerificationStatus.VERIFIED && (
          <Card
            onClick={() => onNavigate('identity')}
            className="flex items-center justify-between gap-4 bg-[#FFFBEB] border-[#F59E0B]/40"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-[#F59E0B] shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#171717]">
                  Vérification Halisi : {getIdentityStatusLabel(data.user.identityStatus)}
                </p>
                <p className="text-xs text-[#777777]">
                  Complétez votre vérification d’identité pour appuyer vos demandes.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#777777] shrink-0" />
          </Card>
        )}

        {/* 4 Quick Actions matching mockup */}
        <section aria-label="Actions rapides" className="grid grid-cols-4 gap-2 sm:gap-4">
          {quickActions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className="flex flex-col items-center gap-2 py-2 px-1 rounded-2xl hover:bg-white transition-colors cursor-pointer min-h-[44px]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#FAF4F5] border border-[#E8E8E8] flex items-center justify-center">
                {action.icon}
              </div>
              <span className="text-[11px] sm:text-xs font-medium text-[#171717] text-center leading-tight">
                {action.label}
              </span>
            </button>
          ))}
        </section>

        {/* Main 2-column responsive content on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Mes projets */}
          <section className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#171717]">Mes projets</h2>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline min-h-[44px] px-1 cursor-pointer"
              >
                <span>Voir tout</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {data.projects.length === 0 ? (
              <Card className="text-center py-8 space-y-3">
                <p className="text-sm font-medium text-[#171717]">
                  Vous n’avez pas encore créé de projet entrepreneurial.
                </p>
                <p className="text-xs text-[#777777] max-w-sm mx-auto">
                  Présentez votre idée ou activité existante pour estimer votre
                  besoin de financement.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('project-new')}
                  className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-xl bg-[#8B1E3F] text-white text-xs font-semibold hover:bg-[#731834] cursor-pointer"
                >
                  Créer mon premier projet
                </button>
              </Card>
            ) : (
              <div className="space-y-3">
                {data.projects.slice(0, 3).map((project) => {
                  const pct = getProjectProgressPercent(project.status);
                  return (
                    <Card
                      key={project.id}
                      onClick={() => onNavigate('project-detail', { projectId: project.id })}
                      className="flex items-center gap-3.5"
                    >
                      <img
                        src="/src/assets/images/onboarding_shop_illustration_1796282048142.jpg"
                        alt={project.name}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-[#E8E8E8] shrink-0 bg-[#FAF4F5]"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-[#171717] truncate">
                            {project.name}
                          </h3>
                          <span className="text-xs font-semibold text-[#8B1E3F] tabular-nums whitespace-nowrap">
                            {formatMoney(
                              project.financials.requestedFinancing,
                              project.financials.currency
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-[#777777]">
                          {getProjectStatusLabel(project.status)} · {project.location}
                        </p>
                        <div className="w-full h-2 rounded-full bg-[#E8E8E8] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#10B981]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right column: Requests, Active Credit & Recent Notifications */}
          <div className="lg:col-span-5 space-y-6">
            {/* Active Credit or Latest Credit Requests */}
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#171717]">
                {data.activeRepaymentSummary ? 'Suivi de mon crédit' : 'Mes demandes récentes'}
              </h2>

              {data.activeRepaymentSummary ? (
                <Card
                  onClick={() => onNavigate('credits')}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#171717]">
                      {data.activeRepaymentSummary.credit.partnerName}
                    </span>
                    <span className="text-xs font-semibold text-[#10B981] tabular-nums">
                      {data.activeRepaymentSummary.paidInstallments}/
                      {data.activeRepaymentSummary.totalInstallments} mois
                    </span>
                  </div>
                  <p className="text-xs text-[#777777]">
                    Restant dû :{' '}
                    <span className="font-semibold text-[#171717] tabular-nums">
                      {formatMoney(
                        data.activeRepaymentSummary.credit.remainingBalance,
                        data.activeRepaymentSummary.credit.currency
                      )}
                    </span>
                  </p>
                  {data.activeRepaymentSummary.nextInstallment && (
                    <div className="pt-2 border-t border-[#E8E8E8] flex items-center justify-between text-xs">
                      <span className="text-[#777777]">
                        Prochain paiement :{' '}
                        {formatDateFr(data.activeRepaymentSummary.nextInstallment.dueDate)}
                      </span>
                      <span className="font-bold text-[#8B1E3F] tabular-nums">
                        {formatMoney(
                          data.activeRepaymentSummary.nextInstallment.amountDue,
                          data.activeRepaymentSummary.nextInstallment.currency
                        )}
                      </span>
                    </div>
                  )}
                </Card>
              ) : data.creditRequests.length === 0 ? (
                <Card className="py-5 text-center space-y-2">
                  <p className="text-xs text-[#777777]">
                    Aucune demande de financement soumise pour le moment.
                  </p>
                </Card>
              ) : (
                <div className="space-y-2.5">
                  {data.creditRequests.slice(0, 3).map((req) => (
                    <Card
                      key={req.id}
                      onClick={() =>
                        onNavigate('evaluation', { creditRequestId: req.id })
                      }
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#171717] tabular-nums">
                          {formatMoney(req.requestedAmount, req.currency)} · {req.durationMonths} mois
                        </p>
                        <p className="text-xs text-[#777777] truncate">
                          {getCreditRequestStatusLabel(req.status)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          req.status === CreditRequestStatus.APPROVED
                            ? 'text-[#10B981]'
                            : req.status === CreditRequestStatus.REJECTED
                            ? 'text-[#DC2626]'
                            : 'text-[#8B1E3F]'
                        }`}
                      >
                        Voir
                      </span>
                    </Card>
                  ))}
                </div>
              )}
            </section>

            {/* Notifications récentes */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#171717]">Notifications récentes</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('notifications')}
                  className="text-xs font-semibold text-[#8B1E3F] hover:underline cursor-pointer"
                >
                  Tout voir
                </button>
              </div>
              <Card className="divide-y divide-[#E8E8E8] p-0 overflow-hidden">
                {data.recentNotifications.length === 0 ? (
                  <p className="p-4 text-xs text-[#777777]">Aucune notification récente.</p>
                ) : (
                  data.recentNotifications.slice(0, 3).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate('notifications')}
                      className="w-full text-left p-4 hover:bg-[#F8F9FA] transition-colors flex items-start gap-3 cursor-pointer"
                    >
                      <Bell
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          item.readAt ? 'text-[#777777]' : 'text-[#8B1E3F]'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#171717] truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-[#777777] line-clamp-2 mt-0.5">
                          {item.message}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </Card>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
