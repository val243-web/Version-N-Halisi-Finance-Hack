import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AmountStepper,
  Button,
  Card,
  FormField,
  StepIndicator,
} from '../../src/components/ui/Primitives';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import type { CurrencyCode, ProjectPathway, ProjectSector } from '../../src/types/contracts';
import { formatMoney, getSectorLabel } from '../../src/utils/format';

const SECTORS: ProjectSector[] = [
  'COMMERCE',
  'AGRICULTURE',
  'ARTISANAT',
  'SERVICES',
  'RESTAURATION',
  'TECHNOLOGIE',
  'AUTRE',
];

export default function CreateProjectScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pathway, setPathway] = useState<ProjectPathway>('WITH_EXISTING_CAPITAL');
  const [sector, setSector] = useState<ProjectSector>('COMMERCE');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('Bukavu, RDC');
  const [targetAudience, setTargetAudience] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(user?.preferredCurrency ?? 'USD');
  const [totalProjectCost, setTotalProjectCost] = useState(500);
  const [availableCapital, setAvailableCapital] = useState(200);
  const [monthlyRevenue, setMonthlyRevenue] = useState('650');
  const [monthlyExpenses, setMonthlyExpenses] = useState('350');
  const [error, setError] = useState<string | null>(null);

  const effectiveCapital = pathway === 'WITHOUT_CAPITAL' ? 0 : availableCapital;
  const financingNeed = Math.max(0, totalProjectCost - effectiveCapital);

  const createMutation = useMutation({
    mutationFn: () =>
      mobileApi.createProject({
        name: name.trim(),
        pathway,
        sector,
        description: description.trim(),
        location: location.trim(),
        targetAudience: targetAudience.trim(),
        currency,
        totalProjectCost,
        availableCapital: effectiveCapital,
        projectedMonthlyRevenue: Number(monthlyRevenue) || 0,
        projectedMonthlyExpenses: Number(monthlyExpenses) || 0,
      }),
    onSuccess: (project) => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/projects/${project.id}`);
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : 'Erreur lors de la création.');
    },
  });

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (name.trim().length < 3 || description.trim().length < 15 || targetAudience.trim().length < 3) {
        setError(
          'Complétez le nom (3+ car.), la clientèle cible (3+ car.) et la description (15+ car.).'
        );
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (financingNeed <= 0) {
        setError('Le besoin de financement (coût total − capital disponible) doit être supérieur à 0.');
        return;
      }
      setStep(3);
    }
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
        <Text style={styles.headerTitle}>Créer mon projet</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={{ backgroundColor: Colors.white, paddingBottom: 10 }}>
        <StepIndicator currentStep={step} totalSteps={3} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {step === 1 && (
          <View style={{ gap: 14 }}>
            <Text style={styles.sectionHeading}>Parlez-nous de votre projet</Text>

            <View style={{ gap: 8 }}>
              <Text style={styles.label}>Votre situation de départ</Text>
              <View style={styles.pathwayRow}>
                <Pressable
                  onPress={() => setPathway('WITH_EXISTING_CAPITAL')}
                  style={[
                    styles.pathwayCard,
                    pathway === 'WITH_EXISTING_CAPITAL' && styles.pathwayCardActive,
                  ]}
                >
                  <Text style={styles.pathwayTitle}>Avec capital existant</Text>
                  <Text style={styles.pathwayDesc}>J’ai déjà un apport et je veux développer.</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setPathway('WITHOUT_CAPITAL');
                    setAvailableCapital(0);
                  }}
                  style={[
                    styles.pathwayCard,
                    pathway === 'WITHOUT_CAPITAL' && styles.pathwayCardActive,
                  ]}
                >
                  <Text style={styles.pathwayTitle}>Sans capital initial</Text>
                  <Text style={styles.pathwayDesc}>Je lance une nouvelle idée d’entreprise.</Text>
                </Pressable>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={styles.label}>Secteur d’activité</Text>
              <View style={styles.chipsWrap}>
                {SECTORS.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setSector(item)}
                    style={[styles.chip, sector === item && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, sector === item && styles.chipTextActive]}>
                      {getSectorLabel(item)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <FormField
              label="Nom du projet"
              placeholder="Boutique de vêtements à Bukavu"
              value={name}
              onChangeText={setName}
            />
            <FormField
              label="Ville / Commune"
              placeholder="Bukavu, Ibanda"
              value={location}
              onChangeText={setLocation}
            />
            <FormField
              label="Clientèle cible"
              placeholder="Jeunes actifs et familles de Bukavu"
              value={targetAudience}
              onChangeText={setTargetAudience}
            />
            <FormField
              label="Description du projet"
              placeholder="Décrivez votre activité, vos produits et l'usage prévu du financement..."
              multiline
              value={description}
              onChangeText={setDescription}
            />

            <Button
              title="Suivant"
              onPress={handleNext}
              iconRight={<ArrowRight size={18} color={Colors.white} />}
            />
          </View>
        )}

        {step === 2 && (
          <View style={{ gap: 14 }}>
            <Text style={styles.sectionHeading}>Prévisions financières</Text>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Devise du budget projet</Text>
              <View style={styles.currRow}>
                {(['USD', 'CDF'] as CurrencyCode[]).map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setCurrency(c)}
                    style={[styles.currBtn, currency === c && styles.currBtnActive]}
                  >
                    <Text style={[styles.currText, currency === c && styles.currTextActive]}>
                      {c}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <AmountStepper
              label="Coût total du projet"
              value={totalProjectCost}
              step={50}
              min={50}
              currencyLabel={currency === 'USD' ? '$' : 'FC'}
              onChange={setTotalProjectCost}
            />

            {pathway === 'WITH_EXISTING_CAPITAL' ? (
              <AmountStepper
                label="Capital déjà disponible"
                value={availableCapital}
                step={50}
                min={0}
                currencyLabel={currency === 'USD' ? '$' : 'FC'}
                onChange={(v) => setAvailableCapital(Math.min(v, totalProjectCost))}
              />
            ) : null}

            <Card style={styles.needSummary}>
              <Text style={styles.needLabel}>Besoin de financement estimé</Text>
              <Text style={styles.needValue}>{formatMoney(financingNeed, currency)}</Text>
            </Card>

            <FormField
              label={`Revenus mensuels prévus (${currency})`}
              keyboardType="numeric"
              value={monthlyRevenue}
              onChangeText={setMonthlyRevenue}
            />
            <FormField
              label={`Dépenses mensuelles prévues (${currency})`}
              keyboardType="numeric"
              value={monthlyExpenses}
              onChangeText={setMonthlyExpenses}
            />

            <Button
              title="Vérifier le résumé"
              onPress={handleNext}
              iconRight={<ArrowRight size={18} color={Colors.white} />}
            />
          </View>
        )}

        {step === 3 && (
          <View style={{ gap: 14 }}>
            <Text style={styles.sectionHeading}>Confirmation du projet</Text>
            <Card style={{ gap: 8 }}>
              <Text style={styles.summaryTitle}>{name}</Text>
              <Text style={styles.summaryLine}>
                Secteur : {getSectorLabel(sector)} · {location}
              </Text>
              <Text style={styles.summaryLine}>
                Parcours :{' '}
                {pathway === 'WITH_EXISTING_CAPITAL'
                  ? 'Avec capital existant'
                  : 'Sans capital initial'}
              </Text>
              <Text style={styles.summaryLine}>
                Coût total : {formatMoney(totalProjectCost, currency)}
              </Text>
              <Text style={styles.summaryLine}>
                Apport personnel : {formatMoney(effectiveCapital, currency)}
              </Text>
              <Text style={styles.summaryHighlight}>
                Financement souhaité : {formatMoney(financingNeed, currency)}
              </Text>
            </Card>

            <Button
              title="Enregistrer mon projet"
              loading={createMutation.isPending}
              onPress={() => createMutation.mutate()}
            />
          </View>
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
  },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  scroll: { padding: Spacing.lg, gap: 14, paddingBottom: 32 },
  errorBanner: { backgroundColor: Colors.dangerSoft, borderRadius: Radii.md, padding: 12 },
  errorText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger },
  sectionHeading: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.text },
  label: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  pathwayRow: { flexDirection: 'row', gap: 10 },
  pathwayCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    padding: 12,
    gap: 4,
  },
  pathwayCardActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  pathwayTitle: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text },
  pathwayDesc: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.textMuted },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  chipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary },
  chipText: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.text },
  chipTextActive: { color: Colors.white },
  currRow: { flexDirection: 'row', gap: 10 },
  currBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
  },
  currBtnActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  currText: { fontFamily: Fonts.bold, color: Colors.text },
  currTextActive: { color: Colors.primary },
  needSummary: {
    backgroundColor: Colors.primarySoft,
    borderColor: 'rgba(139,30,63,0.25)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  needLabel: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  needValue: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.primary },
  summaryTitle: { fontFamily: Fonts.bold, fontSize: 17, color: Colors.text },
  summaryLine: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
  summaryHighlight: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.primary, marginTop: 4 },
});
