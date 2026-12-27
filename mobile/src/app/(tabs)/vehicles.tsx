import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { addVehicle, deleteVehicle, listVehicles, type Vehicle } from '@/lib/api';
import { isLikelyBhPlate, normalizePlate } from '@/lib/format';
import { tokens as t } from '@/theme/tokens';
import { Banner, Button, Card, Input, T } from '@/theme/ui';

export default function Vehicles() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [plate, setPlate] = useState('');
  const [label, setLabel] = useState('');
  const [isForeign, setIsForeign] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setVehicles(await listVehicles());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Greška.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Pregled kako će tablica biti spremljena u bazu
  const normalizedPreview = useMemo(() => {
    if (!plate.trim()) return '';
    return normalizePlate(plate, isForeign);
  }, [plate, isForeign]);

  const showCorrectionHint =
    !isForeign &&
    plate.trim().length > 0 &&
    isLikelyBhPlate(plate) &&
    normalizedPreview !== plate.trim().toUpperCase();

  const add = async () => {
    setError(null);
    const cleanPlate = normalizePlate(plate, isForeign);
    const cleanLabel = label.trim();
    if (cleanPlate.length < 3) return setError('Upiši registarsku tablicu.');
    setBusy(true);
    try {
      await addVehicle(cleanPlate, cleanLabel);
      setPlate('');
      setLabel('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Greška.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (v: Vehicle) => {
    Alert.alert('Obrisati vozilo?', `Tablica ${v.plate} će biti uklonjena.`, [
      { text: 'Odustani', style: 'cancel' },
      {
        text: 'Obriši',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteVehicle(v.id);
            await load();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Greška.');
          }
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: t.color.surface }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <FlatList
        data={vehicles}
        keyExtractor={(v) => v.id}
        refreshing={loading}
        onRefresh={load}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: t.space[4] }}
        ListHeaderComponent={
          <Card>
            <T v="lg" style={{ marginBottom: t.space[3] }}>
              Dodaj vozilo
            </T>
            {error ? <Banner tone="danger">{error}</Banner> : null}

            <View style={styles.toggleRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: !isForeign }}
                onPress={() => setIsForeign(false)}
                style={[styles.toggleBtn, !isForeign && styles.toggleOn]}
              >
                <T v="sm" style={{ fontFamily: 'Manrope_700Bold' }}>
                  BiH tablica
                </T>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isForeign }}
                onPress={() => setIsForeign(true)}
                style={[styles.toggleBtn, isForeign && styles.toggleOn]}
              >
                <T v="sm" style={{ fontFamily: 'Manrope_700Bold' }}>
                  Strana tablica
                </T>
              </Pressable>
            </View>

            <Input
              label={isForeign ? 'Registarska tablica (strana)' : 'Registarska tablica (BiH)'}
              value={plate}
              onChangeText={setPlate}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder={isForeign ? 'npr. ZG 1234 AB' : 'npr. A12-O-345'}
            />

            {showCorrectionHint ? (
              <T v="xs" color={t.color.accent} style={{ marginTop: -t.space[2], marginBottom: t.space[3] }}>
                Spremiće se kao: {normalizedPreview}
              </T>
            ) : null}

            <Input
              label="Naziv (nije obavezno)"
              value={label}
              onChangeText={setLabel}
              placeholder="npr. Golf"
            />
            <Button title="Dodaj vozilo" onPress={add} loading={busy} />
          </Card>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <T v="base" color={t.color['text-muted']} style={{ textAlign: 'center', marginTop: t.space[6] }}>
              Dodaj prvo vozilo da počneš parkirati.
            </T>
          )
        }
        renderItem={({ item }) => (
          <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, marginRight: t.space[3] }}>
              <T v="lg">{item.plate}</T>
              {item.label ? (
                <T v="sm" color={t.color['text-muted']}>
                  {item.label}
                </T>
              ) : null}
            </View>
            <Button title="Obriši" variant="ghost" size="sm" onPress={() => remove(item)} />
          </Card>
        )}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    gap: t.space[2],
    marginBottom: t.space[3],
  },
  toggleBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: t.radius.md,
    borderWidth: 2,
    borderColor: t.color.border,
    backgroundColor: t.color.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleOn: {
    borderColor: t.color.accent,
    backgroundColor: t.color['surface-accent'],
  },
});