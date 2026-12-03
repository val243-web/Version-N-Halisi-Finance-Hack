import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';
import { FoundCreditLogo } from '../../src/components/ui/FoundCreditLogo';
import { Button, FormField } from '../../src/components/ui/Primitives';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';

const loginSchema = z.object({
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ''))
    .refine((v) => /^(?:\+243|0)[0-9]{9}$/.test(v), {
      message: 'Numéro RDC invalide (+243XXXXXXXXX ou 0XXXXXXXXX).',
    }),
  password: z.string().min(1, 'Veuillez saisir votre mot de passe.'),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { phone: '', password: '' },
  });

  const onSubmit = async (values: LoginForm) => {
    try {
      setServerError(null);
      const data = await mobileApi.login(values);
      await setSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      });
      router.replace('/(tabs)');
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Erreur de connexion au serveur.'
      );
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={22} color={Colors.text} />
          </Pressable>

          <View style={styles.brandHeader}>
            <FoundCreditLogo variant="bordeaux" size="sm" />
            <Text style={styles.title}>Connexion</Text>
            <Text style={styles.subtitle}>
              Accédez à vos projets, votre vérification HALISI et vos crédits.
            </Text>
          </View>

          {serverError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{serverError}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <Controller
              control={control}
              name="phone"
              render={({ field: { onChange, value } }) => (
                <FormField
                  label="Numéro de téléphone"
                  placeholder="+243970000000"
                  keyboardType="phone-pad"
                  autoCapitalize="none"
                  value={value}
                  onChangeText={onChange}
                  error={errors.phone?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, value } }) => (
                <FormField
                  label="Mot de passe"
                  placeholder="••••••••"
                  secureTextEntry
                  value={value}
                  onChangeText={onChange}
                  error={errors.password?.message}
                />
              )}
            />

            <Pressable onPress={() => router.push('/(auth)/recover')} style={styles.forgotLink}>
              <Text style={styles.linkText}>Mot de passe oublié ?</Text>
            </Pressable>

            <Button
              title="Se connecter"
              loading={isSubmitting}
              onPress={handleSubmit(onSubmit)}
            />
          </View>

          <View style={styles.bottomRow}>
            <Text style={styles.bottomMuted}>Pas encore de compte ? </Text>
            <Pressable onPress={() => router.push('/(auth)/register')}>
              <Text style={styles.linkText}>Créer un compte</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, padding: Spacing.xl, gap: 20 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  brandHeader: { gap: 8 },
  title: { fontFamily: Fonts.bold, fontSize: 24, color: Colors.text, marginTop: 8 },
  subtitle: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 20 },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: Radii.md,
    padding: 12,
  },
  errorBannerText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger },
  form: { gap: 14 },
  forgotLink: { alignSelf: 'flex-end', paddingVertical: 4 },
  linkText: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.primary },
  bottomRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 12 },
  bottomMuted: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
});
