import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowRight, CheckCircle2, ShieldCheck, TrendingUp } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FoundCreditLogo } from '../../src/components/ui/FoundCreditLogo';
import { Button } from '../../src/components/ui/Primitives';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';

export default function OnboardingScreen() {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1 | 2>(0);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.topBar}>
        <FoundCreditLogo variant="bordeaux" size="sm" />
        <Pressable onPress={() => router.push('/(auth)/login')} style={styles.skipBtn}>
          <Text style={styles.skipText}>Passer</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {step === 0 && (
          <View style={styles.slideCenter}>
            <Text style={styles.slogan}>
              Financer les idées.{'\n'}Propulser les entrepreneurs.
            </Text>
            <View style={styles.heroImageWrap}>
              <Image
                source={require('../../assets/images/onboarding_entrepreneur_1796282045783.jpg')}
                style={styles.heroImage}
                resizeMode="cover"
              />
            </View>
            <Text style={styles.title}>Votre partenaire entrepreneurial</Text>
            <Text style={styles.subtitle}>
              Présentez votre projet, structurez vos prévisions et suivez votre demande de
              financement en toute clarté.
            </Text>
          </View>
        )}

        {step === 1 && (
          <View style={styles.slideCenter}>
            <View style={styles.shopImageWrap}>
              <Image
                source={require('../../assets/images/onboarding_shop_illustration_1796282048142.jpg')}
                style={styles.heroImage}
                resizeMode="cover"
              />
            </View>
            <Text style={styles.title}>Donnez vie à votre projet</Text>
            <Text style={styles.subtitle}>
              Que vous ayez déjà un capital ou une simple idée, FoundCredit vous accompagne pas à pas.
            </Text>
          </View>
        )}

        {step === 2 && (
          <View style={styles.slideFeatures}>
            <Text style={styles.title}>Une démarche transparente et responsable</Text>
            <Text style={styles.subtitle}>
              Tout est conçu pour sécuriser votre parcours entrepreneurial à Bukavu et en RDC.
            </Text>

            <View style={styles.featureList}>
              <View style={styles.featureCard}>
                <TrendingUp size={22} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTitle}>Deux parcours adaptés</Text>
                  <Text style={styles.featureDesc}>
                    Complétez un capital existant ou lancez une activité avec un budget structuré.
                  </Text>
                </View>
              </View>

              <View style={styles.featureCard}>
                <ShieldCheck size={22} color={Colors.success} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTitle}>Biométrie & évaluation HALISI</Text>
                  <Text style={styles.featureDesc}>
                    Vérification faciale sécurisée et analyse indicative transparente du risque.
                  </Text>
                </View>
              </View>

              <View style={styles.featureCard}>
                <CheckCircle2 size={22} color={Colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTitle}>Suivi clair des échéances</Text>
                  <Text style={styles.featureDesc}>
                    Consultez vos crédits accordés, prochains paiements et historiques en USD ou CDF.
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.dotsRow}>
          {[0, 1, 2].map((idx) => (
            <Pressable
              key={idx}
              onPress={() => setStep(idx as 0 | 1 | 2)}
              style={[styles.dot, step === idx && styles.dotActive]}
            />
          ))}
        </View>

        {step < 2 ? (
          <View style={styles.ctaStack}>
            <Button
              title={step === 0 ? 'Commencer' : 'Suivant'}
              onPress={() => setStep((step + 1) as 1 | 2)}
              iconRight={<ArrowRight size={18} color={Colors.white} />}
            />
            <Button
              title="Se connecter"
              variant="ghost"
              onPress={() => router.push('/(auth)/login')}
            />
          </View>
        ) : (
          <View style={styles.ctaStack}>
            <Button
              title="Créer mon compte"
              onPress={() => router.push('/(auth)/register')}
              iconRight={<ArrowRight size={18} color={Colors.white} />}
            />
            <Button
              title="J’ai déjà un compte"
              variant="secondary"
              onPress={() => router.push('/(auth)/login')}
            />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
  },
  skipBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  skipText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: Colors.primary,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  slideCenter: {
    alignItems: 'center',
    gap: 14,
  },
  slideFeatures: {
    gap: 14,
  },
  slogan: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: Colors.primary,
    textAlign: 'center',
    lineHeight: 20,
  },
  heroImageWrap: {
    width: 240,
    height: 300,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    backgroundColor: Colors.primarySoft,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  shopImageWrap: {
    width: 280,
    height: 210,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontFamily: Fonts.bold,
    fontSize: 22,
    color: Colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 21,
  },
  featureList: {
    gap: 12,
    marginTop: 8,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: Spacing.lg,
    borderRadius: Radii.lg,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featureTitle: {
    fontFamily: Fonts.bold,
    fontSize: 14,
    color: Colors.text,
  },
  featureDesc: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    lineHeight: 18,
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.lg,
    gap: 14,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.border,
  },
  dotActive: {
    width: 24,
    backgroundColor: Colors.primary,
  },
  ctaStack: {
    gap: 8,
  },
});
