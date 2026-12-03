import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2 } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner, RepaymentRing } from '../../src/components/ui/Primitives';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import { getErrorMessage } from '../../src/utils/errors';
import { formatDateFr, formatMoney } from '../../src/utils/format';

export default function CreditsTrackingScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [payingId, setPayingId] = useState<string | null>(null);
  const [selectedCreditId, setSelectedCreditId] = useState<string | null>(null);

  const { data: credits = [], isLoading, isError, error, isRefetching, refetch } = useQuery({
    queryKey: ['credits'],
    queryFn: mobileApi.listCredits,
  });

  const payMutation = useMutation({
    mutationFn: ({ creditId, installmentId }: { creditId: string; installmentId: string }) => {
      const idempotencyKey = `pay-${creditId}-${installmentId}-${Date.now()}`;
      return mobileApi.payInstallment(creditId, installmentId, idempotencyKey);
    },
    onSuccess: (res) => {
      setPayingId(null);
      void queryClient.invalidateQueries({ queryKey: ['credits'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      Alert.alert(
        'Paiement enregistré',
        `Référence partenaire : ${res.partnerReference || res.transactionId}`
      );
    },
    onError: (err) => {
      setPayingId(null);
      Alert.alert(
        'Paiement refusé',
        err instanceof ApiClientError ? err.message : 'Erreur lors du paiement.'
      );
    },
  });

  const activeCredit =
    credits.find((c) => c.id === selectedCreditId) ?? credits[0];
  const paidInstallments = activeCredit
    ? activeCredit.installments.filter((i) => i.status === 'PAID').length
    : 0;
  const nextDue = activeCredit?.installments.find((i) => i.status !== 'PAID') ?? null;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Suivi de mon crédit</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={Colors.primary} />
        }
      >
        {isError ? (
          <ErrorBanner
            message={getErrorMessage(error, 'Impossible de charger vos crédits.')}
            onRetry={() => void refetch()}
          />
        ) : null}

        {credits.length > 1 ? (
          <View style={styles.creditTabsRow}>
            {credits.map((c, idx) => {
              const selected = activeCredit?.id === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setSelectedCreditId(c.id)}
                  style={[styles.creditTabChip, selected && styles.creditTabChipActive]}
                >
                  <Text style={[styles.creditTabText, selected && styles.creditTabTextActive]}>
                    Crédit #{idx + 1} · {formatMoney(c.principalAmount, c.currency)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {isLoading ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 32 }} />
        ) : !activeCredit ? (
          <Card style={{ alignItems: 'center', gap: 12, marginTop: 20 }}>
            <Text style={styles.emptyTitle}>Aucun crédit actif pour le moment</Text>
            <Text style={styles.emptyDesc}>
              Une fois votre projet évalué avec HALISI et validé par un partenaire financier
              habilité, votre échéancier apparaîtra ici.
            </Text>
            <Button
              title="Faire une demande de crédit"
              onPress={() => router.push('/credit-requests/new')}
              style={{ width: '100%' }}
            />
          </Card>
        ) : (
          <>
            <Card style={{ alignItems: 'center', gap: 12 }}>
              <Text style={styles.partnerName}>{activeCredit.partnerName}</Text>
              <RepaymentRing
                paid={paidInstallments}
                total={activeCredit.durationMonths}
              />
              {nextDue ? (
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <Text style={styles.nextLabel}>
                    Prochain paiement le {formatDateFr(nextDue.dueDate)}
                  </Text>
                  <Text style={styles.nextAmount}>
                    {formatMoney(nextDue.amountDue - nextDue.amountPaid, nextDue.currency)}
                  </Text>
                </View>
              ) : (
                <Text style={styles.completedText}>Crédit entièrement remboursé !</Text>
              )}

              {nextDue ? (
                <Button
                  title="Payer maintenant"
                  loading={payingId === nextDue.id && payMutation.isPending}
                  onPress={() => {
                    setPayingId(nextDue.id);
                    payMutation.mutate({
                      creditId: activeCredit.id,
                      installmentId: nextDue.id,
                    });
                  }}
                  style={{ width: '100%' }}
                />
              ) : null}
            </Card>

            <Card style={{ gap: 8 }}>
              <Text style={styles.sectionTitle}>Conditions du contrat</Text>
              <View style={styles.rowBetween}>
                <Text style={styles.muted}>Montant principal</Text>
                <Text style={styles.bold}>
                  {formatMoney(activeCredit.principalAmount, activeCredit.currency)}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.muted}>Total à rembourser</Text>
                <Text style={styles.bold}>
                  {formatMoney(activeCredit.totalRepayableAmount, activeCredit.currency)}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.muted}>Solde restant dû</Text>
                <Text style={[styles.bold, { color: Colors.primary }]}>
                  {formatMoney(activeCredit.remainingBalance, activeCredit.currency)}
                </Text>
              </View>
            </Card>

            <Text style={styles.sectionTitle}>Historique & échéancier</Text>
            {activeCredit.installments.map((inst) => (
              <Card key={inst.id} style={styles.instCard}>
                <View>
                  <Text style={styles.instTitle}>Échéance #{inst.installmentNumber}</Text>
                  <Text style={styles.instDate}>{formatDateFr(inst.dueDate)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={styles.instAmount}>
                    {formatMoney(inst.amountDue, inst.currency)}
                  </Text>
                  {inst.status === 'PAID' ? (
                    <View style={styles.paidRow}>
                      <Text style={styles.paidText}>Payé</Text>
                      <CheckCircle2 size={14} color={Colors.success} />
                    </View>
                  ) : (
                    <Text style={styles.dueText}>{inst.status}</Text>
                  )}
                </View>
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  scroll: { padding: Spacing.lg, gap: 14, paddingBottom: 32 },
  emptyTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text, textAlign: 'center' },
  emptyDesc: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center', lineHeight: 19 },
  partnerName: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  nextLabel: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
  nextAmount: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.primary },
  completedText: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.success },
  sectionTitle: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  muted: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
  bold: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  instCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  instTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  instDate: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
  instAmount: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  paidRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  paidText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.success },
  dueText: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.warning },
  creditTabsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  creditTabChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  creditTabChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  creditTabText: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textMuted },
  creditTabTextActive: { fontFamily: Fonts.bold, color: Colors.primary },
});
