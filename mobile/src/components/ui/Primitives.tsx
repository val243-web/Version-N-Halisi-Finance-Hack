import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors, Fonts, Radii, Spacing } from '../../theme/tokens';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  iconRight?: React.ReactNode;
  iconLeft?: React.ReactNode;
  style?: ViewStyle;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  iconRight,
  iconLeft,
  style,
}) => {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.buttonBase,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'ghost' && styles.buttonGhost,
        variant === 'danger' && styles.buttonDanger,
        pressed && !isDisabled && styles.buttonPressed,
        isDisabled && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === 'secondary' || variant === 'ghost' ? Colors.primary : Colors.white}
        />
      ) : (
        <View style={styles.buttonInner}>
          {iconLeft}
          <Text
            style={[
              styles.buttonText,
              variant === 'secondary' && styles.buttonTextSecondary,
              variant === 'ghost' && styles.buttonTextGhost,
            ]}
          >
            {title}
          </Text>
          {iconRight}
        </View>
      )}
    </Pressable>
  );
};

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
}

export const Card: React.FC<CardProps> = ({ children, onPress, style }) => {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
};

interface FormFieldProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  error,
  helperText,
  style,
  ...rest
}) => (
  <View style={styles.fieldGroup}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      placeholderTextColor="#9CA3AF"
      style={[
        styles.input,
        rest.multiline && styles.inputMultiline,
        error ? styles.inputError : null,
        style,
      ]}
      {...rest}
    />
    {error ? <Text style={styles.errorText}>{error}</Text> : null}
    {!error && helperText ? <Text style={styles.helperText}>{helperText}</Text> : null}
  </View>
);

export const StepIndicator: React.FC<{ currentStep: number; totalSteps: number }> = ({
  currentStep,
  totalSteps,
}) => (
  <View style={styles.stepperRow}>
    {Array.from({ length: totalSteps }).map((_, idx) => {
      const stepNum = idx + 1;
      const active = stepNum === currentStep;
      const done = stepNum < currentStep;
      return (
        <React.Fragment key={stepNum}>
          <View
            style={[
              styles.stepDot,
              active && styles.stepDotActive,
              done && styles.stepDotDone,
            ]}
          >
            <Text style={[styles.stepNum, (active || done) && styles.stepNumActive]}>
              {stepNum}
            </Text>
          </View>
          {stepNum < totalSteps ? (
            <View style={[styles.stepLine, done && styles.stepLineDone]} />
          ) : null}
        </React.Fragment>
      );
    })}
  </View>
);

export const AmountStepper: React.FC<{
  label: string;
  value: number;
  step?: number;
  min?: number;
  currencyLabel?: string;
  onChange: (next: number) => void;
}> = ({ label, value, step = 50, min = 50, currencyLabel = '$', onChange }) => (
  <View style={styles.fieldGroup}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <View style={styles.amountBox}>
      <Text style={styles.amountText}>
        {value.toLocaleString('fr-FR')} {currencyLabel}
      </Text>
      <View style={styles.amountControls}>
        <Pressable
          onPress={() => onChange(Math.max(min, value - step))}
          style={styles.amountBtn}
          accessibilityLabel="Diminuer le montant"
        >
          <Text style={styles.amountBtnText}>−</Text>
        </Pressable>
        <Pressable
          onPress={() => onChange(value + step)}
          style={[styles.amountBtn, styles.amountBtnPlus]}
          accessibilityLabel="Augmenter le montant"
        >
          <Text style={[styles.amountBtnText, styles.amountBtnPlusText]}>+</Text>
        </Pressable>
      </View>
    </View>
  </View>
);

export const ErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}> = ({ message, onRetry, retryLabel = 'Réessayer' }) => (
  <View style={styles.errorBannerBox}>
    <Text style={styles.errorBannerText}>{message}</Text>
    {onRetry ? (
      <Pressable onPress={onRetry} style={styles.errorRetryBtn}>
        <Text style={styles.errorRetryText}>{retryLabel}</Text>
      </Pressable>
    ) : null}
  </View>
);

export const RepaymentRing: React.FC<{
  paid: number;
  total: number;
}> = ({ paid, total }) => {
  const size = 148;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, Math.max(0, paid / total)) : 0;
  const dashOffset = circumference * (1 - ratio);

  return (
    <View style={styles.ringWrap}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={Colors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={Colors.success}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          fill="none"
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringValue}>
          {paid}/{total}
        </Text>
        <Text style={styles.ringLabel}>mois</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  buttonBase: {
    minHeight: 50,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: Colors.primary,
  },
  buttonSecondary: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  buttonGhost: {
    backgroundColor: 'transparent',
  },
  buttonDanger: {
    backgroundColor: Colors.danger,
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  buttonText: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: Colors.white,
  },
  buttonTextSecondary: {
    color: Colors.primary,
  },
  buttonTextGhost: {
    color: Colors.primary,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
  },
  cardPressed: {
    backgroundColor: '#FCFCFD',
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.text,
  },
  input: {
    minHeight: 48,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: Colors.text,
  },
  inputMultiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  inputError: {
    borderColor: Colors.danger,
  },
  errorText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.danger,
  },
  helperText: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textMuted,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  stepDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    backgroundColor: Colors.primary,
  },
  stepDotDone: {
    backgroundColor: Colors.success,
  },
  stepNum: {
    fontFamily: Fonts.bold,
    fontSize: 13,
    color: Colors.textMuted,
  },
  stepNumActive: {
    color: Colors.white,
  },
  stepLine: {
    width: 48,
    height: 3,
    backgroundColor: Colors.border,
  },
  stepLineDone: {
    backgroundColor: Colors.success,
  },
  amountBox: {
    minHeight: 52,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  amountText: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: Colors.text,
  },
  amountControls: {
    flexDirection: 'row',
    gap: 8,
  },
  amountBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBtnPlus: {
    backgroundColor: Colors.primary,
  },
  amountBtnText: {
    fontFamily: Fonts.bold,
    fontSize: 18,
    color: Colors.primary,
  },
  amountBtnPlusText: {
    color: Colors.white,
  },
  ringWrap: {
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
  },
  ringValue: {
    fontFamily: Fonts.bold,
    fontSize: 22,
    color: Colors.text,
  },
  ringLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textMuted,
  },
  errorBannerBox: {
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: Radii.md,
    padding: 12,
    gap: 8,
  },
  errorBannerText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.danger,
    lineHeight: 18,
  },
  errorRetryBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.danger,
  },
  errorRetryText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: Colors.danger,
  },
});
