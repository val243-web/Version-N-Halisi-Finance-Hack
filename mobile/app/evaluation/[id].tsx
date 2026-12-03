import React from 'react';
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
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Info, ShieldCheck } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card } from '../../src/components/ui/Primitives';
import {
  getHalisiRiskDisplay,
  HALISI_MANDATORY_DISCLAIMER,
} from '../../src/constants/halisiQuestionnaire';
import { mobileApi } from '../../src/services/api';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import { formatDateFr, formatMoney } from '../../src/utils/format';

export default function EvaluationResultScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { data: request, isLoading } = useQuery({
    queryKey: ['credit-request', id],
    queryFn: () => mobileApi.getCreditRequest(String(id)),
    enabled: Boolean(id),
  });

  const assessment = request?.latestAssessment;
  const riskDisplay = getHalisiRiskDisplay(
    assessment?.final_risk_level ?? assessment?.riskLevel
  );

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
        {isLoading || !request ? (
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
                    {riskDisplay.labelFr}
                  </Text>
                </View>
              ) : null}
            </Card>

            {/* Mandatory Non-Decision Indicative Notice */}
            <View style={styles.disclaimerBox}>
              <Info size={18} color={Colors.primary} style={{ marginTop: 2 }} />
              <Text style={styles.disclaimerText}>
                {assessment?.indicativeNotice || HALISI_MANDATORY_DISCLAIMER}
              </Text>
            </View>

            {assessment ? (
              <Card style={{ gap: 12 }}>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Niveau de risque initial (HALISI)</Text>
                  <Text style={styles.metricValue}>
                    {getHalisiRiskDisplay(assessment.riskLevel).labelFr}
                  </Text>
                </View>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Niveau de risque final</Text>
                  <Text style={styles.metricValue}>{riskDisplay.labelFr}</Text>
                </View>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Taux d’intérêt indicatif</Text>
                  <Text style={[styles.metricValue, { color: Colors.primary }]}>
                    {assessment.final_interest_rate !== null
                      ? `${assessment.final_interest_rate} % (indicatif)`
                      : 'Non communiqué'}
                  </Text>
                </View>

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

                {assessment.application ? (
                  <View style={styles.subBlock}>
                    <Text style={styles.subTitle}>Résumé dossier transmis</Text>
                    <Text style={styles.subBody}>
                      Produit :{' '}
                      {String(assessment.application.product ?? assessment.productName ?? 'Small Business Growth')}
                      {' · '}Devise : USD
                    </Text>
                  </View>
                ) : null}
              </Card>
            ) : null}

            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={20} color={Colors.success} />
              <Text style={styles.partnerNote}>
                Votre dossier complet peut désormais être examiné par un établissement financier
                partenaire habilité.
              </Text>
            </Card>

            <Button
              title="Retour au tableau de bord"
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
  partnerNote: { flex: 1, fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
});
