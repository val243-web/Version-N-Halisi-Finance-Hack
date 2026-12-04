import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FaceCaptureModal } from '../../src/components/biometric/FaceCaptureModal';
import {
  AmountStepper,
  Button,
  Card,
  FormField,
  StepIndicator,
} from '../../src/components/ui/Primitives';
import {
  HALISI_QUESTIONS,
  isHalisiAnswersComplete,
  type HalisiAnswers,
  type HalisiQuestionKey,
} from '../../src/constants/halisiQuestionnaire';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import {
  CDF_PER_USD_INDICATIVE,
  convertToUsdIndicative,
  formatMoney,
} from '../../src/utils/format';

/**
 * Demande de crédit conforme au Guide HALISI Finance API v1.0 :
 * Parcours obligatoire :
 *  1) Choix du projet
 *  2) Capture de vérification faciale (POST /biometric/verify avec { image })
 *  3) Seulement si match === true : montants USD + 10 questions q001..q010 + POST /credit-requests/assess
 */
export default function NewCreditRequestScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ projectId?: string }>();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(params.projectId ?? '');

  const [captureModalOpen, setCaptureModalOpen] = useState(false);
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [verifiedMatch, setVerifiedMatch] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [loanAmountUsd, setLoanAmountUsd] = useState(300);
  const [incomePeriod, setIncomePeriod] = useState<'annual' | 'monthly'>('annual');
  const [incomeInput, setIncomeInput] = useState('3600');
  const [purpose, setPurpose] = useState('Approvisionnement en stock et fonds de roulement');
  const [answers, setAnswers] = useState<Partial<HalisiAnswers>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data: bioStatus } = useQuery({
    queryKey: ['biometric-status'],
    queryFn: mobileApi.getBiometricStatus,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: mobileApi.listProjects,
  });

  const user = useAuthStore((s) => s.user);
  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? projects[0];
  const isCdfProject = selectedProject?.financials?.currency === 'CDF';

  useEffect(() => {
    const targetProject =
      projects.find((p) => p.id === selectedProjectId) ?? projects[0];
    if (!targetProject) return;

    if (!selectedProjectId) {
      setSelectedProjectId(targetProject.id);
    }
    const fin = targetProject.financials;
    if (fin && fin.requestedFinancing > 0) {
      const usdLoan = convertToUsdIndicative(fin.requestedFinancing, fin.currency);
      setLoanAmountUsd(Math.max(50, usdLoan));
    }
    if (fin && fin.projectedMonthlyRevenue > 0) {
      const usdAnnualRevenue = convertToUsdIndicative(
        fin.projectedMonthlyRevenue * 12,
        fin.currency
      );
      setIncomePeriod('annual');
      setIncomeInput(String(Math.max(100, usdAnnualRevenue)));
    }
  }, [projects, selectedProjectId]);

  const parsedIncomeRaw = Number(incomeInput.replace(',', '.'));
  const annualIncomeUsd =
    Number.isFinite(parsedIncomeRaw) && parsedIncomeRaw > 0
      ? incomePeriod === 'monthly'
        ? Math.round(parsedIncomeRaw * 12 * 100) / 100
        : Math.round(parsedIncomeRaw * 100) / 100
      : 0;

  const verifyMutation = useMutation({
    mutationFn: (imageBase64Jpeg: string) =>
      mobileApi.verifyBiometric({ image: imageBase64Jpeg }),
    onSuccess: (res) => {
      if (res.match === true) {
        setVerifiedMatch(true);
        setVerificationId(res.verificationId);
        setVerifyError(null);
        setCaptureModalOpen(false);
      } else {
        setVerifiedMatch(false);
        setVerificationId(null);
        setVerifyError(
          res.message ||
            'La vérification faciale ne correspond pas. Veuillez reprendre une photo nette de face.'
        );
      }
    },
    onError: (err) => {
      setVerifiedMatch(false);
      setVerificationId(null);
      setVerifyError(
        err instanceof ApiClientError
          ? err.message
          : 'Impossible de vérifier votre identité. Reprenez la photo.'
      );
    },
  });

  const allAnswered = isHalisiAnswersComplete(answers);
  const amountsValid =
    Number.isFinite(loanAmountUsd) &&
    loanAmountUsd > 0 &&
    Number.isFinite(annualIncomeUsd) &&
    annualIncomeUsd > 0 &&
    purpose.trim().length >= 5;

  const assessMutation = useMutation({
    mutationFn: () => {
      if (!verifiedMatch || !verificationId) {
        throw new Error('Vérification biométrique HALISI obligatoire.');
      }
      if (!isHalisiAnswersComplete(answers)) {
        throw new Error('Veuillez répondre aux 10 questions officielles.');
      }
      return mobileApi.assessCreditRequest({
        projectId: selectedProjectId,
        biometricVerificationId: verificationId,
        currency: 'USD',
        loan_amount: loanAmountUsd,
        annual_income: annualIncomeUsd,
        purpose: purpose.trim(),
        answers,
      });
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      router.replace(`/evaluation/${res.creditRequest.id}`);
    },
    onError: (err) => {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : "Erreur lors de l'évaluation HALISI. Vérifiez vos réponses et réessayez."
      );
    },
  });

  const setAnswer = (key: HalisiQuestionKey, valueEn: HalisiAnswers[HalisiQuestionKey]) => {
    setAnswers((prev) => ({ ...prev, [key]: valueEn }));
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (step > 1 ? setStep((step - 1) as 1 | 2) : router.back())}
          style={styles.backBtn}
        >
          <ArrowLeft size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Demande de crédit</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={{ backgroundColor: Colors.white, paddingBottom: 10 }}>
        <StepIndicator currentStep={step} totalSteps={3} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {step === 1 && (
          <View style={{ gap: 14 }}>
            <Text style={styles.sectionTitle}>1. Choix du projet</Text>
            <Text style={styles.subtitle}>
              Sélectionnez le projet entrepreneurial à évaluer avec HALISI (devise officielle : USD).
            </Text>

            {user && !user.phoneVerified ? (
              <Card style={styles.warnCard}>
                <ShieldAlert size={22} color={Colors.warning} />
                <Text style={styles.warnTitle}>Vérification e-mail requise</Text>
                <Text style={styles.warnDesc}>
                  Validez votre code OTP par e-mail avant de soumettre une demande de financement.
                </Text>
                <Button
                  title="Vérifier mon code OTP"
                  onPress={() =>
                    router.push({
                      pathname: '/(auth)/otp',
                      params: { phone: user.phone, email: user.email ?? '' },
                    })
                  }
                />
              </Card>
            ) : null}

            {projects.length === 0 ? (
              <Card style={{ gap: 10 }}>
                <Text style={styles.warnDesc}>
                  Vous devez d’abord créer un projet entrepreneurial avant de soumettre une demande.
                </Text>
                <Button title="Créer un projet" onPress={() => router.push('/projects/create')} />
              </Card>
            ) : (
              projects.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => setSelectedProjectId(p.id)}
                  style={[
                    styles.projectOption,
                    selectedProjectId === p.id && styles.projectOptionActive,
                  ]}
                >
                  <Text style={styles.projectOptTitle}>{p.name}</Text>
                  <Text style={styles.projectOptMeta}>
                    {p.location}
                    {p.financials
                      ? ` · Besoin : ${formatMoney(p.financials.requestedFinancing, p.financials.currency)}`
                      : ''}
                  </Text>
                </Pressable>
              ))
            )}

            <Button
              title="Suivant : Vérification faciale"
              disabled={!selectedProjectId}
              onPress={() => setStep(2)}
              iconRight={<ArrowRight size={18} color={Colors.white} />}
            />
          </View>
        )}

        {step === 2 && (
          <View style={{ gap: 14 }}>
            <Text style={styles.sectionTitle}>2. Vérification d’identité HALISI</Text>
            <Text style={styles.subtitle}>
              Confirmez votre identité par capture faciale en direct avant d’accéder au
              questionnaire HALISI.
            </Text>

            {bioStatus && !bioStatus.enrolled ? (
              <Card style={styles.warnCard}>
                <ShieldAlert size={24} color={Colors.warning} />
                <Text style={styles.warnTitle}>Inscription biométrique requise</Text>
                <Text style={styles.warnDesc}>
                  Vous devez d’abord enregistrer votre visage auprès de HALISI avant toute
                  vérification.
                </Text>
                <Button
                  title="Aller à l’inscription biométrique"
                  onPress={() => router.push('/identity/enrollment')}
                />
              </Card>
            ) : (
              <Card style={styles.verifyCard}>
                {verifiedMatch ? (
                  <>
                    <CheckCircle2 size={46} color={Colors.success} />
                    <Text style={styles.verifiedTitle}>Identité vérifiée avec succès !</Text>
                    <Text style={styles.verifiedSub}>
                      Votre vérification biométrique HALISI est confirmée.
                    </Text>
                  </>
                ) : (
                  <>
                    <Camera size={40} color={Colors.primary} />
                    <Text style={styles.verifiedTitle}>Capture faciale obligatoire</Text>
                    <Text style={styles.verifiedSub}>
                      Un seul visage, de face, bien éclairé et centré.
                    </Text>
                  </>
                )}

                {verifyError ? (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{verifyError}</Text>
                  </View>
                ) : null}

                <Button
                  title={verifiedMatch ? 'Reprendre la photo' : 'Vérifier mon visage'}
                  variant={verifiedMatch ? 'secondary' : 'primary'}
                  onPress={() => {
                    setVerifyError(null);
                    setCaptureModalOpen(true);
                  }}
                />
              </Card>
            )}

            <Button
              title="Continuer vers le questionnaire"
              disabled={!verifiedMatch || !verificationId}
              onPress={() => setStep(3)}
              iconRight={<ArrowRight size={18} color={Colors.white} />}
            />
          </View>
        )}

        {step === 3 && (
          <View style={{ gap: 16 }}>
            <Text style={styles.sectionTitle}>3. Montants (USD) & Questionnaire HALISI</Text>
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                Produit officiel HALISI : « Small Business Growth » · Devise unique : USD.
              </Text>
            </View>

            {isCdfProject && selectedProject?.financials ? (
              <View style={styles.infoBox}>
                <Text style={styles.infoText}>
                  Projet budgété en CDF ({formatMoney(selectedProject.financials.requestedFinancing, 'CDF')}) :
                  montant converti à titre indicatif en USD (1 USD ≈ {CDF_PER_USD_INDICATIVE.toLocaleString('fr-FR')} FC). Ajustez si besoin.
                </Text>
              </View>
            ) : null}

            <AmountStepper
              label="Montant du prêt souhaité (USD)"
              value={loanAmountUsd}
              step={50}
              min={50}
              currencyLabel="USD"
              onChange={setLoanAmountUsd}
            />

            <View style={{ gap: 8 }}>
              <Text style={styles.label}>Saisie du revenu de l’activité (USD)</Text>
              <View style={styles.periodRow}>
                <Pressable
                  onPress={() => setIncomePeriod('annual')}
                  style={[styles.periodBtn, incomePeriod === 'annual' && styles.periodBtnActive]}
                >
                  <Text
                    style={[
                      styles.periodText,
                      incomePeriod === 'annual' && styles.periodTextActive,
                    ]}
                  >
                    Revenu annuel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setIncomePeriod('monthly')}
                  style={[styles.periodBtn, incomePeriod === 'monthly' && styles.periodBtnActive]}
                >
                  <Text
                    style={[
                      styles.periodText,
                      incomePeriod === 'monthly' && styles.periodTextActive,
                    ]}
                  >
                    Revenu mensuel (× 12)
                  </Text>
                </Pressable>
              </View>

              <FormField
                label={
                  incomePeriod === 'annual'
                    ? 'Revenu annuel en USD'
                    : 'Revenu mensuel en USD'
                }
                placeholder={incomePeriod === 'annual' ? '3600' : '300'}
                keyboardType="numeric"
                value={incomeInput}
                onChangeText={setIncomeInput}
                helperText={`Revenu annuel estimé : ${annualIncomeUsd.toLocaleString('fr-FR')} USD`}
              />
            </View>

            <FormField
              label="Motif du financement (5 caractères min.)"
              placeholder="Achat de marchandises, équipement..."
              value={purpose}
              onChangeText={setPurpose}
              error={
                purpose.trim().length > 0 && purpose.trim().length < 5
                  ? 'Le motif doit contenir au moins 5 caractères.'
                  : undefined
              }
            />

            <Text style={styles.subSectionTitle}>
              Questions officielles HALISI ({Object.keys(answers).length} / 10)
            </Text>

            {HALISI_QUESTIONS.map((q, index) => (
              <Card key={q.key} style={{ gap: 10 }}>
                <Text style={styles.qTitle}>
                  {index + 1}. {q.titleFr}
                </Text>
                <View style={{ gap: 8 }}>
                  {q.options.map((opt) => {
                    const selected = answers[q.key] === opt.valueEn;
                    return (
                      <Pressable
                        key={opt.valueEn}
                        onPress={() => setAnswer(q.key, opt.valueEn)}
                        style={[styles.optionBtn, selected && styles.optionBtnSelected]}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            selected && styles.optionTextSelected,
                          ]}
                        >
                          {opt.labelFr}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Card>
            ))}

            {submitError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{submitError}</Text>
              </View>
            ) : null}

            <Button
              title="Soumettre"
              loading={assessMutation.isPending}
              disabled={!allAnswered || !amountsValid || !verifiedMatch || !verificationId}
              onPress={() => {
                setSubmitError(null);
                assessMutation.mutate();
              }}
            />
          </View>
        )}
      </ScrollView>

      <FaceCaptureModal
        visible={captureModalOpen}
        mode="verify"
        busy={verifyMutation.isPending}
        errorMessage={verifyError}
        onClose={() => setCaptureModalOpen(false)}
        onSubmitCapture={async ({ imageBase64Jpeg }) => {
          await verifyMutation.mutateAsync(imageBase64Jpeg);
        }}
      />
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
  },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  scroll: { padding: Spacing.lg, gap: 14, paddingBottom: 36 },
  sectionTitle: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.text },
  subSectionTitle: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.text, marginTop: 4 },
  subtitle: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 20 },
  warnCard: { backgroundColor: Colors.warningSoft, alignItems: 'center', gap: 10 },
  warnTitle: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.text },
  warnDesc: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
  verifyCard: { alignItems: 'center', gap: 12 },
  verifiedTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text, textAlign: 'center' },
  verifiedSub: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
  errorBanner: { width: '100%', backgroundColor: Colors.dangerSoft, borderRadius: Radii.md, padding: 12 },
  errorText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger, textAlign: 'center' },
  infoBox: { backgroundColor: Colors.primarySoft, borderRadius: Radii.md, padding: 12 },
  infoText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.primary },
  label: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
  },
  periodBtnActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  periodText: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.text },
  periodTextActive: { fontFamily: Fonts.bold, color: Colors.primary },
  projectOption: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    padding: 12,
  },
  projectOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  projectOptTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  projectOptMeta: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
  qTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text, lineHeight: 20 },
  optionBtn: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: Colors.background,
  },
  optionBtnSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  optionText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.text },
  optionTextSelected: { fontFamily: Fonts.bold, color: Colors.primary },
});
