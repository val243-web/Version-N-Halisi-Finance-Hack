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
import type { CurrencyCode } from '../../src/types/contracts';

const rdcPhoneRegex = /^(?:\+243|0)[0-9]{9}$/;

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Nom complet requis (2 caractères min.).'),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, ''))
      .refine((v) => rdcPhoneRegex.test(v), {
        message: 'Numéro RDC invalide (+243XXXXXXXXX ou 0XXXXXXXXX).',
      }),
    email: z.string().trim().email('Adresse e-mail valide obligatoire.'),
    password: z.string().min(8, '8 caractères minimum.'),
    confirmPassword: z.string().min(8, 'Confirmation requise.'),
    preferredCurrency: z.enum(['USD', 'CDF']),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas.',
    path: ['confirmPassword'],
  });

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterScreen() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      phone: '',
      email: '',
      password: '',
      confirmPassword: '',
      preferredCurrency: 'USD',
    },
  });

  const currency = watch('preferredCurrency');

  const onSubmit = async (values: RegisterForm) => {
    try {
      setServerError(null);
      const data = await mobileApi.register(values);
      await setSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      });
      router.replace({
        pathname: '/(auth)/otp',
        params: {
          phone: data.user.phone,
          email: data.user.email ?? values.email,
        },
      });
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : "Erreur lors de l'inscription."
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
            <Text style={styles.title}>Créer un compte</Text>
            <Text style={styles.subtitle}>
              Un code à 6 chiffres sera envoyé à votre adresse e-mail pour confirmer votre compte.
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
              name="fullName"
              render={({ field: { onChange, value } }) => (
                <FormField
                  label="Nom complet"
                  placeholder="Jean Mukendi"
                  value={value}
                  onChangeText={onChange}
                  error={errors.fullName?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="phone"
              render={({ field: { onChange, value } }) => (
                <FormField
                  label="Téléphone mobile (RDC)"
                  placeholder="+243970000000 ou 0970000000"
                  keyboardType="phone-pad"
                  value={value}
                  onChangeText={onChange}
                  error={errors.phone?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, value } }) => (
                <FormField
                  label="Adresse e-mail (obligatoire)"
                  placeholder="jean@exemple.cd"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={value}
                  onChangeText={onChange}
                  error={errors.email?.message}
                />
              )}
            />

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Devise d’affichage du tableau de bord</Text>
              <View style={styles.currencyRow}>
                {(['USD', 'CDF'] as CurrencyCode[]).map((curr) => (
                  <Pressable
                    key={curr}
                    onPress={() => setValue('preferredCurrency', curr)}
                    style={[
                      styles.currencyChip,
                      currency === curr && styles.currencyChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.currencyChipText,
                        currency === curr && styles.currencyChipTextActive,
                      ]}
                    >
                      {curr === 'USD' ? 'Dollar (USD)' : 'Franc congolais (CDF)'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, value } }) => (
                <FormField
                  label="Mot de passe"
                  placeholder="8 caractères minimum"
                  secureTextEntry
                  value={value}
                  onChangeText={onChange}
                  error={errors.password?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="confirmPassword"
              render={({ field: { onChange, value } }) => (
                <FormField
                  label="Confirmer le mot de passe"
                  placeholder="Répétez le mot de passe"
                  secureTextEntry
                  value={value}
                  onChangeText={onChange}
                  error={errors.confirmPassword?.message}
                />
              )}
            />

            <Button
              title="Créer mon compte"
              loading={isSubmitting}
              onPress={handleSubmit(onSubmit)}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, padding: Spacing.xl, gap: 16 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  brandHeader: { gap: 6 },
  title: { fontFamily: Fonts.bold, fontSize: 24, color: Colors.text, marginTop: 4 },
  subtitle: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: Radii.md,
    padding: 12,
  },
  errorBannerText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger },
  form: { gap: 14, paddingBottom: 24 },
  label: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  currencyRow: { flexDirection: 'row', gap: 10 },
  currencyChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  currencyChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  currencyChipText: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.text },
  currencyChipTextActive: { fontFamily: Fonts.bold, color: Colors.primary },
});
