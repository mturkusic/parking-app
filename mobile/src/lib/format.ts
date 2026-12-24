import { useEffect, useState } from 'react';
import type { ParkingSession, SessionStatus } from '@/lib/api';

const pad = (n: number) => String(n).padStart(2, '0');

/** 100 -> "1,00 KM" */
export function formatMoney(cents: number, currency = 'BAM'): string {
  const unit = currency === 'BAM' ? 'KM' : currency;
  return `${(cents / 100).toFixed(2).replace('.', ',')} ${unit}`;
}

/** Vrijeme u Sarajevu, npr. "14:05" */
export function formatClock(iso: string): string {
  const d = new Date(iso);
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Europe/Sarajevo',
    }).format(d);
  } catch {
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

/** Datum u Sarajevu, npr. "21.12.2026." */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  try {
    const s = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Europe/Sarajevo',
    }).format(d);
    return `${s.replace(/\//g, '.')}.`;
  } catch {
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}.`;
  }
}

/** 90 s -> "1:30", 3700 s -> "1:01:40" */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Status koji uzima u obzir i trenutno vrijeme (server ga računa samo pri učitavanju). */
export function effectiveStatus(s: ParkingSession, now: number): SessionStatus {
  if (s.status === 'active' && new Date(s.end_at).getTime() <= now) return 'expired';
  return s.status;
}

/** Sat koji kuca svake sekunde (za brojač). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

type Point = { latitude: number; longitude: number };

/** Iz GeoJSON-a (Polygon ili MultiPolygon) uzima vanjske rubove za iscrtavanje na karti. */
export function polygonsOf(geo: { type: string; coordinates: unknown } | null | undefined): Point[][] {
  if (!geo || !geo.type || !geo.coordinates) return [];
  const polys: number[][][][] =
    geo.type === 'Polygon'
      ? [geo.coordinates as number[][][]]
      : geo.type === 'MultiPolygon'
        ? (geo.coordinates as number[][][][])
        : [];
  return polys
    .filter((p) => Array.isArray(p) && p.length > 0 && Array.isArray(p[0]) && p[0].length >= 3)
    .map((p) => p[0].map(([lng, lat]) => ({ latitude: lat, longitude: lng })));
}
