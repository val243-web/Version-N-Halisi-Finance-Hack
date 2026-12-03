import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  FolderKanban,
  HelpCircle,
  Info,
  Settings,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Currency,
  IdentityVerificationStatus,
  type UserProfile,
} from '../../../shared/contracts/index.ts';
import type { AppRoute } from '../../layouts/AppShell.tsx';
import { apiRequest } from '../../services/api.ts';
import { useAuthStore } from '../../store/authStore.ts';
import { getIdentityStatusLabel } from '../../utils/format.ts';
import { Button, Card, FormField, inputBaseClass } from '../../components/ui/Primitives.tsx';

export const ProfileScreen: React.FC<{
  user: UserProfile;
  onBack: () => void;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}> = ({ user, onBack, onNavigate, onLogout }) => {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  const [section, setSection] = useState<'main' | 'settings' | 'help' | 'about'>('main');
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email || '');
  const [preferredCurrency, setPreferredCurrency] = useState<Currency>(
    user.preferredCurrency
  );
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ user: UserProfile }>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          email: email.trim() || null,
          preferredCurrency,
        }),
      }),
    onSuccess: (res) => {
      setUser(res.user);
      setSavedMsg('Vos préférences ont été enregistrées.');
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  if (section === 'settings') {
    return (
      <div className="px-4 py-6 sm:px-8 max-w-xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSection('main')}
            aria-label="Retour"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-[#171717]" />
          </button>
          <h1 className="text-xl font-bold text-[#171717]">Paramètres</h1>
        </div>

        <Card className="space-y-4">
          {savedMsg && (
            <div className="p-3 rounded-xl bg-[#ECFDF5] text-xs font-medium text-[#10B981]">
              {savedMsg}
            </div>
          )}
          <FormField label="Nom complet">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField label="Adresse e-mail">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField label="Devise par défaut (USD / CDF)">
            <select
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value as Currency)}
              className={inputBaseClass}
            >
              <option value={Currency.USD}>Dollar américain (USD)</option>
              <option value={Currency.CDF}>Franc congolais (CDF)</option>
            </select>
          </FormField>
          <Button
            fullWidth
            loading={updateMutation.isPending}
            onClick={() => updateMutation.mutate()}
          >
            Enregistrer les modifications
          </Button>
        </Card>
      </div>
    );
  }

  if (section === 'help' || section === 'about') {
    return (
      <div className="px-4 py-6 sm:px-8 max-w-xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSection('main')}
            aria-label="Retour"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-[#171717]" />
          </button>
          <h1 className="text-xl font-bold text-[#171717]">
            {section === 'help' ? 'Aide & Support' : 'À propos de FoundCredit'}
          </h1>
        </div>

        <Card className="space-y-3 text-xs text-[#777777] leading-relaxed">
          {section === 'help' ? (
            <>
              <p className="text-sm font-bold text-[#171717]">
                Accompagnement entrepreneur
              </p>
              <p>
                Utilisez l’assistant sur chaque fiche projet pour structurer vos
                prévisions et repérer les pièces justificatives utiles avant la
                soumission de votre demande.
              </p>
              <p>
                Pour les paiements d’échéances, chaque transaction attend la
                confirmation officielle du partenaire financier avant de passer au
                statut Payé.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-[#171717]">
                FoundCredit — « Financer les idées. Propulser les entrepreneurs. »
              </p>
              <p>
                FoundCredit est une plateforme d’accompagnement entrepreneurial
                et de mise en relation avec les partenaires financiers habilités.
              </p>
              <p>
                Les analyses algorithmiques ou assistées par IA sont fournies à
                titre explicatif et ne constituent jamais une décision officielle
                d’octroi de crédit.
              </p>
            </>
          )}
        </Card>
      </div>
    );
  }

  const rows: Array<{
    label: string;
    subtitle?: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      label: 'Vérification d’identité Halisi',
      subtitle: getIdentityStatusLabel(user.identityStatus),
      icon: (
        <ShieldCheck
          className={`w-5 h-5 ${
            user.identityStatus === IdentityVerificationStatus.VERIFIED
              ? 'text-[#10B981]'
              : 'text-[#8B1E3F]'
          }`}
        />
      ),
      onClick: () => onNavigate('identity'),
    },
    {
      label: 'Mes projets',
      icon: <FolderKanban className="w-5 h-5 text-[#8B1E3F]" />,
      onClick: () => onNavigate('projects'),
    },
    {
      label: 'Mes crédits',
      icon: <Wallet className="w-5 h-5 text-[#8B1E3F]" />,
      onClick: () => onNavigate('credits'),
    },
    {
      label: 'Paramètres',
      subtitle: `Devise : ${user.preferredCurrency}`,
      icon: <Settings className="w-5 h-5 text-[#777777]" />,
      onClick: () => setSection('settings'),
    },
    {
      label: 'Aide & Support',
      icon: <HelpCircle className="w-5 h-5 text-[#777777]" />,
      onClick: () => setSection('help'),
    },
    {
      label: 'À propos',
      icon: <Info className="w-5 h-5 text-[#777777]" />,
      onClick: () => setSection('about'),
    },
  ];

  return (
    <div className="px-4 py-6 sm:px-8 max-w-xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#171717]" />
        </button>
        <h1 className="text-xl font-bold text-[#171717]">Mon profil</h1>
      </div>

      <div className="flex flex-col items-center text-center space-y-2">
        <img
          src="/src/assets/images/entrepreneur_avatar_1796282047457.jpg"
          alt={user.fullName}
          referrerPolicy="no-referrer"
          className="w-24 h-24 rounded-full object-cover border-2 border-[#E8E8E8] bg-[#FAF4F5]"
        />
        <h2 className="text-lg font-bold text-[#171717]">{user.fullName}</h2>
        <p className="text-xs text-[#777777]">
          Entrepreneur · {user.phone}
          {user.email ? ` · ${user.email}` : ''}
        </p>
      </div>

      <Card className="divide-y divide-[#E8E8E8] p-0 overflow-hidden">
        {rows.map((row) => (
          <button
            key={row.label}
            type="button"
            onClick={row.onClick}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8F9FA] transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              {row.icon}
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#171717] truncate">
                  {row.label}
                </p>
                {row.subtitle && (
                  <p className="text-xs text-[#777777] truncate">{row.subtitle}</p>
                )}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#777777] shrink-0" />
          </button>
        ))}
      </Card>

      <Button fullWidth onClick={onLogout}>
        Se déconnecter
      </Button>
    </div>
  );
};
