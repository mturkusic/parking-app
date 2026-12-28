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
      <View style={isLarge ? styles.textCenter : styles.textLeft}>
        <Text style={isLarge ? styles.titleLg : styles.titleSm}>
          JKP „Saobraćaj i komunikacije-Tuzla“
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  containerLg: {
    flexDirection: 'column',
    gap: 10,
    marginBottom: 20,
  },
  containerSm: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  logoLg: {
    width: 88,
    height: 88,
    borderRadius: 20,
  },
  logoSm: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  textCenter: {
    alignItems: 'center',
  },
  textLeft: {
    flex: 1,
    justifyContent: 'center',
  },
  titleLg: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0b2a5b',
    textAlign: 'center',
  },
  titleSm: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0b2a5b',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
  },
});
