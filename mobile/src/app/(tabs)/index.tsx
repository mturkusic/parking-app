import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import MapView, { Marker, Polygon } from 'react-native-maps';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import {
  listVehicles,
  listZones,
  locateParkingLot,
  locateZone,
  newIdempotencyKey,
  startSession,
  type ParkingLotMatch,
  type Vehicle,
  type Zone,
} from '@/lib/api';
import { formatMoney, polygonsOf } from '@/lib/format';
import { tokens as t } from '@/theme/tokens';
import { Banner, Button, T } from '@/theme/ui';

// Početni prikaz (Tuzla), dok se ne učitaju zone ili lokacija
const DEFAULT_REGION = { latitude: 44.5384, longitude: 18.6736, latitudeDelta: 0.02, longitudeDelta: 0.02 };

// Zona se prepoznaje po oznaci (slovo) i obliku obruba, ne samo po boji.
const COLORS = [t.zone.a, t.zone.b, t.zone.c, t.zone.d];
const DASHES: (number[] | undefined)[] = [undefined, [14, 8], [2, 8], [16, 6, 2, 6]];
const styleIndex = (code: string) => (((code.toUpperCase().charCodeAt(0) - 65) % 4) + 4) % 4;

type LocStatus = 'unknown' | 'granted' | 'denied' | 'failed';

