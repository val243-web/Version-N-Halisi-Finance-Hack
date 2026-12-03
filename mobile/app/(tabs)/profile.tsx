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
  LogOut,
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
        await setUser({ ...user, biometricStatus: 'NOT_ENROLLED' });
      }
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      Alert.alert(
        'Données biométriques supprimées',
        'Votre référence biométrique locale a été supprimée conformément à notre politique de confidentialité.'
      );
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Impossible de supprimer vos données biométriques.'));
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
