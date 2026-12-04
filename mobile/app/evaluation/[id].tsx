import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, ShieldCheck } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner } from '../../src/components/ui/Primitives';
import {
  getHalisiRiskDisplay,
  HALISI_MANDATORY_DISCLAIMER,
} from '../../src/constants/halisiQuestionnaire';
import { mobileApi } from '../../src/services/api';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import { getErrorMessage } from '../../src/utils/errors';
import { formatDateFr, formatMoney } from '../../src/utils/format';

export default function EvaluationResultScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [durationMonths, setDurationMonths] = useState<6 | 12>(6);
  const [activateError, setActivateError] = useState<string | null>(null);

  const { data: request, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['credit-request', id],
    queryFn: () => mobileApi.getCreditRequest(String(id)),
    enabled: Boolean(id),
  });

  const activateMutation = useMutation({
    mutationFn: () =>
      mobileApi.activatePartnerCredit(String(id), {
        durationMonths,
        partnerName: 'Partenaire Microfinance Bukavu',
      }),
    onSuccess: () => {
      setActivateError(null);
      void queryClient.invalidateQueries({ queryKey: ['credit-request', id] });
      void queryClient.invalidateQueries({ queryKey: ['credits'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      router.replace('/credits');
    },
    onError: (err) => {
      setActivateError(getErrorMessage(err, "Impossible d'activer le crédit partenaire."));
    },
  });

  const assessment = request?.latestAssessment;
  const riskLevel = assessment?.final_risk_level ?? assessment?.riskLevel;
  const riskDisplay = getHalisiRiskDisplay(riskLevel);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Évaluation HALISI</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {isError ? (
          <ErrorBanner
            message={getErrorMessage(error, 'Impossible de charger cette évaluation.')}
            onRetry={() => void refetch()}
          />
        ) : isLoading || !request ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 32 }} />
        ) : (
          <>
            <Card style={{ alignItems: 'center', gap: 10 }}>
              <Image
                source={require('../../assets/images/evaluation_assistant_bot_1796282046934.jpg')}
                style={styles.botImage}
              />
              <Text style={styles.projectTitle}>{request.projectName || 'Demande de financement'}</Text>
              <Text style={styles.amount}>{formatMoney(request.loanAmountUsd, 'USD')}</Text>
              <Text style={styles.date}>Soumise le {formatDateFr(request.submittedAt)}</Text>

              {assessment ? (
                <View style={[styles.riskBadge, { backgroundColor: riskDisplay.bgColor }]}>
                  <Text style={[styles.riskText, { color: riskDisplay.color }]}>
                    Niveau de risque : {riskDisplay.labelFr}
                  </Text>
                </View>
              ) : null}
            </Card>

            {/* Disclaimer officiel permanent et obligatoire */}
            <View style={styles.disclaimerBox}>
              <Info size={18} color={Colors.primary} style={{ marginTop: 2 }} />
              <Text style={styles.disclaimerText}>{HALISI_MANDATORY_DISCLAIMER}</Text>
            </View>

            {assessment ? (
              <Card style={{ gap: 12 }}>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Niveau de risque final</Text>
                  <Text style={[styles.metricValue, { color: riskDisplay.color }]}>
                    {riskDisplay.labelFr}
                  </Text>
                </View>

                {assessment.final_interest_rate !== null ? (
                  <View style={styles.metricRow}>
                    <Text style={styles.metricLabel}>Taux indicatif</Text>
                    <Text style={[styles.metricValue, { color: Colors.primary }]}>
                      Taux indicatif : {assessment.final_interest_rate} %
                    </Text>
                  </View>
                ) : null}

                {assessment.decision_reason ? (
                  <View style={styles.subBlock}>
                    <Text style={styles.subTitle}>Motif de l’évaluation</Text>
                    <Text style={styles.subBody}>{assessment.decision_reason}</Text>
                  </View>
                ) : null}

                {assessment.advisory ? (
                  <View style={styles.subBlock}>
                    <Text style={styles.subTitle}>Recommandations (Advisory)</Text>
                    <Text style={styles.subBody}>
                      {typeof assessment.advisory === 'string'
                        ? assessment.advisory
                        : JSON.stringify(assessment.advisory, null, 2)}
                    </Text>
                  </View>
                ) : null}
              </Card>
            ) : null}

            {request.creditId ? (
              <Card style={styles.activatedCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <CheckCircle2 size={22} color={Colors.success} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.partnerTitle}>Crédit partenaire activé</Text>
                    <Text style={styles.partnerNote}>
                      Le contrat de financement et votre échéancier de remboursement sont prêts.
                    </Text>
                  </View>
                </View>
                <Button
                  title="Suivre mon crédit & échéancier"
                  onPress={() => router.push('/credits')}
                />
              </Card>
            ) : request.status === 'ASSESSED' && assessment ? (
              riskLevel === 'high' ? (
                <Card style={styles.highRiskCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    <AlertTriangle size={20} color={Colors.danger} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.partnerTitle}>Garanties complémentaires requises</Text>
                      <Text style={styles.partnerNote}>
                        Avec un niveau de risque élevé, l’activation directe en ligne n’est pas
                        disponible. Renforcez votre dossier (pièces justificatives ou apport
                        initial) avant de soumettre une nouvelle demande auprès du partenaire.
                      </Text>
                    </View>
                  </View>
                </Card>
              ) : (
                <Card style={{ gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <ShieldCheck size={20} color={Colors.success} />
                    <Text style={styles.partnerTitle}>Décision partenaire (démonstration)</Text>
                  </View>
                  <Text style={styles.partnerNote}>
                    HALISI fournit uniquement une évaluation indicative. En environnement de
                    démonstration, vous pouvez simuler la validation finale du partenaire financier
                    habilité afin de générer votre contrat et son échéancier de remboursement.
                  </Text>

                  <View style={{ gap: 6 }}>
                    <Text style={styles.subTitle}>Durée de remboursement souhaitée</Text>
                    <View style={styles.durationRow}>
                      {([6, 12] as const).map((months) => {
                        const selected = durationMonths === months;
                        return (
                          <Pressable
                            key={months}
                            onPress={() => setDurationMonths(months)}
                            style={[styles.durationChip, selected && styles.durationChipActive]}
                          >
                            <Text
                              style={[styles.durationText, selected && styles.durationTextActive]}
                            >
                              {months} mois
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {activateError ? <ErrorBanner message={activateError} /> : null}

                  <Button
                    title="Activer le crédit partenaire"
                    loading={activateMutation.isPending}
                    onPress={() => activateMutation.mutate()}
                  />
                </Card>
              )
            ) : (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ShieldCheck size={20} color={Colors.success} />
                <Text style={styles.partnerNote}>
                  Données financières fictives saisies dans le cadre de la démonstration hackathon.
                  Seul un établissement partenaire habilité émet une décision finale.
                </Text>
              </Card>
            )}

            <Button
              title="Retour au tableau de bord"
              variant="secondary"
              onPress={() => router.replace('/(tabs)')}
            />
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
  botImage: { width: 84, height: 84, borderRadius: 42 },
  projectTitle: { fontFamily: Fonts.bold, fontSize: 17, color: Colors.text, textAlign: 'center' },
  amount: { fontFamily: Fonts.bold, fontSize: 28, color: Colors.primary },
  date: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
  riskBadge: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: Radii.pill },
  riskText: { fontFamily: Fonts.bold, fontSize: 14 },
  disclaimerBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: Colors.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(139,30,63,0.3)',
    borderRadius: Radii.md,
    padding: 14,
  },
  disclaimerText: { flex: 1, fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.primary, lineHeight: 18 },
  metricRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  metricLabel: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, flex: 1 },
  metricValue: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  subBlock: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10, gap: 4 },
  subTitle: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  subBody: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
  partnerTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  partnerNote: { flex: 1, fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
  activatedCard: {
    gap: 12,
    backgroundColor: Colors.successSoft,
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  highRiskCard: {
    backgroundColor: Colors.dangerSoft,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  durationRow: { flexDirection: 'row', gap: 10 },
  durationChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
  },
  durationChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  durationText: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  durationTextActive: { color: Colors.primary },
});
