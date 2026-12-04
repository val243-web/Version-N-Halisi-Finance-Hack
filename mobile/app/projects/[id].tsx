import React, { useEffect, useState } from 'react';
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
import {
  Archive,
  ArrowLeft,
  ClipboardList,
  FilePlus2,
  FileText,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner, FormField } from '../../src/components/ui/Primitives';
import { mobileApi } from '../../src/services/api';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import type { CurrencyCode, ProjectDocumentCategory } from '../../src/types/contracts';
import { getErrorMessage } from '../../src/utils/errors';
import {
  formatDateFr,
  formatMoney,
  getDocumentCategoryLabel,
  getProjectStatusLabel,
  getSectorLabel,
} from '../../src/utils/format';

const DOC_CATEGORIES: ProjectDocumentCategory[] = ['DEVIS', 'BUDGET', 'IDENTITE', 'AUTRE'];

export default function ProjectDetailScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [question, setQuestion] = useState('');
  const [advice, setAdvice] = useState<{ answer: string; disclaimer: string } | null>(null);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editTargetAudience, setEditTargetAudience] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>('USD');
  const [editTotalCost, setEditTotalCost] = useState('');
  const [editAvailableCapital, setEditAvailableCapital] = useState('');
  const [editRevenue, setEditRevenue] = useState('');
  const [editExpenses, setEditExpenses] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [showDocForm, setShowDocForm] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<ProjectDocumentCategory>('DEVIS');
  const [docRef, setDocRef] = useState('');
  const [docError, setDocError] = useState<string | null>(null);

  const { data: project, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['project', id],
    queryFn: () => mobileApi.getProject(String(id)),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (project && !editing) {
      setEditName(project.name);
      setEditLocation(project.location);
      setEditTargetAudience(project.targetAudience);
      setEditDescription(project.description);
      setEditCurrency(project.financials?.currency ?? 'USD');
      setEditTotalCost(String(project.financials?.totalProjectCost ?? 0));
      setEditAvailableCapital(String(project.financials?.availableCapital ?? 0));
      setEditRevenue(String(project.financials?.projectedMonthlyRevenue ?? 0));
      setEditExpenses(String(project.financials?.projectedMonthlyExpenses ?? 0));
    }
  }, [project, editing]);

  const updateMutation = useMutation({
    mutationFn: () => {
      const total = Number(editTotalCost.replace(',', '.'));
      const capital = Number(editAvailableCapital.replace(',', '.'));
      const rev = Number(editRevenue.replace(',', '.'));
      const exp = Number(editExpenses.replace(',', '.'));
      return mobileApi.updateProject(String(id), {
        name: editName.trim(),
        location: editLocation.trim(),
        targetAudience: editTargetAudience.trim(),
        description: editDescription.trim(),
        currency: editCurrency,
        totalProjectCost: Number.isFinite(total) ? total : undefined,
        availableCapital:
          project?.pathway === 'WITHOUT_CAPITAL'
            ? 0
            : Number.isFinite(capital)
              ? capital
              : undefined,
        projectedMonthlyRevenue: Number.isFinite(rev) ? rev : undefined,
        projectedMonthlyExpenses: Number.isFinite(exp) ? exp : undefined,
      });
    },
    onSuccess: () => {
      setEditError(null);
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['project', id] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setEditError(getErrorMessage(err, 'Impossible de modifier ce projet.'));
    },
  });

  const addDocMutation = useMutation({
    mutationFn: () =>
      mobileApi.addProjectDocument(String(id), {
        title: docTitle.trim(),
        category: docCategory,
        fileUriOrNote: docRef.trim(),
      }),
    onSuccess: () => {
      setDocError(null);
      setDocTitle('');
      setDocRef('');
      setShowDocForm(false);
      void queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => {
      setDocError(getErrorMessage(err, "Impossible d'ajouter ce justificatif."));
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) => mobileApi.deleteProjectDocument(String(id), docId),
    onSuccess: () => {
      setDocError(null);
      void queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => {
      setDocError(getErrorMessage(err, 'Impossible de supprimer ce justificatif.'));
    },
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

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {isError ? (
          <ErrorBanner
            message={getErrorMessage(error, 'Impossible de charger ce projet.')}
            onRetry={() => void refetch()}
          />
        ) : isLoading || !project ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 32 }} />
        ) : (
          <>
            {editing ? (
              <Card style={{ gap: 12 }}>
                <Text style={styles.sectionTitle}>Modifier le projet</Text>
                <FormField label="Nom du projet" value={editName} onChangeText={setEditName} />
                <FormField label="Localisation" value={editLocation} onChangeText={setEditLocation} />
                <FormField
                  label="Clientèle cible"
                  value={editTargetAudience}
                  onChangeText={setEditTargetAudience}
                />
                <FormField
                  label="Description (15 caractères min.)"
                  value={editDescription}
                  onChangeText={setEditDescription}
                  multiline
                />

                <View style={{ gap: 6 }}>
                  <Text style={styles.fieldLabel}>Devise du budget</Text>
                  <View style={styles.chipRow}>
                    {(['USD', 'CDF'] as CurrencyCode[]).map((curr) => (
                      <Pressable
                        key={curr}
                        onPress={() => setEditCurrency(curr)}
                        style={[styles.chipBtn, editCurrency === curr && styles.chipBtnActive]}
                      >
                        <Text
                          style={[styles.chipText, editCurrency === curr && styles.chipTextActive]}
                        >
                          {curr}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <FormField
                  label={`Coût total (${editCurrency})`}
                  keyboardType="numeric"
                  value={editTotalCost}
                  onChangeText={setEditTotalCost}
                />
                {project.pathway !== 'WITHOUT_CAPITAL' ? (
                  <FormField
                    label={`Capital disponible (${editCurrency})`}
                    keyboardType="numeric"
                    value={editAvailableCapital}
                    onChangeText={setEditAvailableCapital}
                  />
                ) : null}
                <FormField
                  label={`Revenus mensuels estimés (${editCurrency})`}
                  keyboardType="numeric"
                  value={editRevenue}
                  onChangeText={setEditRevenue}
                />
                <FormField
                  label={`Charges mensuelles estimées (${editCurrency})`}
                  keyboardType="numeric"
                  value={editExpenses}
                  onChangeText={setEditExpenses}
                />

                {editError ? <ErrorBanner message={editError} /> : null}

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button
                    title="Annuler"
                    variant="secondary"
                    onPress={() => {
                      setEditError(null);
                      setEditing(false);
                    }}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Enregistrer"
                    loading={updateMutation.isPending}
                    onPress={() => updateMutation.mutate()}
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            ) : (
              <Card style={{ gap: 8 }}>
                <View style={styles.titleRow}>
                  <Text style={[styles.title, { flex: 1 }]}>{project.name}</Text>
                  {project.status !== 'ARCHIVED' ? (
                    <Pressable onPress={() => setEditing(true)} style={styles.iconActionBtn}>
                      <Pencil size={16} color={Colors.primary} />
                      <Text style={styles.iconActionText}>Modifier</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={styles.meta}>
                  {getSectorLabel(project.sector)} · {project.location} ·{' '}
                  {getProjectStatusLabel(project.status)}
                </Text>
                <Text style={styles.desc}>{project.description}</Text>
              </Card>
            )}

            {project.financials && !editing ? (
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

            <Card style={{ gap: 10 }}>
              <View style={styles.titleRow}>
                <Text style={styles.sectionTitle}>
                  Pièces justificatives ({project.documents?.length ?? 0})
                </Text>
                <Pressable
                  onPress={() => setShowDocForm((prev) => !prev)}
                  style={styles.iconActionBtn}
                >
                  <FilePlus2 size={16} color={Colors.primary} />
                  <Text style={styles.iconActionText}>
                    {showDocForm ? 'Fermer' : 'Ajouter'}
                  </Text>
                </Pressable>
              </View>

              {showDocForm ? (
                <View style={styles.docForm}>
                  <FormField
                    label="Intitulé du justificatif"
                    placeholder="Ex : Devis fournisseur farine"
                    value={docTitle}
                    onChangeText={setDocTitle}
                  />
                  <View style={{ gap: 6 }}>
                    <Text style={styles.fieldLabel}>Catégorie</Text>
                    <View style={styles.chipRow}>
                      {DOC_CATEGORIES.map((cat) => (
                        <Pressable
                          key={cat}
                          onPress={() => setDocCategory(cat)}
                          style={[styles.chipBtn, docCategory === cat && styles.chipBtnActive]}
                        >
                          <Text
                            style={[styles.chipText, docCategory === cat && styles.chipTextActive]}
                          >
                            {cat}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  <FormField
                    label="Référence, lien ou résumé du document"
                    placeholder="Ex : Facture proforma #014 ou lien Google Drive"
                    value={docRef}
                    onChangeText={setDocRef}
                  />
                  <Button
                    title="Enregistrer le justificatif"
                    loading={addDocMutation.isPending}
                    disabled={docTitle.trim().length < 2 || docRef.trim().length < 3}
                    onPress={() => addDocMutation.mutate()}
                  />
                </View>
              ) : null}

              {docError ? <ErrorBanner message={docError} /> : null}

              {(project.documents ?? []).length === 0 ? (
                <Text style={styles.botSub}>
                  Aucun justificatif ajouté (devis fournisseur, budget détaillé, etc.).
                </Text>
              ) : (
                (project.documents ?? []).map((doc) => (
                  <View key={doc.id} style={styles.docRow}>
                    <FileText size={18} color={Colors.primary} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.docTitle}>{doc.title}</Text>
                      <Text style={styles.docMeta}>
                        {getDocumentCategoryLabel(doc.category)} · {formatDateFr(doc.createdAt)}
                      </Text>
                      <Text style={styles.docNote}>{doc.fileUriOrNote}</Text>
                    </View>
                    <Pressable
                      onPress={() => deleteDocMutation.mutate(doc.id)}
                      style={{ padding: 6 }}
                      accessibilityLabel="Supprimer le justificatif"
                    >
                      <Trash2 size={16} color={Colors.danger} />
                    </Pressable>
                  </View>
                ))
              )}
            </Card>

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
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: Fonts.bold, fontSize: 19, color: Colors.text },
  meta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.primary },
  desc: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 20 },
  sectionTitle: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.text },
  fieldLabel: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primarySoft,
  },
  iconActionText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.primary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  chipBtnActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  chipText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.text },
  chipTextActive: { color: Colors.primary },
  finRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  finLabel: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
  finValue: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  docForm: {
    gap: 10,
    backgroundColor: Colors.background,
    borderRadius: Radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 10,
  },
  docTitle: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  docMeta: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.primary },
  docNote: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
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
