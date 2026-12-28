import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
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
import { ScreenHeader } from '@/components/ScreenHeader';

const WebView = RNWebView as any;

const DEFAULT_CENTER = { lat: 44.5384, lng: 18.6736, zoom: 14 };
const COLORS = [t.zone.a, t.zone.b, t.zone.c, t.zone.d];
const DASHES: (string | null)[] = [null, '14, 8', '2, 8', '16, 6, 2, 6'];
const styleIndex = (code: string) => (((code.toUpperCase().charCodeAt(0) - 65) % 4) + 4) % 4;

type LocStatus = 'unknown' | 'granted' | 'denied' | 'failed';
type PaymentMethod = 'sms' | 'card';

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
      border: 3px solid #0b2a5b; background: #fff;
      display: flex; align-items: center; justify-content: center;
      font: 700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0b2a5b; box-shadow: 0 2px 6px rgba(0,0,0,0.2);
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
  const [step, setStep] = useState<'details' | 'payment'>('details');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('sms');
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

          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });
          if (active) {
            await resolveCoords(pos.coords.latitude, pos.coords.longitude, false);
          }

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

  useEffect(() => {
    if (!mapReady || !userCoords) return;
    webRef.current?.injectJavaScript(
      `window.setUserLocation(${userCoords.lat}, ${userCoords.lng}); true;`,
    );
  }, [userCoords, mapReady]);

  useEffect(() => {
    setTariffId(zone?.tariffs[0]?.id ?? null);
    setStep('details');
  }, [zone]);

  useEffect(() => {
    setVehicleId((cur) => (cur && vehicles.some((v) => v.id === cur) ? cur : (vehicles[0]?.id ?? null)));
  }, [vehicles]);

  useEffect(() => {
    keyRef.current = newIdempotencyKey();
  }, [vehicleId, tariffId]);

  const select = (id: string) => {
    manualOverride.current = true;
    setSelectedId(id);
    setStep('details');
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
      setStep('details');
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
      <ScreenHeader
        title="Započni parkiranje"
        subtitle="Pronađite i platite parkiranje"
      />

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
          <View style={[styles.sheet, { maxHeight: height * 0.65 }]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: t.space[4] }}>
              {step === 'details' ? (
                <>
                  <View style={styles.zoneSummary}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.zoneLabel}>ODABRANA ZONA</Text>
                      <Text style={styles.zoneName}>
                        Zona {zone.code} - {zone.city}
                      </Text>
                      {autoDetected ? (
                        <Text style={styles.autoBadge}>Automatski prepoznata lokacija</Text>
                      ) : null}
                      {lot && lot.zone_id === zone.id ? (
                        <Text style={styles.lotText}>
                          {lot.lot_name} ({Math.round(lot.distance_m)} m)
                        </Text>
                      ) : null}
                    </View>
                    <Pressable onPress={() => setPickerOpen(true)}>
                      <Text style={styles.changeLink}>Promijeni</Text>
                    </Pressable>
                  </View>

                  <Text style={styles.sectionTitle}>Odaberite vozilo</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
                    {vehicles.map((v) => {
                      const on = v.id === vehicleId;
                      return (
                        <Pressable
                          key={v.id}
                          onPress={() => setVehicleId(v.id)}
                          style={[styles.vehicleBox, on && styles.vehicleBoxOn]}
                        >
                          <Text style={styles.vehiclePlate}>{v.plate}</Text>
                          <Text style={styles.vehicleSub}>{v.label || 'Auto'}</Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      onPress={() => router.navigate('/vehicles')}
                      style={styles.addVehicleBox}
                    >
                      <Text style={styles.addVehicleText}>+ Dodaj vozilo</Text>
                    </Pressable>
                  </ScrollView>

                  <Text style={styles.sectionTitle}>Trajanje</Text>
                  <View style={styles.durationRow}>
                    {zone.tariffs.map((x) => {
                      const on = x.id === tariffId;
                      return (
                        <Pressable
                          key={x.id}
                          onPress={() => setTariffId(x.id)}
                          style={[styles.durationBox, on && styles.durationBoxOn]}
                        >
                          <Text style={[styles.durationName, on && styles.durationTextOn]}>
                            {x.name}
                          </Text>
                          <Text style={[styles.durationPrice, on && styles.durationTextOn]}>
                            {formatMoney(x.price_cents, x.currency)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {error ? (
                    <View style={{ marginTop: 12 }}>
                      <Banner tone="danger">{error}</Banner>
                    </View>
                  ) : null}

                  <Button
                    title="Nastavi na plaćanje"
                    size="lg"
                    disabled={!vehicleId || !tariffId}
                    onPress={() => setStep('payment')}
                    style={{ marginTop: 18 }}
                  />
                </>
              ) : (
                <>
                  <View style={styles.amountCard}>
                    <Text style={styles.amountLabel}>Ukupan iznos</Text>
                    <Text style={styles.amountValue}>
                      {tariff ? formatMoney(tariff.price_cents, tariff.currency) : '0,00 KM'}
                    </Text>
                    <View style={styles.amountDivider} />
                    <View style={styles.amountBottom}>
                      <Text style={styles.amountMeta}>Zona {zone.code}</Text>
                      <Text style={styles.amountMeta}>{tariff?.name ?? ''}</Text>
                    </View>
                  </View>

                  <Text style={styles.sectionTitle}>Način plaćanja</Text>
                  <Pressable
                    onPress={() => setPaymentMethod('sms')}
                    style={[styles.payOption, paymentMethod === 'sms' && styles.payOptionOn]}
                  >
                    <Ionicons name="phone-portrait-outline" size={20} color="#475569" />
                    <Text style={styles.payLabel}>SMS Plaćanje</Text>
                    <View style={[styles.radio, paymentMethod === 'sms' && styles.radioOn]} />
                  </Pressable>

                  <Pressable
                    onPress={() => setPaymentMethod('card')}
                    style={[styles.payOption, paymentMethod === 'card' && styles.payOptionOn]}
                  >
                    <Ionicons name="card-outline" size={20} color="#475569" />
                    <Text style={styles.payLabel}>Kartično plaćanje</Text>
                    <View style={[styles.radio, paymentMethod === 'card' && styles.radioOn]} />
                  </Pressable>

                  {error ? (
                    <View style={{ marginTop: 12 }}>
                      <Banner tone="danger">{error}</Banner>
                    </View>
                  ) : null}

                  <Button
                    title={tariff ? `Plati ${formatMoney(tariff.price_cents, tariff.currency)}` : 'Plati'}
                    size="lg"
                    loading={paying}
                    onPress={pay}
                    style={{ marginTop: 16 }}
                  />
                  <Button
                    title="Nazad"
                    variant="ghost"
                    size="sm"
                    onPress={() => setStep('details')}
                    style={{ marginTop: 6 }}
                  />
                  <T v="xs" color={t.color['text-muted']} style={{ marginTop: 4, textAlign: 'center' }}>
                    Probni način: plaćanje je simulirano, ništa se ne naplaćuje.
                  </T>
                </>
              )}
            </ScrollView>
          </View>
        ) : null}
      </View>

      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.color.bg }}>
          <ScreenHeader
            title="Izaberi zonu"
            subtitle="Odaberite parking/zonu ručno"
            onBack={() => setPickerOpen(false)}
          />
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
                onPress={() => {
                  select(item.id);
                  setPickerOpen(false);
                  if (item.center_lat != null && item.center_lng != null) {
                    focusOn(item.center_lat, item.center_lng);
                  }
                }}
                style={styles.zonePickerRow}
              >
                <View style={styles.zoneCodeCircle}>
                  <Text style={styles.zoneCodeText}>{item.code}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.zonePickerTitle}>
                    Zona {item.code} - {item.city}
                  </Text>
                  <Text style={styles.zonePickerSub}>{item.name}</Text>
                </View>
                {item.tariffs[0] ? (
                  <Text style={styles.zonePickerPrice}>
                    {formatMoney(item.tariffs[0].price_cents, item.tariffs[0].currency)}
                  </Text>
                ) : null}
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
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    elevation: 12,
    shadowColor: '#0b2a5b',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -6 },
  },
  zoneSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.color.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: t.color.border,
  },
  zoneLabel: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  zoneName: { fontSize: 18, fontWeight: '700', color: t.color.text, marginTop: 2 },
  autoBadge: { fontSize: 12, fontWeight: '700', color: t.color.accent, marginTop: 3 },
  lotText: { fontSize: 12, color: '#475569', marginTop: 2 },
  changeLink: { fontSize: 14, fontWeight: '700', color: t.color.accent },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: t.color.text, marginTop: 16, marginBottom: 10 },
  hList: { gap: 10 },
  vehicleBox: {
    minWidth: 132,
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: t.color.border,
    backgroundColor: '#ffffff',
  },
  vehicleBoxOn: {
    borderColor: t.color.accent,
    backgroundColor: t.color['surface-accent'],
  },
  vehiclePlate: { fontSize: 16, fontWeight: '700', color: t.color.text },
  vehicleSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  addVehicleBox: {
    minWidth: 124,
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addVehicleText: { fontSize: 14, fontWeight: '600', color: '#64748b' },
  durationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  durationBox: {
    flex: 1,
    minWidth: '45%',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: t.color.border,
    backgroundColor: '#ffffff',
    alignItems: 'center',
  },
  durationBoxOn: {
    backgroundColor: t.color.accent,
    borderColor: t.color.accent,
  },
  durationName: { fontSize: 17, fontWeight: '700', color: t.color.text },
  durationPrice: { fontSize: 14, color: '#64748b', marginTop: 4 },
  durationTextOn: { color: '#ffffff' },
  amountCard: {
    backgroundColor: t.color.accent,
    borderRadius: 16,
    padding: 18,
  },
  amountLabel: { fontSize: 13, color: '#cbd5e1' },
  amountValue: { fontSize: 30, fontWeight: '800', color: '#ffffff', marginTop: 4 },
  amountDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.25)', marginVertical: 12 },
  amountBottom: { flexDirection: 'row', justifyContent: 'space-between' },
  amountMeta: { fontSize: 14, fontWeight: '600', color: '#e2e8f0' },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.color.border,
    backgroundColor: '#ffffff',
    marginBottom: 10,
    gap: 12,
  },
  payOptionOn: {
    backgroundColor: t.color['surface-accent'],
    borderColor: t.color.accent,
  },
  payLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: t.color.text },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#cbd5e1',
  },
  radioOn: {
    borderColor: t.color.accent,
    backgroundColor: t.color.accent,
  },
  zonePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.color.border,
    marginBottom: 10,
    gap: 12,
  },
  zoneCodeCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: t.color['surface-accent'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoneCodeText: { fontSize: 16, fontWeight: '700', color: t.color.accent },
  zonePickerTitle: { fontSize: 16, fontWeight: '700', color: t.color.text },
  zonePickerSub: { fontSize: 13, color: '#64748b' },
  zonePickerPrice: { fontSize: 15, fontWeight: '700', color: t.color.text },
});