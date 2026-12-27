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
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview';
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

const WebView = RNWebView as any;

// Početni prikaz (Tuzla), dok se ne učitaju zone ili lokacija
const DEFAULT_CENTER = { lat: 44.5384, lng: 18.6736, zoom: 14 };

// Zona se prepoznaje po oznaci (slovo) i obliku obruba, ne samo po boji.
const COLORS = [t.zone.a, t.zone.b, t.zone.c, t.zone.d];
const DASHES: (string | null)[] = [null, '14, 8', '2, 8', '16, 6, 2, 6'];
const styleIndex = (code: string) => (((code.toUpperCase().charCodeAt(0) - 65) % 4) + 4) % 4;

type LocStatus = 'unknown' | 'granted' | 'denied' | 'failed';

const LEAFLET_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #eef2f1; }
    .zone-badge {
      width: 36px; height: 36px; border-radius: 18px;
      border: 3px solid #0b6e63; background: #fff;
      display: flex; align-items: center; justify-content: center;
      font: 700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #10201c; box-shadow: 0 2px 6px rgba(0,0,0,0.2);
    }
    .user-dot {
      width: 14px; height: 14px; border-radius: 7px;
      background: #1a73e8; border: 3px solid #fff;
      box-shadow: 0 0 0 4px rgba(26,115,232,0.25);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false }).setView([${DEFAULT_CENTER.lat}, ${DEFAULT_CENTER.lng}], ${DEFAULT_CENTER.zoom});
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    var zonesLayer = L.layerGroup().addTo(map);
    var userMarker = null;

    window.renderZones = function(zones) {
      zonesLayer.clearLayers();
      zones.forEach(function(z) {
        z.polygons.forEach(function(ring) {
          var latlngs = ring.map(function(p) { return [p.latitude, p.longitude]; });
          var poly = L.polygon(latlngs, {
            color: z.color,
            weight: z.selected ? 4 : 2,
            fillColor: z.color,
            fillOpacity: z.selected ? 0.35 : 0.2,
            dashArray: z.dash || undefined
          }).addTo(zonesLayer);
          poly.on('click', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', id: z.id }));
            }
          });
        });

        if (z.center_lat != null && z.center_lng != null) {
          var icon = L.divIcon({
            className: '',
            html: '<div class="zone-badge" style="border-color:' + z.color + ';">' + z.code + '</div>',
            iconSize: [36, 36],
            iconAnchor: [18, 18]
          });
          var marker = L.marker([z.center_lat, z.center_lng], { icon: icon }).addTo(zonesLayer);
          marker.on('click', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', id: z.id }));
            }
          });
        }
      });
    };

    window.focusOn = function(lat, lng, zoom) {
      map.setView([lat, lng], zoom || 16, { animate: true });
    };

    window.setUserLocation = function(lat, lng) {
      var icon = L.divIcon({
        className: '',
        html: '<div class="user-dot"></div>',
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      });
      if (userMarker) {
        userMarker.setLatLng([lat, lng]);
      } else {
        userMarker = L.marker([lat, lng], { icon: icon, interactive: false }).addTo(map);
      }
    };
  </script>
