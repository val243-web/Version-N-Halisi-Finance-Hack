import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  CreditCard,
  FolderKanban,
  KeyRound,
  LogOut,
  MailCheck,
  ShieldCheck,
  Trash2,
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner, FormField } from '../../src/components/ui/Primitives';
import { mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import type { CurrencyCode } from '../../src/types/contracts';
import { getErrorMessage } from '../../src/utils/errors';

export default function ProfileTab() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, refreshToken, setUser, clearSession } = useAuthStore();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(user?.preferredCurrency ?? 'USD');
  const [changingPassword, setChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing && user) {
      setFullName(user.fullName);
      setEmail(user.email ?? '');
      setCurrency(user.preferredCurrency);
    }
  }, [editing, user]);

  const updateMutation = useMutation({
    mutationFn: () => {
      const trimmedEmail = email.trim();
      return mobileApi.updateMe({
        fullName: fullName.trim() || undefined,
        email: trimmedEmail || undefined,
        preferredCurrency: currency,
      });
    },
    onSuccess: async (updated) => {
      setActionError(null);
      await setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setEditing(false);
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Impossible de mettre à jour votre profil.'));
    },
  });

  const deleteBiometricMutation = useMutation({
    mutationFn: mobileApi.deleteBiometricData,
    onSuccess: async () => {
      setActionError(null);
      if (user) {
        await setUser({
          ...user,
          biometricStatus: 'NOT_ENROLLED',
          biometricConsent: false,
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['biometric-status'] });
      Alert.alert(
        'Données biométriques supprimées',
        'Votre référence biométrique locale a été supprimée conformément à notre politique de confidentialité.'
      );
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Impossible de supprimer vos données biométriques.'));
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      mobileApi.changePassword({
        currentPassword,
        newPassword,
      }),
    onSuccess: () => {
      setActionError(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setChangingPassword(false);
      Alert.alert('Sécurité mise à jour', 'Votre mot de passe a été modifié avec succès.');
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Impossible de modifier votre mot de passe.'));
    },
  });

  const handleLogout = async () => {
    if (refreshToken) {
      await mobileApi.logout(refreshToken);
    }
    queryClient.clear();
    await clearSession();
    router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.pageTitle}>Mon profil</Text>

        <View style={styles.profileHeader}>
          <Image
            source={require('../../assets/images/entrepreneur_avatar_1796282047457.jpg')}
            style={styles.avatar}
          />
          <Text style={styles.name}>{user?.fullName || 'Entrepreneur'}</Text>
          <Text style={styles.role}>Entrepreneur · {user?.phone}</Text>
        </View>

        {actionError ? <ErrorBanner message={actionError} /> : null}

        {user && !user.phoneVerified ? (
          <Card style={{ gap: 10, backgroundColor: Colors.warningSoft }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <MailCheck size={20} color={Colors.warning} />
              <Text style={styles.privacyTitle}>Vérification e-mail en attente</Text>
            </View>
            <Text style={styles.privacyDesc}>
              Confirmez votre code OTP reçu par e-mail pour activer toutes les opérations
              financières.
            </Text>
            <Button
              title="Vérifier mon e-mail (OTP)"
              onPress={() =>
                router.push({
                  pathname: '/(auth)/otp',
                  params: { phone: user.phone, email: user.email ?? '' },
                })
              }
            />
          </Card>
        ) : null}

        {editing ? (
          <Card style={{ gap: 12 }}>
            <FormField label="Nom complet" value={fullName} onChangeText={setFullName} />
            <FormField
              label="Adresse e-mail"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Devise préférée</Text>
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
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Annuler"
                variant="secondary"
                onPress={() => setEditing(false)}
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
          <Button
            title="Modifier mes informations"
            variant="secondary"
            onPress={() => setEditing(true)}
          />
        )}

        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <Pressable onPress={() => router.push('/(tabs)/projects')} style={styles.menuRow}>
            <FolderKanban size={20} color={Colors.primary} />
            <Text style={styles.menuText}>Mes projets</Text>
            <ChevronRight size={18} color={Colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/credits')}
            style={[styles.menuRow, styles.menuBorder]}
          >
            <CreditCard size={20} color={Colors.primary} />
            <Text style={styles.menuText}>Mes crédits & remboursements</Text>
            <ChevronRight size={18} color={Colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/identity/enrollment')}
            style={[styles.menuRow, styles.menuBorder]}
          >
            <ShieldCheck size={20} color={Colors.primary} />
            <Text style={styles.menuText}>Identité biométrique HALISI</Text>
            <ChevronRight size={18} color={Colors.textMuted} />
          </Pressable>
        </Card>

        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <KeyRound size={18} color={Colors.primary} />
              <Text style={styles.privacyTitle}>Mot de passe du compte</Text>
            </View>
            <Pressable onPress={() => setChangingPassword((prev) => !prev)}>
              <Text style={styles.currTextActive}>
                {changingPassword ? 'Fermer' : 'Modifier'}
              </Text>
            </Pressable>
          </View>

          {changingPassword ? (
            <View style={{ gap: 10 }}>
              <FormField
                label="Mot de passe actuel"
                secureTextEntry
                value={currentPassword}
                onChangeText={setCurrentPassword}
              />
              <FormField
                label="Nouveau mot de passe (8 car. min.)"
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
              />
              <FormField
                label="Confirmer le nouveau mot de passe"
                secureTextEntry
                value={confirmNewPassword}
                onChangeText={setConfirmNewPassword}
                error={
                  confirmNewPassword.length > 0 && newPassword !== confirmNewPassword
                    ? 'Les mots de passe ne correspondent pas.'
                    : undefined
                }
              />
              <Button
                title="Mettre à jour le mot de passe"
                loading={changePasswordMutation.isPending}
                disabled={
                  !currentPassword ||
                  newPassword.length < 8 ||
                  newPassword !== confirmNewPassword
                }
                onPress={() => changePasswordMutation.mutate()}
              />
            </View>
          ) : (
            <Text style={styles.privacyDesc}>
              Modifiez votre mot de passe à tout moment pour sécuriser votre espace entrepreneur.
            </Text>
          )}
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={styles.privacyTitle}>Confidentialité biométrique</Text>
          <Text style={styles.privacyDesc}>
            Votre signature biométrique HALISI est chiffrée côté serveur et automatiquement
            purgée après l’événement. Vous pouvez la supprimer immédiatement à tout moment.
          </Text>
          <Button
            title="Supprimer mes données biométriques"
            variant="secondary"
            loading={deleteBiometricMutation.isPending}
            onPress={() => deleteBiometricMutation.mutate()}
            iconLeft={<Trash2 size={16} color={Colors.primary} />}
          />
        </Card>

        <Button
          title="Se déconnecter"
          onPress={() => void handleLogout()}
          iconLeft={<LogOut size={18} color={Colors.white} />}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.lg, gap: 16, paddingBottom: 32 },
  pageTitle: { fontFamily: Fonts.bold, fontSize: 20, color: Colors.text, textAlign: 'center' },
  profileHeader: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 3,
    borderColor: Colors.primary,
    marginBottom: 4,
  },
  name: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.text },
  role: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted },
  label: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  currRow: { flexDirection: 'row', gap: 10 },
  currBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  currBtnActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  currText: { fontFamily: Fonts.semiBold, color: Colors.text },
  currTextActive: { color: Colors.primary },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  menuBorder: { borderTopWidth: 1, borderTopColor: Colors.border },
  menuText: { flex: 1, fontFamily: Fonts.medium, fontSize: 14, color: Colors.text },
  privacyTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  privacyDesc: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 18 },
});
