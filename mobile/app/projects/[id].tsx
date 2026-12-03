import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowLeft, ClipboardList, Send } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner, FormField } from '../../src/components/ui/Primitives';
import { mobileApi } from '../../src/services/api';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import { getErrorMessage } from '../../src/utils/errors';
import { formatMoney, getProjectStatusLabel, getSectorLabel } from '../../src/utils/format';

export default function ProjectDetailScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [question, setQuestion] = useState('');
  const [advice, setAdvice] = useState<{ answer: string; disclaimer: string } | null>(null);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const { data: project, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['project', id],
    queryFn: () => mobileApi.getProject(String(id)),
    enabled: Boolean(id),
  });

  const assistantMutation = useMutation({
    mutationFn: () => mobileApi.askProjectAssistant(String(id), question.trim()),
    onSuccess: (res) => {
      setAssistantError(null);
      setAdvice({ answer: res.answer, disclaimer: res.disclaimer });
      setQuestion('');
    },
    onError: (err) => {
      setAssistantError(getErrorMessage(err, 'Impossible de contacter l’assistant budgétaire.'));
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => mobileApi.archiveProject(String(id)),
    onSuccess: () => {
      setArchiveError(null);
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace('/(tabs)/projects');
    },
    onError: (err) => {
      setArchiveError(getErrorMessage(err, 'Impossible d’archiver ce projet.'));
    },
  });

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Détail du projet
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {isError ? (
          <ErrorBanner
            message={getErrorMessage(error, 'Impossible de charger ce projet.')}
            onRetry={() => void refetch()}
          />
        ) : isLoading || !project ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 32 }} />
        ) : (
          <>
            <Card style={{ gap: 8 }}>
              <Text style={styles.title}>{project.name}</Text>
              <Text style={styles.meta}>
                {getSectorLabel(project.sector)} · {project.location} ·{' '}
                {getProjectStatusLabel(project.status)}
              </Text>
              <Text style={styles.desc}>{project.description}</Text>
            </Card>

            {project.financials ? (
              <Card style={{ gap: 8 }}>
                <Text style={styles.sectionTitle}>Structure financière</Text>
                <View style={styles.finRow}>
                  <Text style={styles.finLabel}>Coût total</Text>
                  <Text style={styles.finValue}>
                    {formatMoney(project.financials.totalProjectCost, project.financials.currency)}
                  </Text>
                </View>
                <View style={styles.finRow}>
                  <Text style={styles.finLabel}>Capital disponible</Text>
                  <Text style={styles.finValue}>
                    {formatMoney(project.financials.availableCapital, project.financials.currency)}
                  </Text>
                </View>
                <View style={styles.finRow}>
                  <Text style={styles.finLabel}>Financement recherché</Text>
                  <Text style={[styles.finValue, { color: Colors.primary }]}>
                    {formatMoney(project.financials.requestedFinancing, project.financials.currency)}
                  </Text>
                </View>
                <View style={styles.finRow}>
                  <Text style={styles.finLabel}>Revenus mensuels estimés</Text>
                  <Text style={styles.finValue}>
                    {formatMoney(
                      project.financials.projectedMonthlyRevenue,
                      project.financials.currency
                    )}
                  </Text>
                </View>
                <View style={styles.finRow}>
                  <Text style={styles.finLabel}>Charges mensuelles estimées</Text>
                  <Text style={styles.finValue}>
                    {formatMoney(
                      project.financials.projectedMonthlyExpenses,
                      project.financials.currency
                    )}
                  </Text>
                </View>
              </Card>
            ) : null}

            <Button
              title="Demander un financement (HALISI)"
              onPress={() =>
                router.push({
                  pathname: '/credit-requests/new',
                  params: { projectId: project.id },
                })
              }
              iconLeft={<ClipboardList size={18} color={Colors.white} />}
            />

            <Card style={{ gap: 10 }}>
              <View style={styles.botHeader}>
                <Image
                  source={require('../../assets/images/evaluation_assistant_bot_1796282046934.jpg')}
                  style={styles.botAvatar}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Assistant pédagogique</Text>
                  <Text style={styles.botSub}>
                    Aide à préparer votre budget (sans décision de crédit)
                  </Text>
                </View>
              </View>

              <FormField
                label="Posez une question sur votre projet"
                placeholder="Ex : Comment réduire mes charges de démarrage ?"
                value={question}
                onChangeText={setQuestion}
              />

              <Button
                title="Obtenir un conseil"
                variant="secondary"
                loading={assistantMutation.isPending}
                disabled={question.trim().length < 2}
                onPress={() => assistantMutation.mutate()}
                iconRight={<Send size={16} color={Colors.primary} />}
              />

              {assistantError ? <ErrorBanner message={assistantError} /> : null}

              {advice ? (
                <View style={styles.adviceBox}>
                  <Text style={styles.adviceText}>{advice.answer}</Text>
                  <Text style={styles.adviceDisclaimer}>{advice.disclaimer}</Text>
                </View>
              ) : null}
            </Card>

            {archiveError ? <ErrorBanner message={archiveError} /> : null}

            <Button
              title="Archiver ce projet"
              variant="ghost"
              loading={archiveMutation.isPending}
              onPress={() =>
                Alert.alert('Archiver le projet ?', 'Il ne figurera plus dans vos projets actifs.', [
                  { text: 'Annuler', style: 'cancel' },
                  { text: 'Archiver', style: 'destructive', onPress: () => archiveMutation.mutate() },
                ])
              }
              iconLeft={<Archive size={16} color={Colors.primary} />}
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
  title: { fontFamily: Fonts.bold, fontSize: 19, color: Colors.text },
  meta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.primary },
  desc: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 20 },
  sectionTitle: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.text },
  finRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  finLabel: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
  finValue: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  botHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  botAvatar: { width: 44, height: 44, borderRadius: 22 },
  botSub: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.textMuted },
  adviceBox: {
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.md,
    padding: 12,
    gap: 6,
  },
  adviceText: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.text, lineHeight: 19 },
  adviceDisclaimer: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.textMuted },
});
