import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MailCheck } from 'lucide-react-native';
import { Button, FormField } from '../../src/components/ui/Primitives';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';

const RESEND_COOLDOWN_SECONDS = 60;

export default function OtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string; email?: string }>();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const phone = params.phone || user?.phone || '';
  const email = params.email || user?.email || '';

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [infoMessage, setInfoMessage] = useState<string>(
    "Un code à 6 chiffres vient d'être envoyé à votre adresse e-mail."
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async () => {
    try {
      setError(null);
      setLoading(true);
      await mobileApi.verifyOtp({ phone, code: code.trim(), purpose: 'REGISTER' });
      if (user) {
        await setUser({ ...user, phoneVerified: true });
      }
      router.replace('/identity/enrollment');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Code OTP invalide.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !phone) return;
    try {
      setError(null);
      setResending(true);
      const res = await mobileApi.resendOtp({ phone, purpose: 'REGISTER' });
      setInfoMessage(res.message);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Impossible d'envoyer le code pour le moment. Réessayez."
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.iconWrap}>
          <MailCheck size={34} color={Colors.primary} />
        </View>
        <Text style={styles.title}>Vérification par e-mail</Text>
        <Text style={styles.subtitle}>
          {infoMessage}
          {email ? `\n(${email})` : ''}
        </Text>

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        <FormField
          label="Code OTP à 6 chiffres"
          placeholder="000000"
          keyboardType="number-pad"
          maxLength={6}
          value={code}
          onChangeText={setCode}
          helperText="Valable 10 minutes. Ne partagez jamais ce code."
        />

        <Button
          title="Valider le code"
          loading={loading}
          disabled={code.trim().length !== 6}
          onPress={() => void handleVerify()}
        />

        <Button
          title={
            cooldown > 0
              ? `Renvoyer le code (${cooldown} s)`
              : 'Renvoyer le code'
          }
          variant="secondary"
          loading={resending}
          disabled={cooldown > 0}
          onPress={() => void handleResend()}
        />

        <Button
          title="Continuer plus tard"
          variant="ghost"
          onPress={() => router.replace('/(tabs)')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, padding: Spacing.xl, justifyContent: 'center', gap: 16 },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: { fontFamily: Fonts.bold, fontSize: 22, color: Colors.text, textAlign: 'center' },
  subtitle: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.md,
    padding: 12,
  },
  errorBannerText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger, textAlign: 'center' },
});
