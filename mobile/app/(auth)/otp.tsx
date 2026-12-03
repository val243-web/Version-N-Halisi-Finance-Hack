import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShieldCheck } from 'lucide-react-native';
import { Button, FormField } from '../../src/components/ui/Primitives';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';

export default function OtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string; preview?: string }>();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const phone = params.phone || user?.phone || '';

  const [code, setCode] = useState(params.preview || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.iconWrap}>
          <ShieldCheck size={34} color={Colors.primary} />
        </View>
        <Text style={styles.title}>Validation du numéro</Text>
        <Text style={styles.subtitle}>
          Saisissez le code à 6 chiffres envoyé au {phone || 'votre numéro'}.
        </Text>

        {params.preview ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewText}>
              Code de démonstration (environnement dev) : {params.preview}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        <FormField
          label="Code OTP à 6 chiffres"
          placeholder="123456"
          keyboardType="number-pad"
          maxLength={6}
          value={code}
          onChangeText={setCode}
        />

        <Button title="Valider le code" loading={loading} onPress={() => void handleVerify()} />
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
  previewBox: {
    backgroundColor: Colors.warningSoft,
    borderRadius: Radii.md,
    padding: 12,
  },
  previewText: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text, textAlign: 'center' },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.md,
    padding: 12,
  },
  errorBannerText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger, textAlign: 'center' },
});
