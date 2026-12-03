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

const MAX_BASE64_CHARS = 8_000_000;
const MAX_IMAGE_BYTES = 1_048_576; // 1 Mo

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/**
 * Capture faciale native pour HALISI Finance API v1.0
 * - Recadrage carré centré (photo.width x photo.height) puis redimensionnement 640x640
 * - Encodage JPEG (compress 0.80, puis 0.70 si > 1 Mo)
 * - Base64 brut sans préfixe data:, vérification préfixe JPEG /9j/, <= 8 000 000 caractères
 * - Consentement explicite obligatoire en mode enroll avec date affichée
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

  const todayFormatted = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const handleCapture = async () => {
    if (requireConsent && !consentAccepted) {
      setLocalError('Veuillez cocher la case de consentement biométrique avant la capture.');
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

      if (!photo?.uri || !photo.width || !photo.height) {
        setLocalError('Impossible de capturer la photo. Reprenez la photo.');
        return;
      }

      // Recadrage carré centré puis redimensionnement strict à 640x640 px
      const side = Math.min(photo.width, photo.height);
      const originX = Math.max(0, Math.floor((photo.width - side) / 2));
      const originY = Math.max(0, Math.floor((photo.height - side) / 2));

      const actions: ImageManipulator.Action[] = [
        { crop: { originX, originY, width: side, height: side } },
        { resize: { width: 640, height: 640 } },
      ];

      let manipulated = await ImageManipulator.manipulateAsync(photo.uri, actions, {
        compress: 0.8,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });

      let cleanBase64 = (manipulated.base64 ?? '').replace(
        /^data:image\/[a-zA-Z0-9.+-]+;base64,/,
        ''
      );

      // Recompresser à 0.70 si l'image dépasse 1 Mo
      if (cleanBase64 && estimateBase64Bytes(cleanBase64) > MAX_IMAGE_BYTES) {
        manipulated = await ImageManipulator.manipulateAsync(photo.uri, actions, {
          compress: 0.7,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        });
        cleanBase64 = (manipulated.base64 ?? '').replace(
          /^data:image\/[a-zA-Z0-9.+-]+;base64,/,
          ''
        );
      }

      if (!cleanBase64 || !cleanBase64.startsWith('/9j/')) {
        setLocalError("Le format JPEG de l'image capturée est invalide. Reprenez la photo.");
        return;
      }

      if (
        cleanBase64.length > MAX_BASE64_CHARS ||
        estimateBase64Bytes(cleanBase64) > MAX_IMAGE_BYTES
      ) {
        setLocalError("L'image dépasse la taille maximale autorisée (1 Mo). Reprenez la photo.");
        return;
      }

      setPreviewUri(manipulated.uri);
      setBase64Jpeg(cleanBase64);
    } catch {
      setLocalError('Erreur caméra lors de la capture. Vérifiez l’éclairage et reprenez la photo.');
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
    if (requireConsent && !consentAccepted) {
      setLocalError('Le consentement biométrique explicite est obligatoire.');
      return;
    }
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
              Un seul visage, de face, bien éclairé et centré. Retirez lunettes de soleil et
              chapeau.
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
                  J’accepte explicitement le traitement de ma photo faciale par HALISI pour vérifier
                  mon identité sur FoundCredit (date d’acceptation enregistrée : {todayFormatted}).
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.cameraFrame}>
              {previewUri ? (
                <Image source={{ uri: previewUri }} style={styles.camera} resizeMode="cover" />
              ) : (
                <CameraView ref={cameraRef} style={styles.camera} facing="front" />
              )}
              <View pointerEvents="none" style={styles.squareGuide}>
                <View style={styles.ovalGuide} />
              </View>
            </View>

            <Text style={styles.guidanceText}>
              Un seul visage, de face, bien éclairé et centré. Retirez lunettes de soleil et
              chapeau.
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
                    title="Reprendre la photo"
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
                    style={{ flex: 1.2 }}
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
  headerTitle: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.text },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  centerBox: { flex: 1, padding: Spacing.xxl, alignItems: 'center', justifyContent: 'center', gap: 14 },
  permTitle: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.text, textAlign: 'center' },
  permDesc: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  body: { flex: 1, padding: Spacing.lg, gap: 12 },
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
  consentBoxActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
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
  checkboxChecked: { backgroundColor: Colors.primary },
  consentText: { flex: 1, fontFamily: Fonts.regular, fontSize: 12, color: Colors.text, lineHeight: 17 },
  cameraFrame: {
    width: '100%',
    aspectRatio: 1,
    maxHeight: 340,
    alignSelf: 'center',
    borderRadius: Radii.xl,
    overflow: 'hidden',
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: { width: '100%', height: '100%' },
  squareGuide: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: Radii.xl,
  },
  ovalGuide: {
    width: 195,
    height: 235,
    borderRadius: 120,
    borderWidth: 2.5,
    borderColor: Colors.white,
    borderStyle: 'dashed',
  },
  guidanceText: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
  errorBanner: {
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: Radii.md,
    padding: 12,
  },
  errorBannerText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.danger, textAlign: 'center' },
  actions: { paddingBottom: Spacing.sm },
  confirmActions: { flexDirection: 'row', gap: 10 },
});
