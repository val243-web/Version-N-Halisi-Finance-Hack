import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, CheckCircle2, ShieldCheck, Trash2 } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FaceCaptureModal } from '../../src/components/biometric/FaceCaptureModal';
import { Button, Card, ErrorBanner } from '../../src/components/ui/Primitives';
import { ApiClientError, mobileApi } from '../../src/services/api';
import { useAuthStore } from '../../src/store/authStore';
import { Colors, Fonts, Radii, Spacing } from '../../src/theme/tokens';
import { getErrorMessage } from '../../src/utils/errors';
import { formatDateFr } from '../../src/utils/format';

export default function IdentityEnrollmentScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, setUser } = useAuthStore();
  const [modalVisible, setModalVisible] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const { data: status, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['biometric-status'],
    queryFn: mobileApi.getBiometricStatus,
  });

  const enrollMutation = useMutation({
    mutationFn: (payload: { imageBase64Jpeg: string; consentAccepted: boolean }) =>
      mobileApi.enrollBiometric({
        consentAccepted: payload.consentAccepted,
        image: payload.imageBase64Jpeg,
      }),
    onSuccess: async () => {
      setCaptureError(null);
      setModalVisible(false);
      if (user) {
        await setUser({ ...user, biometricConsent: true, biometricStatus: 'ENROLLED' });
      }
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setCaptureError(
        err instanceof ApiClientError
          ? err.message
          : "Échec lors de l'enrôlement biométrique. Veuillez réessayer."
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: mobileApi.deleteBiometricData,
    onSuccess: async () => {
      setPageError(null);
      if (user) {
        await setUser({ ...user, biometricStatus: 'NOT_ENROLLED' });
      }
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setPageError(getErrorMessage(err, 'Impossible de supprimer vos données biométriques.'));
    },
  });

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Vérification d’identité</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {isError ? (
          <ErrorBanner
            message={getErrorMessage(error, 'Impossible de vérifier votre statut biométrique.')}
            onRetry={() => void refetch()}
          />
        ) : null}
        {pageError ? <ErrorBanner message={pageError} /> : null}
        {isLoading ? (
          <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 32 }} />
        ) : (
          <>
            <Card style={styles.statusCard}>
              <View style={[styles.iconCircle, status?.enrolled && styles.iconCircleSuccess]}>
                {status?.enrolled ? (
                  <CheckCircle2 size={34} color={Colors.success} />
                ) : (
                  <ShieldCheck size={34} color={Colors.primary} />
                )}
              </View>
              <Text style={styles.statusTitle}>
                {status?.enrolled
                  ? 'Identité biométrique enregistrée'
                  : 'Enrôlement biométrique HALISI requis'}
              </Text>
              <Text style={styles.statusDesc}>
                {status?.enrolled
                  ? `Votre visage est associé de façon sécurisée à votre compte FoundCredit (conservation jusqu'au ${formatDateFr(status.retentionExpiresAt)}).`
                  : "Prenez une photo nette de votre visage face à la caméra. Cette référence servira à sécuriser chaque demande de crédit."}
              </Text>

              {status?.enrolled && status.identifier ? (
                <View style={styles.idPill}>
                  <Text style={styles.idPillText}>Identifiant HALISI : {status.identifier}</Text>
                </View>
              ) : null}
            </Card>

            <Card style={{ gap: 8 }}>
              <Text style={styles.infoHeading}>Protection de vos données</Text>
              <Text style={styles.infoBody}>
                • Capture en direct au format JPEG compressé uniquement.{'\n'}
                • Votre signature biométrique HALISI est chiffrée sur le serveur et n’est jamais
                exposée publiquement.{'\n'}
                • Suppression automatique programmée après l’événement ou immédiatement sur votre
                demande.
              </Text>
            </Card>

            <Button
              title={status?.enrolled ? 'Mettre à jour ma photo faciale' : 'Enregistrer mon visage avec HALISI'}
              onPress={() => {
                setCaptureError(null);
                setModalVisible(true);
              }}
              iconLeft={<Camera size={18} color={Colors.white} />}
            />

            {status?.enrolled ? (
              <>
                <Button
                  title="Faire une demande de crédit"
                  variant="secondary"
                  onPress={() => router.push('/credit-requests/new')}
                />
                <Button
                  title="Supprimer mes données biométriques"
                  variant="ghost"
                  loading={deleteMutation.isPending}
                  onPress={() => deleteMutation.mutate()}
                  iconLeft={<Trash2 size={16} color={Colors.primary} />}
                />
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <FaceCaptureModal
        visible={modalVisible}
        mode="enroll"
        requireConsent
        busy={enrollMutation.isPending}
        errorMessage={captureError}
        onClose={() => setModalVisible(false)}
        onSubmitCapture={async (payload) => {
          await enrollMutation.mutateAsync(payload);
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
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  scroll: { padding: Spacing.lg, gap: 16 },
  statusCard: { alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleSuccess: { backgroundColor: Colors.successSoft },
  statusTitle: { fontFamily: Fonts.bold, fontSize: 17, color: Colors.text, textAlign: 'center' },
  statusDesc: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  idPill: {
    backgroundColor: Colors.background,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  idPillText: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.textMuted },
  infoHeading: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  infoBody: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, lineHeight: 19 },
});
