import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, FormField } from '../../src/components/ui/Primitives';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';

export default function RecoverScreen() {
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRequest = async () => {
    try {
      setError(null);
      setLoading(true);
      const res = await mobileApi.requestRecovery(phone.trim());
      setInfo(res.devOtpPreview ? `${res.message} (Dev OTP : ${res.devOtpPreview})` : res.message);
      setStep('reset');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Erreur réseau.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    try {
      setError(null);
      setLoading(true);
      await mobileApi.resetPassword({
        phone: phone.trim(),
        code: code.trim(),
        newPassword,
      });
      router.replace('/(auth)/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Réinitialisation impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.text} />
        </Pressable>

        <Text style={styles.title}>Récupération du compte</Text>
        <Text style={styles.subtitle}>
          Recevez un code OTP sur votre numéro enregistré pour définir un nouveau mot de passe.
        </Text>

        {info ? (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{info}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {step === 'request' ? (
          <View style={styles.form}>
            <FormField
              label="Numéro de téléphone"
              placeholder="+243970000000"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
            <Button
              title="Envoyer le code de récupération"
              loading={loading}
              onPress={() => void handleRequest()}
            />
          </View>
        ) : (
          <View style={styles.form}>
            <FormField
              label="Code OTP"
              placeholder="123456"
              keyboardType="number-pad"
              maxLength={6}
              value={code}
              onChangeText={setCode}
            />
            <FormField
              label="Nouveau mot de passe"
              placeholder="8 caractères minimum"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <Button
              title="Réinitialiser le mot de passe"
              loading={loading}
              onPress={() => void handleReset()}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, padding: Spacing.xl, gap: 14 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  title: { fontFamily: Fonts.bold, fontSize: 22, color: Colors.text },
  subtitle: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 20 },
  form: { gap: 14, marginTop: 8 },
  infoBox: { backgroundColor: Colors.warningSoft, borderRadius: Radii.md, padding: 12 },
  infoText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.text },
  errorBox: { backgroundColor: Colors.dangerSoft, borderRadius: Radii.md, padding: 12 },
  errorText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger },
});
