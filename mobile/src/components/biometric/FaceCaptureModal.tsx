import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import { Camera, CheckCircle2, RefreshCw, ShieldAlert, X } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Fonts, Radii, Spacing } from '../../theme/tokens';
import { Button } from '../ui/Primitives';

interface FaceCaptureModalProps {
  visible: boolean;
  mode: 'enroll' | 'verify';
  requireConsent?: boolean;
  busy?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmitCapture: (payload: { imageBase64Jpeg: string; consentAccepted: boolean }) => Promise<void>;
}

/**
 * Capture faciale native pour HALISI Finance API v1.0
 * - Utilise la caméra frontale via expo-camera
 * - Convertit strictement en JPEG standard Base64 (width 640px, compress 0.82)
 * - Aucun préfixe data:image/jpeg;base64, envoyé au backend
 * - Consentement explicite obligatoire avant capture en mode enrôlement
 */
export const FaceCaptureModal: React.FC<FaceCaptureModalProps> = ({
  visible,
  mode,
  requireConsent = false,
  busy = false,
  errorMessage,
  onClose,
  onSubmitCapture,
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(!requireConsent);
  const [capturing, setCapturing] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [base64Jpeg, setBase64Jpeg] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleCapture = async () => {
    if (requireConsent && !consentAccepted) {
      setLocalError('Veuillez accepter le consentement biométrique avant la capture.');
      return;
    }
    if (!cameraRef.current) return;

    try {
      setLocalError(null);
      setCapturing(true);
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });

      if (!photo?.uri) {
        setLocalError('Impossible de capturer la photo. Réessayez.');
        return;
      }

      // Redimensionnement strict <= 640px & conversion JPEG Base64 standard pour HALISI
      const manipulated = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: 640 } }],
        {
          compress: 0.82,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        }
      );

      if (!manipulated.base64) {
        setLocalError('Encodage JPEG impossible. Veuillez reprendre la photo.');
        return;
      }

      const cleanBase64 = manipulated.base64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      if (cleanBase64.length > 8_000_000) {
        setLocalError("L'image dépasse la taille maximale autorisée par HALISI. Réessayez.");
        return;
      }

      setPreviewUri(manipulated.uri);
      setBase64Jpeg(cleanBase64);
    } catch {
      setLocalError('Erreur caméra lors de la capture. Vérifiez l’éclairage et réessayez.');
    } finally {
      setCapturing(false);
    }
  };

  const handleResetCapture = () => {
    setPreviewUri(null);
    setBase64Jpeg(null);
    setLocalError(null);
  };

  const handleConfirm = async () => {
    if (!base64Jpeg) return;
    await onSubmitCapture({
      imageBase64Jpeg: base64Jpeg,
      consentAccepted: requireConsent ? consentAccepted : true,
    });
  };

  const displayError = errorMessage || localError;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>
            {mode === 'enroll' ? 'Inscription biométrique HALISI' : 'Vérification faciale HALISI'}
          </Text>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Fermer">
            <X size={22} color={Colors.text} />
          </Pressable>
        </View>

        {!permission ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : !permission.granted ? (
          <View style={styles.centerBox}>
            <ShieldAlert size={44} color={Colors.warning} />
            <Text style={styles.permTitle}>Accès à la caméra requis</Text>
            <Text style={styles.permDesc}>
              HALISI exige une capture directe de votre visage bien éclairé et centré. Aucune image
              de galerie n’est envoyée sans votre accord.
            </Text>
            <Button title="Autoriser la caméra" onPress={() => void requestPermission()} />
            {permission.canAskAgain === false ? (
              <Button
                title="Ouvrir les paramètres"
                variant="secondary"
                onPress={() => void Linking.openSettings()}
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.body}>
            {requireConsent ? (
              <Pressable
                onPress={() => setConsentAccepted((prev) => !prev)}
                style={[styles.consentBox, consentAccepted && styles.consentBoxActive]}
              >
                <View style={[styles.checkbox, consentAccepted && styles.checkboxChecked]}>
                  {consentAccepted ? <CheckCircle2 size={16} color={Colors.white} /> : null}
                </View>
                <Text style={styles.consentText}>
                  J’accepte le traitement sécurisé de ma photo faciale par HALISI pour la
                  vérification de mon identité dans le cadre de FoundCredit.
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.cameraFrame}>
              {previewUri ? (
                <Image source={{ uri: previewUri }} style={styles.camera} resizeMode="cover" />
              ) : (
                <CameraView
                  ref={cameraRef}
                  style={styles.camera}
                  facing="front"
                />
              )}
              <View pointerEvents="none" style={styles.ovalGuide} />
            </View>

            <Text style={styles.guidanceText}>
              Placez un seul visage bien éclairé au centre du cadre, sans lunettes de soleil.
            </Text>

            {displayError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{displayError}</Text>
              </View>
            ) : null}

            <View style={styles.actions}>
              {!previewUri ? (
                <Button
                  title={capturing ? 'Capture en cours...' : 'Prendre la photo'}
                  loading={capturing}
                  disabled={requireConsent && !consentAccepted}
                  onPress={() => void handleCapture()}
                  iconLeft={<Camera size={18} color={Colors.white} />}
                />
              ) : (
                <View style={styles.confirmActions}>
                  <Button
                    title="Reprendre"
                    variant="secondary"
                    disabled={busy}
                    onPress={handleResetCapture}
                    iconLeft={<RefreshCw size={16} color={Colors.primary} />}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title={mode === 'enroll' ? 'Valider l’inscription' : 'Vérifier avec HALISI'}
                    loading={busy}
                    onPress={() => void handleConfirm()}
                    style={{ flex: 1.3 }}
                  />
                </View>
              )}
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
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
  headerTitle: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: Colors.text,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    flex: 1,
    padding: Spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  permTitle: {
    fontFamily: Fonts.bold,
    fontSize: 18,
    color: Colors.text,
    textAlign: 'center',
  },
  permDesc: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  body: {
    flex: 1,
    padding: Spacing.lg,
    gap: 14,
  },
  consentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    padding: 12,
  },
  consentBoxActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySoft,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: Colors.primary,
  },
  consentText: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.text,
    lineHeight: 17,
  },
  cameraFrame: {
    flex: 1,
    minHeight: 280,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: {
    width: '100%',
    height: '100%',
  },
  ovalGuide: {
    position: 'absolute',
    width: 210,
    height: 265,
    borderRadius: 130,
    borderWidth: 2.5,
    borderColor: Colors.white,
    borderStyle: 'dashed',
  },
  guidanceText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: Radii.md,
    padding: 12,
  },
  errorBannerText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.danger,
    textAlign: 'center',
  },
  actions: {
    paddingBottom: Spacing.sm,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
  },
});
