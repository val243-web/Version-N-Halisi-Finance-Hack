import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Colors, Fonts } from '../../theme/tokens';

interface FoundCreditLogoProps {
  variant?: 'bordeaux' | 'white';
  size?: 'sm' | 'lg';
}

export const FoundCreditLogo: React.FC<FoundCreditLogoProps> = ({
  variant = 'bordeaux',
  size = 'sm',
}) => {
  const iconColor = variant === 'white' ? Colors.white : Colors.primary;
  const textColor = variant === 'white' ? Colors.white : Colors.primary;
  const iconSize = size === 'lg' ? 48 : 30;
  const fontSize = size === 'lg' ? 28 : 19;

  return (
    <View style={[styles.container, size === 'lg' && styles.vertical]}>
      <Svg width={iconSize} height={iconSize} viewBox="0 0 40 40" fill="none">
        <Rect x="6" y="25" width="6" height="10" rx="2" fill={iconColor} />
        <Rect x="16" y="19" width="6" height="16" rx="2" fill={iconColor} />
        <Rect x="26" y="12" width="6" height="23" rx="2" fill={iconColor} />
        <Path
          d="M5 18C12 15 20 11 31 5M31 5H24M31 5V12"
          stroke={iconColor}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <Text style={[styles.brandText, { color: textColor, fontSize }]}>FoundCredit</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vertical: {
    flexDirection: 'column',
    gap: 6,
  },
  brandText: {
    fontFamily: Fonts.bold,
    letterSpacing: -0.4,
  },
});
