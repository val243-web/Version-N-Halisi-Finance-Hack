import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Wallet,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PaymentTransactionStatus,
  RepaymentInstallmentStatus,
  type CreditContract,
  type PaymentTransactionRecord,
  type RepaymentInstallment,
} from '../../../shared/contracts/index.ts';
import { apiRequest } from '../../services/api.ts';
import {
  formatDateFr,
  formatMoney,
  formatShortDateFr,
  getInstallmentStatusLabel,
} from '../../utils/format.ts';
import { Button, Card, RepaymentRing } from '../../components/ui/Primitives.tsx';

interface RepaymentsResponse {
  credit: CreditContract;
  installments: RepaymentInstallment[];
  transactions: PaymentTransactionRecord[];
}

export const CreditsScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const queryClient = useQueryClient();
  const [selectedCreditId, setSelectedCreditId] = useState<string | null>(null);
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);

  const creditsQuery = useQuery({
    queryKey: ['credits'],
    queryFn: () => apiRequest<{ credits: CreditContract[] }>('/credits'),
  });

  const credits = creditsQuery.data?.credits ?? [];
  const activeCredit =
    credits.find((c) => c.id === selectedCreditId) ?? credits[0] ?? null;

  const repaymentsQuery = useQuery({
    queryKey: ['credit-repayments', activeCredit?.id],
    enabled: Boolean(activeCredit?.id),
    queryFn: () =>
      apiRequest<RepaymentsResponse>(`/credits/${activeCredit!.id}/repayments`),
  });

  const payMutation = useMutation({
    mutationFn: (installmentId: string) => {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `pay-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      return apiRequest<{
        transaction: PaymentTransactionRecord;
        notice: string;
      }>(`/credits/${activeCredit!.id}/repayments/${installmentId}/pay`, {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({}),
      });
    },
    onSuccess: (data) => {
      setPaymentNotice(data.notice);
      queryClient.invalidateQueries({
        queryKey: ['credit-repayments', activeCredit?.id],
      });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const sandboxPayConfirmMutation = useMutation({
    mutationFn: ({
      transactionId,
      status,
    }: {
      transactionId: string;
      status: PaymentTransactionStatus.CONFIRMED | PaymentTransactionStatus.FAILED;
    }) =>
      apiRequest('/integrations/sandbox/payment-callback', {
        method: 'POST',
        body: JSON.stringify({ transactionId, status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['credits'] });
      queryClient.invalidateQueries({
        queryKey: ['credit-repayments', activeCredit?.id],
      });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const installments = repaymentsQuery.data?.installments ?? [];
  const transactions = repaymentsQuery.data?.transactions ?? [];
  const paidCount = installments.filter(
    (i) => i.status === RepaymentInstallmentStatus.PAID
  ).length;
  const nextInstallment =
    installments.find(
      (i) =>
        i.status === RepaymentInstallmentStatus.DUE ||
        i.status === RepaymentInstallmentStatus.OVERDUE
    ) ??
    installments.find((i) => i.status === RepaymentInstallmentStatus.UPCOMING) ??
    null;

  const pendingTx = transactions.find(
    (t) => t.status === PaymentTransactionStatus.PENDING_CONFIRMATION
  );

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
          <h1 className="text-xl font-bold text-[#171717]">Suivi de mon crédit</h1>
          <p className="text-xs text-[#777777]">
            Conditions contractuelles, échéances et historique des paiements
          </p>
        </div>
      </div>

      {creditsQuery.isLoading ? (
        <Card className="py-12 text-center text-sm text-[#777777]">
          Chargement de vos crédits...
        </Card>
      ) : !activeCredit ? (
        <Card className="py-12 text-center space-y-3">
          <Wallet className="w-10 h-10 text-[#8B1E3F] mx-auto" />
          <h2 className="text-base font-bold text-[#171717]">
            Aucun crédit accordé pour le moment
          </h2>
          <p className="text-xs text-[#777777] max-w-sm mx-auto">
            Lorsqu’un organisme partenaire habilité approuvera votre demande de
            financement, votre contrat et votre échéancier apparaîtront ici.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {credits.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {credits.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCreditId(c.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                    c.id === activeCredit.id
                      ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                      : 'bg-white text-[#171717] border-[#E8E8E8]'
                  }`}
                >
                  {c.partnerName} · {formatMoney(c.principalAmount, c.currency)}
                </button>
              ))}
            </div>
          )}

          {/* Progress Ring & Next Payment matching mockup Screen 9 */}
          <Card className="text-center space-y-4 py-6">
            <RepaymentRing paid={paidCount} total={installments.length || activeCredit.durationMonths} />

            {nextInstallment ? (
              <div className="space-y-1">
                <p className="text-xs text-[#777777]">Prochain paiement</p>
                <p className="text-base font-bold text-[#171717]">
                  le {formatDateFr(nextInstallment.dueDate)}
                </p>
                <p className="text-sm font-semibold text-[#8B1E3F] tabular-nums">
                  ({formatMoney(nextInstallment.amountDue, nextInstallment.currency)})
                </p>
              </div>
            ) : (
              <p className="text-sm font-bold text-[#10B981]">
                Toutes les échéances ont été réglées.
              </p>
            )}

            {nextInstallment && (
              <div className="max-w-xs mx-auto pt-1">
                <Button
                  fullWidth
                  loading={payMutation.isPending}
                  onClick={() => payMutation.mutate(nextInstallment.id)}
                >
                  Payer maintenant
                </Button>
              </div>
            )}

            {paymentNotice && (
              <div className="p-3 rounded-xl bg-[#FAF4F5] text-xs text-[#171717] max-w-md mx-auto">
                {paymentNotice}
              </div>
            )}
          </Card>

          {/* Pending Payment Confirmation Sandbox Helper */}
          {pendingTx && (
            <Card className="bg-[#FFFBEB] border-[#F59E0B]/40 space-y-3">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold text-[#171717]">
                    Paiement en attente de confirmation partenaire ({pendingTx.partnerReference})
                  </p>
                  <p className="text-[#777777] mt-0.5">
                    Un paiement n’est jamais marqué comme payé sans confirmation
                    du partenaire de paiement. Utilisez les contrôles sandbox
                    ci-dessous pour tester le webhook signé.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  loading={sandboxPayConfirmMutation.isPending}
                  onClick={() =>
                    sandboxPayConfirmMutation.mutate({
                      transactionId: pendingTx.id,
                      status: PaymentTransactionStatus.CONFIRMED,
                    })
                  }
                >
                  Simuler confirmation partenaire
                </Button>
                <Button
                  variant="secondary"
                  loading={sandboxPayConfirmMutation.isPending}
                  onClick={() =>
                    sandboxPayConfirmMutation.mutate({
                      transactionId: pendingTx.id,
                      status: PaymentTransactionStatus.FAILED,
                    })
                  }
                >
                  Simuler échec
                </Button>
              </div>
            </Card>
          )}

          {/* Contract Terms */}
          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-[#171717]">
              Conditions contractuelles ({activeCredit.partnerName})
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F8F9FA]">
                <p className="text-[#777777]">Montant accordé</p>
                <p className="font-bold tabular-nums mt-0.5">
                  {formatMoney(activeCredit.principalAmount, activeCredit.currency)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F9FA]">
                <p className="text-[#777777]">Taux partenaire</p>
                <p className="font-bold tabular-nums mt-0.5">
                  {activeCredit.interestRatePercent ?? 0} %
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F9FA]">
                <p className="text-[#777777]">Total à rembourser</p>
                <p className="font-bold tabular-nums mt-0.5">
                  {formatMoney(activeCredit.totalRepayableAmount, activeCredit.currency)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF4F5]">
                <p className="text-[#777777]">Restant dû</p>
                <p className="font-bold text-[#8B1E3F] tabular-nums mt-0.5">
                  {formatMoney(activeCredit.remainingBalance, activeCredit.currency)}
                </p>
              </div>
            </div>
          </Card>

          {/* Installments Schedule & Payment History */}
          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-[#171717]">
              Échéancier et historique des paiements
            </h2>
            <div className="divide-y divide-[#E8E8E8]">
              {installments.map((inst) => (
                <div
                  key={inst.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#171717]">
                      Échéance #{inst.installmentNumber} · {formatShortDateFr(inst.dueDate)}
                    </p>
                    <p className="text-[#777777]">
                      {getInstallmentStatusLabel(inst.status)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums text-[#171717]">
                      {formatMoney(inst.amountDue, inst.currency)}
                    </span>
                    {inst.status === RepaymentInstallmentStatus.PAID ? (
                      <span className="inline-flex items-center gap-1 text-[#10B981] font-semibold">
                        Payé <CheckCircle2 className="w-4 h-4" />
                      </span>
                    ) : (
                      <span className="text-[#777777]">
                        {inst.status === RepaymentInstallmentStatus.DUE
                          ? 'À payer'
                          : 'Planifié'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
