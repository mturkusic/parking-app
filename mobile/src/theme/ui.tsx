import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { tokens as t } from '@/theme/tokens';

const FAMILY: Record<number, string> = {
  500: 'Manrope_500Medium',
  600: 'Manrope_600SemiBold',
  700: 'Manrope_700Bold',
  800: 'Manrope_800ExtraBold',
};

type Variant = keyof typeof t.type;

/** Tekst po ljestvici iz tokena (xs, sm, base, lg, xl, timer). */
export function T({
  v = 'base',
  color,
  style,
  ...rest
}: TextProps & { v?: Variant; color?: string }) {
  const s = t.type[v];
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: FAMILY[s.weight],
          fontSize: s.size,
          lineHeight: s.line,
          color: color ?? t.color.text,
        },
        style,
      ]}
    />
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  style,
}: ButtonProps) {
  const off = disabled || loading;
  const height = size === 'sm' ? t.size['button-sm'] : size === 'lg' ? t.size['button-lg'] : t.size['button-md'];
  const bg =
    variant === 'primary' ? t.color.accent : variant === 'danger' ? t.color.danger : 'transparent';
  const fg =
    variant === 'primary'
      ? t.color['on-accent']
      : variant === 'danger'
        ? t.color['on-danger']
        : variant === 'secondary'
          ? t.color.accent
          : t.color['text-muted'];
  const border = variant === 'secondary' ? t.color.accent : 'transparent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { height, backgroundColor: bg, borderColor: border, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <T v="base" color={fg} style={{ fontFamily: FAMILY[700] }}>
          {title}
        </T>
      )}
    </Pressable>
  );
}

type InputProps = TextInputProps & { label: string; error?: string | null };

/** Polje s oznakom uvijek iznad (ne samo placeholder). */
export function Input({ label, error, style, ...rest }: InputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: t.space[4] }}>
      <T v="sm" color={t.color['text-muted']} style={{ marginBottom: t.space[2] }}>
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.color['text-muted']}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            borderColor: error ? t.color.danger : focused ? t.color.accent : t.color['border-input'],
            borderWidth: focused ? 2 : 1,
          },
          style,
        ]}
      />
      {error ? (
        <T v="sm" color={t.color.danger} style={{ marginTop: t.space[1] }}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type Tone = 'info' | 'warning' | 'danger' | 'success';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  info: { bg: t.color['surface-accent'], fg: t.color.text },
  warning: { bg: t.color['warning-surface'], fg: t.color.warning },
  danger: { bg: '#fde8e6', fg: t.color.danger },
  success: { bg: '#e3f4ea', fg: t.color.success },
};

/** Poruka u okviru. Uvijek ima riječ koja kaže o čemu se radi, ne samo boju. */
export function Banner({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const c = TONES[tone];
  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.banner, { backgroundColor: c.bg }]}
    >
      <T v="sm" color={c.fg}>
        {children}
      </T>
    </View>
  );
}

/** Oznaka statusa: uvijek tekst, nikad samo boja. */
export function StatusChip({ label, tone }: { label: string; tone: Tone | 'neutral' }) {
  const c = tone === 'neutral' ? { bg: t.color.surface, fg: t.color['text-muted'] } : TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: c.bg }]}>
      <T v="xs" color={c.fg}>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: t.size.touch,
    paddingHorizontal: t.space[4],
    borderRadius: t.radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    height: t.size.input,
    borderRadius: t.radius.sm,
    paddingHorizontal: t.space[4],
    backgroundColor: t.color.bg,
    color: t.color.text,
    fontFamily: FAMILY[500],
    fontSize: t.type.base.size,
  },
  card: {
    backgroundColor: t.color.bg,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.color.border,
    padding: t.space[4],
    marginBottom: t.space[3],
  },
  banner: {
    borderRadius: t.radius.sm,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[3],
    marginBottom: t.space[3],
  },
  chip: {
    alignSelf: 'flex-start',
    borderRadius: t.radius.pill,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[1],
  },
});
