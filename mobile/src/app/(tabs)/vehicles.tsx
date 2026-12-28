import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { addVehicle, deleteVehicle, listVehicles, type Vehicle } from '@/lib/api';
import { isLikelyBhPlate, normalizePlate } from '@/lib/format';
import { tokens as t } from '@/theme/tokens';
import { Banner, Button, Input, T } from '@/theme/ui';
import { ScreenHeader } from '@/components/ScreenHeader';

export default function Vehicles() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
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

  const normalizedPreview = useMemo(() => {
    if (!plate.trim()) return '';
    return normalizePlate(plate, isForeign);
  }, [plate, isForeign]);

  const showCorrectionHint =
    !isForeign &&
    plate.trim().length > 0 &&
    isLikelyBhPlate(plate) &&
    normalizedPreview !== plate.trim().toUpperCase();

  const openModal = () => {
    setError(null);
    setPlate('');
    setLabel('');
    setIsForeign(false);
    setModalOpen(true);
  };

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
      setModalOpen(false);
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
    <View style={styles.screen}>
      <ScreenHeader
        title="Moja Vozila"
        subtitle="Upravljajte svojim vozilima"
        rightAction={
          <Pressable
            onPress={openModal}
            style={styles.addCircle}
            accessibilityLabel="Dodaj novo vozilo"
          >
            <Ionicons name="add" size={26} color="#ffffff" />
          </Pressable>
        }
      />

      <FlatList
        data={vehicles}
        keyExtractor={(v) => v.id}
        refreshing={loading}
        onRefresh={load}
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        ListHeaderComponent={error && !modalOpen ? <Banner tone="danger">{error}</Banner> : undefined}
        ListEmptyComponent={
          loading ? undefined : (
            <View style={styles.emptyBox}>
              <Ionicons name="car-outline" size={44} color="#94a3b8" />
              <Text style={styles.emptyTitle}>Nema dodanih vozila</Text>
              <Text style={styles.emptySub}>Dodajte prvo vozilo da počnete parkirati.</Text>
              <Button title="+ Dodaj novo vozilo" onPress={openModal} style={{ marginTop: 14 }} />
            </View>
          )
        }
        renderItem={({ item }) => (
          <View style={styles.vehicleCard}>
            <View style={styles.carIconWrap}>
              <Ionicons name="car" size={26} color={t.color.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.plateText}>{item.plate}</Text>
              <Text style={styles.labelText}>{item.label || 'Auto'}</Text>
            </View>
            <Pressable
              onPress={() => remove(item)}
              style={styles.iconBtn}
              accessibilityLabel={`Obriši ${item.plate}`}
            >
              <Ionicons name="trash-outline" size={20} color="#64748b" />
            </Pressable>
          </View>
        )}
      />

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Dodaj novo vozilo</Text>
                <Text style={styles.modalSub}>Unesite podatke vašeg novog vozila</Text>
              </View>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color="#64748b" />
              </Pressable>
            </View>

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
              label={isForeign ? 'Registarska oznaka (strana)' : 'Registarska oznaka'}
              value={plate}
              onChangeText={setPlate}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder={isForeign ? 'npr. ZG 1234 AB' : 'A12-A-345'}
            />

            {showCorrectionHint ? (
              <T v="xs" color={t.color.accent} style={{ marginTop: -8, marginBottom: 10 }}>
                Spremiće se kao: {normalizedPreview}
              </T>
            ) : null}

            <Input
              label="Nadimak / model vozila (nije obavezno)"
              value={label}
              onChangeText={setLabel}
              placeholder="npr. VW Passat"
            />

            <View style={styles.modalActions}>
              <Button
                title="Dodaj vozilo"
                onPress={add}
                loading={busy}
                style={{ minWidth: 150 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.color.surface },
  addCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: t.color.border,
    gap: 12,
  },
  carIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: t.color['surface-accent'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateText: { fontSize: 18, fontWeight: '700', color: t.color.text },
  labelText: { fontSize: 13, color: t.color['text-muted'], marginTop: 2 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: t.color.text, marginTop: 10 },
  emptySub: { fontSize: 14, color: t.color['text-muted'], marginTop: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 28, 48, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', color: t.color.text },
  modalSub: { fontSize: 13, color: t.color['text-muted'], marginTop: 2 },
  toggleRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  toggleBtn: {
    flex: 1,
    minHeight: 38,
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
  modalActions: {
    alignItems: 'flex-end',
    marginTop: 8,
  },
});