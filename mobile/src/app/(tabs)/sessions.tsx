import { useCallback, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  extendSession,
  listZones,
  mySessions,
  newIdempotencyKey,
  type ParkingSession,
  type Zone,
} from '@/lib/api';
import {
  effectiveStatus,
  formatClock,
  formatCountdown,
  formatDate,
  formatMoney,
  useNow,
} from '@/lib/format';
import { tokens as t } from '@/theme/tokens';
import { Banner, Button, Card, StatusChip, T } from '@/theme/ui';
import { ScreenHeader } from '@/components/ScreenHeader';

const SOON_MS = 15 * 60 * 1000;

export default function Sessions() {
  const now = useNow(1000);
  const [sessions, setSessions] = useState<ParkingSession[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [tab, setTab] = useState<'sessions' | 'monthly'>('sessions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [extending, setExtending] = useState<ParkingSession | null>(null);
  const [busy, setBusy] = useState(false);
  const keyRef = useRef(newIdempotencyKey());

  const load = useCallback(async () => {
    try {
      const [s, z] = await Promise.all([mySessions(), listZones()]);
      setSessions(s);
      setZones(z);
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

  const openExtend = (session: ParkingSession) => {
    keyRef.current = newIdempotencyKey();
    setExtending(session);
  };

  const extend = async (sessionId: string, tariffId: string) => {
    setBusy(true);
    setError(null);
    try {
      await extendSession(sessionId, tariffId, keyRef.current);
      keyRef.current = newIdempotencyKey();
      setExtending(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Produženje nije uspjelo.');
      setExtending(null);
    } finally {
      setBusy(false);
    }
  };

  const ordered = [...sessions].sort((a, b) => {
    const aa = effectiveStatus(a, now) === 'active';
    const bb = effectiveStatus(b, now) === 'active';
    if (aa !== bb) return aa ? -1 : 1;
    if (aa && bb) return new Date(a.end_at).getTime() - new Date(b.end_at).getTime();
    return new Date(b.start_at).getTime() - new Date(a.start_at).getTime();
  });

  const extZone = extending ? zones.find((z) => z.id === extending.zone_id) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: t.color.surface }}>
      <ScreenHeader
        title="Istorija parkiranja"
        subtitle="Pregledajte svoje prošle sesije parkiranja"
      >
        <View style={styles.tabRow}>
          <Pressable
            onPress={() => setTab('sessions')}
            style={[styles.tabBtn, tab === 'sessions' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'sessions' && styles.tabTextActive]}>Sesije</Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('monthly')}
            style={[styles.tabBtn, tab === 'monthly' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'monthly' && styles.tabTextActive]}>Mjesečno</Text>
          </Pressable>
        </View>
      </ScreenHeader>

      {tab === 'monthly' ? (
        <View style={styles.emptyWrap}>
          <T v="base" color={t.color['text-muted']} style={{ textAlign: 'center' }}>
            Mjesečne karte uskoro će biti dostupne na ovom mjestu.
          </T>
        </View>
      ) : (
        <FlatList
          data={ordered}
          keyExtractor={(s) => s.id}
          refreshing={loading}
          onRefresh={load}
          contentContainerStyle={{ padding: t.space[4] }}
          ListHeaderComponent={error ? <Banner tone="danger">{error}</Banner> : undefined}
          ListEmptyComponent={
            loading ? undefined : (
              <T v="base" color={t.color['text-muted']} style={{ textAlign: 'center', marginTop: t.space[6] }}>
                Ovdje će biti tvoje sesije.
              </T>
            )
          }
          renderItem={({ item }) => (
            <SessionCard s={item} now={now} onExtend={() => openExtend(item)} />
          )}
        />
      )}

      <Modal
        visible={!!extending}
        transparent
        animationType="slide"
        onRequestClose={() => setExtending(null)}
      >
        <Pressable style={styles.overlay} onPress={() => setExtending(null)} accessibilityLabel="Zatvori">
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <T v="lg" style={{ marginBottom: t.space[1] }}>
              Produži parking
            </T>
            <T v="sm" color={t.color['text-muted']} style={{ marginBottom: t.space[4] }}>
              {extending ? `${extending.plate} · Zona ${extending.zone_code}` : ''}
            </T>
            {extZone && extZone.tariffs.length > 0 ? (
              extZone.tariffs.map((x) => (
                <Button
                  key={x.id}
                  title={`${x.name} · ${formatMoney(x.price_cents, x.currency)}`}
                  variant="secondary"
                  loading={busy}
                  onPress={() => extending && extend(extending.id, x.id)}
                  style={{ marginBottom: t.space[2] }}
                />
              ))
            ) : (
              <Banner tone="warning">Tarife za ovu zonu trenutno nisu dostupne.</Banner>
            )}
            <T v="xs" color={t.color['text-muted']} style={{ marginTop: t.space[2], textAlign: 'center' }}>
              Probni način: plaćanje je simulirano.
            </T>
            <Button title="Odustani" variant="ghost" onPress={() => setExtending(null)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function SessionCard({
  s,
  now,
  onExtend,
}: {
  s: ParkingSession;
  now: number;
  onExtend: () => void;
}) {
  const status = effectiveStatus(s, now);
  const left = new Date(s.end_at).getTime() - now;
  const soon = status === 'active' && left <= SOON_MS;

  const chip =
    status === 'active'
      ? soon
        ? { label: 'Ističe uskoro', tone: 'warning' as const }
        : { label: 'Aktivna', tone: 'success' as const }
      : status === 'expired'
        ? { label: 'Isteklo', tone: 'neutral' as const }
        : status === 'failed'
          ? { label: 'Neuspjela', tone: 'danger' as const }
          : { label: 'Otkazana', tone: 'neutral' as const };

  return (
    <Card>
      <View style={styles.row}>
        <T v="lg" style={{ flex: 1 }}>
          {s.plate}
        </T>
        <StatusChip label={chip.label} tone={chip.tone} />
      </View>
      <T v="sm" color={t.color['text-muted']}>
        Zona {s.zone_code} · {s.zone_city} · {s.zone_name}
      </T>
      {s.parking_lot_name ? (
        <T v="xs" color={t.color.accent} style={{ marginTop: 2 }}>
          Parkiralište: {s.parking_lot_name}
        </T>
      ) : null}

      {status === 'active' ? (
        <View style={{ marginTop: t.space[3] }}>
          <T
            v="timer"
            color={soon ? t.color.warning : t.color.text}
            accessibilityLabel={`Preostalo ${Math.max(0, Math.ceil(left / 60000))} minuta`}
          >
            {formatCountdown(left)}
          </T>
          <T v="sm" color={t.color['text-muted']}>
            Ističe u {formatClock(s.end_at)} · {formatMoney(s.total_cents, s.currency)}
            {s.receipt_number ? ` · Račun ${s.receipt_number}` : ''}
          </T>
          <Button title="Produži" onPress={onExtend} style={{ marginTop: t.space[3] }} />
        </View>
      ) : (
        <T v="sm" color={t.color['text-muted']} style={{ marginTop: t.space[2] }}>
          {formatDate(s.start_at)} · {formatClock(s.start_at)} do {formatClock(s.end_at)} ·{' '}
          {formatMoney(s.total_cents, s.currency)}
          {s.receipt_number ? ` · Račun ${s.receipt_number}` : ''}
        </T>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  tabRow: {
    flexDirection: 'row',
    marginTop: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: '#ffffff',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
  },
  tabTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,32,28,0.4)' },
  sheet: {
    backgroundColor: t.color.bg,
    borderTopLeftRadius: t.radius.lg,
    borderTopRightRadius: t.radius.lg,
    padding: t.space[4],
    paddingBottom: t.space[6],
  },
});