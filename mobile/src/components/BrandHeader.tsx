import { Image, StyleSheet, Text, View } from 'react-native';

type BrandHeaderProps = {
  size?: 'sm' | 'lg';
  subtitle?: string;
};

export function BrandHeader({ size = 'sm', subtitle }: BrandHeaderProps) {
  const isLarge = size === 'lg';
  return (
    <View style={[styles.container, isLarge ? styles.containerLg : styles.containerSm]}>
      <Image
        source={require('../../assets/logo.png')}
        style={isLarge ? styles.logoLg : styles.logoSm}
        resizeMode="contain"
      />
      {subtitle ? (
        <Text style={isLarge ? styles.subtitleLg : styles.subtitleSm}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  containerLg: {
    flexDirection: 'column',
    gap: 6,
    marginBottom: 20,
    width: '100%',
  },
  containerSm: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    width: '100%',
  },
  logoLg: {
    width: 260,
    height: 88,
  },
  logoSm: {
    width: 145,
    height: 44,
  },
  subtitleLg: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0b2a5b',
    textAlign: 'center',
  },
  subtitleSm: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
});