</body>
</html>`;

export default function MapScreen() {
  const { height } = useWindowDimensions();
  const webRef = useRef<any>(null);
  const movedToZone = useRef(false);
  const manualOverride = useRef(false);
  const [mapReady, setMapReady] = useState(false);

  const [zones, setZones] = useState<Zone[]>([]);
  const [zonesLoaded, setZonesLoaded] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tariffId, setTariffId] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [loc, setLoc] = useState<LocStatus>('unknown');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(newIdempotencyKey());
  const [lot, setLot] = useState<ParkingLotMatch | null>(null);
  const [locating, setLocating] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);

  const zone = useMemo(() => zones.find((z) => z.id === selectedId) ?? null, [zones, selectedId]);
  const tariff = zone?.tariffs.find((x) => x.id === tariffId) ?? null;

  const focusOn = useCallback((lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    webRef.current?.injectJavaScript(`window.focusOn(${lat}, ${lng}, 16); true;`);
  }, []);

  const resolveCoords = useCallback(
    async (lat: number, lng: number, manual: boolean) => {
      setUserCoords({ lat, lng });
      if (manual || !movedToZone.current) {
        movedToZone.current = true;
        focusOn(lat, lng);
      }
      if (!manual && manualOverride.current) return;

      const match = await locateParkingLot(lat, lng);
      if (match) {
        setLot(match);
        setSelectedId(match.zone_id);
        setAutoDetected(true);
      } else {
        setLot(null);
        const zid = await locateZone(lat, lng);
        if (zid) {
          setSelectedId(zid);
          setAutoDetected(true);
        } else {
          setAutoDetected(false);
          if (manual) {
            setError('Nisi unutar nijedne označene parking zone. Izaberi zonu ručno.');
          }
        }
      }
    },
    [focusOn],
  );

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

  // Ručno ponovno lociranje (dugme "Moja lokacija")
  const detectLocation = useCallback(
    async (manual = false) => {
      if (manual) {
        manualOverride.current = false;
        setLocating(true);
        setError(null);
      }
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') {
          setLoc('denied');
          return;
        }
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setLoc('granted');
        await resolveCoords(pos.coords.latitude, pos.coords.longitude, manual);
      } catch {
        setLoc('failed');
        setAutoDetected(false);
      } finally {
        if (manual) setLocating(false);
      }
    },
    [resolveCoords],
  );

  // Automatsko praćenje lokacije dok je ekran mape aktivan (na svakih 15m pomaka)
  useFocusEffect(
    useCallback(() => {
      let active = true;
      let subscription: Location.LocationSubscription | null = null;

      (async () => {
        try {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (!active) return;
          if (perm.status !== 'granted') {
            setLoc('denied');
            return;
          }
          setLoc('granted');

          // Prvo očitavanje odmah
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });
          if (active) {
            await resolveCoords(pos.coords.latitude, pos.coords.longitude, false);
          }

          // Nastavak praćenja pri pomjeranju >= 15 m
          subscription = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              distanceInterval: 15,
              timeInterval: 5000,
            },
            (update) => {
              if (active) {
                resolveCoords(update.coords.latitude, update.coords.longitude, false);
              }
            },
          );
        } catch {
          if (active) {
            setLoc('failed');
            setAutoDetected(false);
          }
        }
      })();

      return () => {
        active = false;
        subscription?.remove();
      };
    }, [resolveCoords]),
  );

  // Ako lokacija nije dostupna, pokaži prvu zonu koja ima validne koordinate
  useEffect(() => {
    if (!mapReady) return;
    const firstWithCoords = zones.find(
      (z) => z.center_lat != null && z.center_lng != null && Number.isFinite(z.center_lat) && Number.isFinite(z.center_lng),
    );
    if (firstWithCoords && !movedToZone.current && loc !== 'unknown') {
      movedToZone.current = true;
      focusOn(firstWithCoords.center_lat, firstWithCoords.center_lng);
    }
  }, [zones, loc, focusOn, mapReady]);

  // Iscrtavanje zona na Leaflet mapi
  useEffect(() => {
    if (!mapReady) return;
    const payload = zones.map((z) => {
      const i = styleIndex(z.code);
      return {
        id: z.id,
        code: z.code,
        color: COLORS[i],
        dash: DASHES[i],
        selected: z.id === selectedId,
        center_lat: z.center_lat != null && Number.isFinite(z.center_lat) ? z.center_lat : null,
        center_lng: z.center_lng != null && Number.isFinite(z.center_lng) ? z.center_lng : null,
        polygons: polygonsOf(z.geojson).filter((ring) => ring.length >= 3),
      };
    });
    webRef.current?.injectJavaScript(`window.renderZones(${JSON.stringify(payload)}); true;`);
  }, [zones, selectedId, mapReady]);

  // Prikaz lokacije korisnika na Leaflet mapi
  useEffect(() => {
    if (!mapReady || !userCoords) return;
    webRef.current?.injectJavaScript(
      `window.setUserLocation(${userCoords.lat}, ${userCoords.lng}); true;`,
    );
  }, [userCoords, mapReady]);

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

  const select = (id: string) => {
    manualOverride.current = true;
    setSelectedId(id);
    setAutoDetected(false);
    setError(null);
  };

  const onMapMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg?.type === 'select' && typeof msg.id === 'string') {
        select(msg.id);
      }
    } catch {
      // ignore invalid messages
    }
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
      manualOverride.current = false;
      setSelectedId(null);
      setAutoDetected(false);
      router.navigate('/sessions');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Plaćanje nije uspjelo. Nije ti ništa naplaćeno.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <WebView
        ref={webRef}
        style={StyleSheet.absoluteFill}
        originWhitelist={['*']}
        source={{ html: LEAFLET_HTML }}
        javaScriptEnabled
        domStorageEnabled
        onLoadEnd={() => setMapReady(true)}
        onMessage={onMapMessage}
      />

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
        <View style={{ flexDirection: 'row', gap: t.space[2], alignItems: 'center' }}>
          <Button
            title="Izaberi zonu ručno"
            variant="secondary"
            size="sm"
            onPress={() => setPickerOpen(true)}
            style={{ backgroundColor: t.color.bg }}
          />
          <Button
            title={locating ? 'Tražim...' : 'Moja lokacija'}
            variant="secondary"
            size="sm"
            loading={locating}
            onPress={() => detectLocation(true)}
            style={{ backgroundColor: t.color.bg }}
          />
        </View>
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
                {autoDetected ? (
                  <T v="xs" color={t.color.accent} style={{ fontFamily: 'Manrope_700Bold' }}>
                    Automatski prepoznata lokacija
                  </T>
                ) : null}
                {lot && lot.zone_id === zone.id ? (
                  <T v="xs" color={t.color.accent}>
                    Parkiralište: {lot.lot_name} ({Math.round(lot.distance_m)} m)
                  </T>
                ) : null}
              </View>
              <Button
                title="Zatvori"
                variant="ghost"
                size="sm"
                onPress={() => {
                  manualOverride.current = true;
                  setSelectedId(null);
                }}
              />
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
  listRow: {
    minHeight: t.size.touch,
    paddingVertical: t.space[3],
    borderBottomWidth: 1,
    borderBottomColor: t.color.border,
  },
});