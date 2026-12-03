import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IdentityVerificationStatus } from '../../../shared/contracts/index.ts';
import { apiRequest } from '../../services/api.ts';
import { getIdentityStatusLabel } from '../../utils/format.ts';
import { Button, Card, FormField, inputBaseClass } from '../../components/ui/Primitives.tsx';

interface IdentityStatusPayload {
  status: IdentityVerificationStatus;
  provider: string;
  providerConfigured: boolean;
  verification: {
    id: string;
    externalReference: string;
    status: IdentityVerificationStatus;
    selfieProvided: boolean;
    documentType: string | null;
    failureReason: string | null;
    providerConfigured: boolean;
    updatedAt: string;
  } | null;
}

export const IdentityScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const queryClient = useQueryClient();
  const [documentType, setDocumentType] = useState<'NATIONAL_ID' | 'PASSPORT' | 'ELECTOR_CARD'>('NATIONAL_ID');
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ['identity-status'],
    queryFn: () => apiRequest<IdentityStatusPayload>('/identity/status'),
  });

  const startMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        verification: IdentityStatusPayload['verification'] & { instructions: string };
      }>('/identity/verify', {
        method: 'POST',
        body: JSON.stringify({
          selfieProvided: Boolean(selfiePreview),
          documentType,
        }),
      }),
    onSuccess: (data) => {
      setFeedback(data.verification.instructions);
      queryClient.invalidateQueries({ queryKey: ['identity-status'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const sandboxCallbackMutation = useMutation({
    mutationFn: (status: IdentityVerificationStatus.VERIFIED | IdentityVerificationStatus.FAILED) =>
      apiRequest('/integrations/sandbox/identity-callback', {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['identity-status'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const handleSelfieUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelfiePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const currentStatus = statusQuery.data?.status ?? IdentityVerificationStatus.NOT_STARTED;
  const verification = statusQuery.data?.verification;
  const providerConfigured = statusQuery.data?.providerConfigured ?? false;

  return (
    <div className="px-4 py-6 sm:px-8 space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-white border border-transparent hover:border-[#E8E8E8] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-[#171717]" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-[#171717]">Vérification d’identité</h1>
          <p className="text-xs text-[#777777]">
            Pour votre sécurité, confirmez votre identité avec Halisi
          </p>
        </div>
      </div>

      <Card className="space-y-5">
        {/* Visual Selfie Frame matching mockup */}
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="relative w-44 h-44 rounded-3xl overflow-hidden bg-[#F8F9FA] border-2 border-[#E8E8E8] flex items-center justify-center">
            {selfiePreview ? (
              <img
                src={selfiePreview}
                alt="Aperçu selfie pour vérification Halisi"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src="/src/assets/images/entrepreneur_avatar_1796282047457.jpg"
                alt="Cadre selfie d'exemple Halisi"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-80"
              />
            )}
            <div className="absolute inset-3 border-2 border-dashed border-white/80 rounded-2xl pointer-events-none" />
          </div>

          <div className="flex items-center justify-center gap-2">
            {currentStatus === IdentityVerificationStatus.VERIFIED && (
              <CheckCircle2 className="w-6 h-6 text-[#10B981]" />
            )}
            {currentStatus === IdentityVerificationStatus.PENDING && (
              <Clock className="w-6 h-6 text-[#F59E0B]" />
            )}
            {currentStatus === IdentityVerificationStatus.FAILED && (
              <AlertCircle className="w-6 h-6 text-[#DC2626]" />
            )}
            {currentStatus === IdentityVerificationStatus.NOT_STARTED && (
              <ShieldCheck className="w-6 h-6 text-[#8B1E3F]" />
            )}
            <span className="text-base font-bold text-[#171717]">
              {getIdentityStatusLabel(currentStatus)}
            </span>
          </div>

          {verification && (
            <p className="text-xs text-[#777777]">
              Référence : <span className="font-medium text-[#171717]">{verification.externalReference}</span>
              {' · '}
              Fournisseur : Halisi
            </p>
          )}
        </div>

        {/* Honest Provider Configuration Notice */}
        {!providerConfigured && (
          <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/30 text-xs text-[#171717] space-y-1">
            <p className="font-semibold">
              Intégration Neotex Halisi en attente de configuration API officielle
            </p>
            <p className="text-[#777777]">
              Conformément aux règles de sécurité FoundCredit, votre identité n’est
              jamais marquée comme vérifiée sans confirmation signée du service
              Halisi réel.
            </p>
          </div>
        )}

        {feedback && (
          <div className="p-3.5 rounded-xl bg-[#FAF4F5] border border-[#E8E8E8] text-xs text-[#171717]">
            {feedback}
          </div>
        )}

        {verification?.failureReason && (
          <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#DC2626]">
            Motif : {verification.failureReason}
          </div>
        )}

        <div className="space-y-4 pt-2 border-t border-[#E8E8E8]">
          <h2 className="text-sm font-bold text-[#171717]">Instructions utilisateur</h2>
          <ul className="text-xs text-[#777777] space-y-1.5 list-disc pl-4">
            <li>Placez votre visage face à la lumière sans lunettes teintées.</li>
            <li>Sélectionnez la pièce d’identité officielle correspondante.</li>
            <li>Démarrez la session Halisi pour obtenir une référence de suivi.</li>
          </ul>

          <FormField label="Type de document officiel">
            <select
              value={documentType}
              onChange={(e) =>
                setDocumentType(e.target.value as 'NATIONAL_ID' | 'PASSPORT' | 'ELECTOR_CARD')
              }
              className={inputBaseClass}
            >
              <option value="NATIONAL_ID">Carte d’identité nationale</option>
              <option value="ELECTOR_CARD">Carte d’électeur</option>
              <option value="PASSPORT">Passeport</option>
            </select>
          </FormField>

          <FormField label="Capture ou photo selfie (facultatif en attente API Halisi)">
            <label className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E8E8E8] bg-[#F8F9FA] flex items-center justify-center gap-2 text-sm font-medium text-[#171717] hover:bg-[#FAF4F5] cursor-pointer transition-colors">
              <Camera className="w-4 h-4 text-[#8B1E3F]" />
              <span>{selfiePreview ? 'Remplacer la photo selfie' : 'Joindre une photo selfie'}</span>
              <input
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleSelfieUpload}
                className="sr-only"
              />
            </label>
          </FormField>

          <Button
            fullWidth
            loading={startMutation.isPending}
            onClick={() => startMutation.mutate()}
          >
            {currentStatus === IdentityVerificationStatus.PENDING
              ? 'Relancer une demande Halisi'
              : 'Démarrer la vérification Halisi'}
          </Button>
        </div>

        {/* Explicit Hackathon Sandbox Callback Tester when external API isn't connected */}
        {!providerConfigured && verification && currentStatus === IdentityVerificationStatus.PENDING && (
          <div className="pt-4 border-t border-[#E8E8E8] space-y-2.5">
            <p className="text-xs font-semibold text-[#777777]">
              Outil Test Sandbox (non officiel — simule le webhook signé Halisi)
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                loading={sandboxCallbackMutation.isPending}
                onClick={() =>
                  sandboxCallbackMutation.mutate(IdentityVerificationStatus.VERIFIED)
                }
              >
                Simuler confirmation Halisi
              </Button>
              <Button
                variant="ghost"
                loading={sandboxCallbackMutation.isPending}
                onClick={() =>
                  sandboxCallbackMutation.mutate(IdentityVerificationStatus.FAILED)
                }
              >
                Simuler refus
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