export default function MapScreen() {
  const { height } = useWindowDimensions();
  const mapRef = useRef<MapView>(null);
  const movedToZone = useRef(false);

  const [zones, setZones] = useState<Zone[]>([]);
  const [zonesLoaded, setZonesLoaded] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tariffId, setTariffId] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [loc, setLoc] = useState<LocStatus>('unknown');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [track, setTrack] = useState(true);
  const keyRef = useRef(newIdempotencyKey());
  const [lot, setLot] = useState<ParkingLotMatch | null>(null);

  const zone = useMemo(() => zones.find((z) => z.id === selectedId) ?? null, [zones, selectedId]);
  const tariff = zone?.tariffs.find((x) => x.id === tariffId) ?? null;

  const focusOn = useCallback((lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    mapRef.current?.animateToRegion(
      { latitude: lat, longitude: lng, latitudeDelta: 0.008, longitudeDelta: 0.008 },
      400,
    );
  }, []);

  // Učitavanje zona i vozila svaki put kad se otvori ovaj tab
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        try {
          const [z, v] = await Promise.all([listZones(), listVehicles()]);
          if (!alive) return;
          setZones(z);
          setVehicles(v);
          setError(null);
        } catch (e) {
          if (alive) setError(e instanceof Error ? e.message : 'Greška.');
        } finally {
          if (alive) setZonesLoaded(true);
        }
      })();
      return () => {
        alive = false;
      };
    }, []),
  );

  // Lokacija: prvo traži najbliže parkiralište, pa zonu ako parkiralište nije nađeno
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') {
          if (!cancelled) setLoc('denied');
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        setLoc('granted');
        movedToZone.current = true;
        focusOn(pos.coords.latitude, pos.coords.longitude);
        const match = await locateParkingLot(pos.coords.latitude, pos.coords.longitude);
        if (match && !cancelled) {
          setLot(match);
          setSelectedId(match.zone_id);
        } else {
          const zid = await locateZone(pos.coords.latitude, pos.coords.longitude);
          if (zid && !cancelled) setSelectedId(zid);
        }
      } catch {
        if (!cancelled) setLoc('failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [focusOn]);

  // Ako lokacija nije dostupna, pokaži prvu zonu koja ima validne koordinate
  useEffect(() => {
    const firstWithCoords = zones.find(
      (z) => z.center_lat != null && z.center_lng != null && Number.isFinite(z.center_lat) && Number.isFinite(z.center_lng),
    );
    if (firstWithCoords && !movedToZone.current && loc !== 'unknown') {
      movedToZone.current = true;
      focusOn(firstWithCoords.center_lat, firstWithCoords.center_lng);
    }
  }, [zones, loc, focusOn]);

  // Kad se zona promijeni, izaberi prvu tarifu
  useEffect(() => {
    setTariffId(zone?.tariffs[0]?.id ?? null);
  }, [zone]);

  // Izaberi prvo vozilo dok korisnik ne izabere drugo
  useEffect(() => {
    setVehicleId((cur) => (cur && vehicles.some((v) => v.id === cur) ? cur : (vehicles[0]?.id ?? null)));
  }, [vehicles]);

  // Novi izbor = novi zahtjev (novi ključ). Ponovni pokušaj istog izbora koristi isti ključ.
  useEffect(() => {
    keyRef.current = newIdempotencyKey();
  }, [vehicleId, tariffId]);

  // Oznake na karti se prvo iscrtaju, pa se prestaju pratiti (štedi bateriju)
  useEffect(() => {
    setTrack(true);
    const id = setTimeout(() => setTrack(false), 1200);
    return () => clearTimeout(id);
  }, [zones, selectedId]);

  const select = (id: string) => {
    setSelectedId(id);
    setError(null);
  };

  const pay = async () => {
    if (!vehicleId || !tariffId) return;
    setPaying(true);
    setError(null);
    try {
      await startSession(
        vehicleId,
        tariffId,
        keyRef.current,
        lot && lot.zone_id === zone?.id ? lot.lot_id : null,
      );
      keyRef.current = newIdempotencyKey();
      setSelectedId(null);
      router.navigate('/sessions');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Plaćanje nije uspjelo. Nije ti ništa naplaćeno.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={DEFAULT_REGION}
        showsUserLocation={loc === 'granted'}
        toolbarEnabled={false}
      >
        {zones.flatMap((z) => {
          const i = styleIndex(z.code);
          const color = COLORS[i];
          const sel = z.id === selectedId;
          return polygonsOf(z.geojson)
            .filter((ring) => ring.length >= 3)
            .map((ring, n) => (
              <Polygon
                key={`${z.id}-${n}`}
                coordinates={ring}
                fillColor={`${color}${sel ? '55' : '33'}`}
                strokeColor={color}
                strokeWidth={sel ? 4 : 2}
                lineDashPattern={DASHES[i]}
                tappable
                onPress={() => select(z.id)}
              />
            ));
        })}
        {zones
          .filter(
            (z) =>
              z.center_lat != null &&
              z.center_lng != null &&
              Number.isFinite(z.center_lat) &&
              Number.isFinite(z.center_lng),
          )
          .map((z) => (
            <Marker
              key={`m-${z.id}`}
              coordinate={{ latitude: z.center_lat, longitude: z.center_lng }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={track}
              title={`Zona ${z.code}, ${z.city}`}
              onPress={() => select(z.id)}
            >
              <View style={[styles.badge, { borderColor: COLORS[styleIndex(z.code)] }]}>
                <T v="lg">{z.code}</T>
              </View>
            </Marker>
          ))}
      </MapView>

      <View style={styles.top} pointerEvents="box-none">
        {loc === 'denied' || loc === 'failed' ? (
          <Banner tone="warning">
            Ne možemo naći tvoju lokaciju. Izaberi zonu ručno.
          </Banner>
        ) : null}
        {zonesLoaded && zones.length === 0 && !error ? (
          <Banner tone="info">Nema parking zona. Dodaj ih u bazu (supabase/seed.sql).</Banner>
        ) : null}
        {error && !zone ? <Banner tone="danger">{error}</Banner> : null}
        <Button
          title="Izaberi zonu ručno"
          variant="secondary"
          size="sm"
          onPress={() => setPickerOpen(true)}
          style={{ backgroundColor: t.color.bg, alignSelf: 'flex-start' }}
        />
      </View>

      {zone ? (
        <View style={[styles.sheet, { maxHeight: height * 0.62 }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: t.space[4] }}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <T v="lg">
                  Zona {zone.code} · {zone.city}
                </T>
                <T v="sm" color={t.color['text-muted']}>
                  {zone.name}
                </T>
                {lot && lot.zone_id === zone.id ? (
                  <T v="xs" color={t.color.accent}>
                    Parkiralište: {lot.lot_name} ({Math.round(lot.distance_m)} m)
                  </T>
                ) : null}
              </View>
              <Button title="Zatvori" variant="ghost" size="sm" onPress={() => setSelectedId(null)} />
            </View>

            <T v="sm" color={t.color['text-muted']} style={styles.label}>
              Trajanje
            </T>
            <View style={styles.wrap}>
              {zone.tariffs.map((x) => {
                const on = x.id === tariffId;
                return (
                  <Pressable
                    key={x.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${x.name}, ${formatMoney(x.price_cents, x.currency)}${on ? ', izabrano' : ''}`}
                    onPress={() => setTariffId(x.id)}
                    style={[styles.option, on && styles.optionOn]}
                  >
                    <T v="base" style={{ fontFamily: 'Manrope_700Bold' }}>
                      {on ? '✓ ' : ''}
                      {x.name}
                    </T>
                    <T v="sm" color={t.color['text-muted']}>
                      {formatMoney(x.price_cents, x.currency)}
                    </T>
                  </Pressable>
                );
              })}
            </View>

            <T v="sm" color={t.color['text-muted']} style={styles.label}>
              Vozilo
            </T>
            {vehicles.length === 0 ? (
              <View>
                <Banner tone="info">Dodaj prvo vozilo da počneš parkirati.</Banner>
                <Button title="Dodaj vozilo" variant="secondary" onPress={() => router.navigate('/vehicles')} />
              </View>
            ) : (
              <View style={styles.wrap}>
                {vehicles.map((v) => {
                  const on = v.id === vehicleId;
                  return (
                    <Pressable
                      key={v.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`Vozilo ${v.plate}${on ? ', izabrano' : ''}`}
                      onPress={() => setVehicleId(v.id)}
                      style={[styles.option, on && styles.optionOn]}
                    >
                      <T v="base" style={{ fontFamily: 'Manrope_700Bold' }}>
                        {on ? '✓ ' : ''}
                        {v.plate}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {error ? (
              <View style={{ marginTop: t.space[3] }}>
                <Banner tone="danger">{error}</Banner>
              </View>
            ) : null}

            <Button
              title={tariff ? `Plati ${formatMoney(tariff.price_cents, tariff.currency)} i počni` : 'Plati i počni'}
              size="lg"
              loading={paying}
              disabled={!vehicleId || !tariffId}
              onPress={pay}
              style={{ marginTop: t.space[4] }}
            />
            <T v="xs" color={t.color['text-muted']} style={{ marginTop: t.space[2], textAlign: 'center' }}>
              Probni način: plaćanje je simulirano, ništa se ne naplaćuje.
            </T>
          </ScrollView>
        </View>
      ) : null}

      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.color.bg, paddingTop: t.space[8] }}>
          <View style={[styles.row, { paddingHorizontal: t.space[4] }]}>
            <T v="xl" style={{ flex: 1 }}>
              Izaberi zonu
            </T>
            <Button title="Zatvori" variant="ghost" size="sm" onPress={() => setPickerOpen(false)} />
          </View>
          <FlatList
            data={zones}
            keyExtractor={(z) => z.id}
            contentContainerStyle={{ padding: t.space[4] }}
            ListEmptyComponent={
              <T v="base" color={t.color['text-muted']}>
                Nema dostupnih zona.
              </T>
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Zona ${item.code}, ${item.city}, ${item.name}`}
                onPress={() => {
                  select(item.id);
                  setPickerOpen(false);
                  if (item.center_lat != null && item.center_lng != null) {
                    focusOn(item.center_lat, item.center_lng);
                  }
                }}
                style={styles.listRow}
              >
                <T v="lg">
                  {item.city} · Zona {item.code}
                </T>
                <T v="sm" color={t.color['text-muted']}>
                  {item.name}
                </T>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: t.space[3], left: t.space[3], right: t.space[3] },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: t.color.bg,
    borderTopLeftRadius: t.radius.lg,
    borderTopRightRadius: t.radius.lg,
    elevation: 12,
    shadowColor: '#10201c',
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -8 },
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  label: { marginTop: t.space[4], marginBottom: t.space[2] },
  option: {
    minHeight: t.size.touch,
    minWidth: 96,
    justifyContent: 'center',
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    borderRadius: t.radius.md,
    borderWidth: 2,
    borderColor: t.color.border,
    backgroundColor: t.color.bg,
  },
  optionOn: { borderColor: t.color.accent, backgroundColor: t.color['surface-accent'] },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    backgroundColor: t.color.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRow: {
    minHeight: t.size.touch,
    paddingVertical: t.space[3],
    borderBottomWidth: 1,
    borderBottomColor: t.color.border,
  },
});