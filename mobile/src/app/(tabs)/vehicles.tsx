import { useCallback, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { addVehicle, deleteVehicle, listVehicles, type Vehicle } from '@/lib/api';
import { tokens as t } from '@/theme/tokens';
import { Banner, Button, Card, Input, T } from '@/theme/ui';

export default function Vehicles() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [plate, setPlate] = useState('');
  const [label, setLabel] = useState('');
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

  const add = async () => {
    setError(null);
    const cleanPlate = plate.trim().toUpperCase();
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
            <Input
              label="Registarska tablica"
              value={plate}
              onChangeText={setPlate}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="npr. A12-B-345"
            />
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
}cd C:\Users\turke\Desktop\parking-app\mobile
git add .
git commit -m "Normalizacija tablica, refresh i ispravka kodiranja u vehicles"
git push