import { useMemo, useState } from 'react';
import { addDays, fromInputDate, startOfDay, toInputDate } from './format';

export type Range = { from: Date; to: Date };
type Preset = 'today' | '7d' | 'month' | 'custom';

/** Raspon datuma: od početka prvog dana do početka dana poslije posljednjeg (uključivo). */
export function useRange() {
  const today = startOfDay(new Date());
  const [preset, setPreset] = useState<Preset>('today');
  const [fromStr, setFromStr] = useState(toInputDate(today));
  const [toStr, setToStr] = useState(toInputDate(today));

  function choose(p: Preset) {
    setPreset(p);
    const t = startOfDay(new Date());
    if (p === 'today') { setFromStr(toInputDate(t)); setToStr(toInputDate(t)); }
    if (p === '7d') { setFromStr(toInputDate(addDays(t, -6))); setToStr(toInputDate(t)); }
    if (p === 'month') { setFromStr(toInputDate(new Date(t.getFullYear(), t.getMonth(), 1))); setToStr(toInputDate(t)); }
  }

  const range: Range = useMemo(() => {
    const from = fromInputDate(fromStr);
    const to = addDays(fromInputDate(toStr), 1);
    return { from, to: to > from ? to : addDays(from, 1) };
  }, [fromStr, toStr]);

  const ui = (
    <div className="toolbar">
      <div className="chips" role="group" aria-label="Period">
        <button className="chip" aria-pressed={preset === 'today'} onClick={() => choose('today')}>Danas</button>
        <button className="chip" aria-pressed={preset === '7d'} onClick={() => choose('7d')}>7 dana</button>
        <button className="chip" aria-pressed={preset === 'month'} onClick={() => choose('month')}>Ovaj mjesec</button>
      </div>
      <label className="field">Od
        <input type="date" value={fromStr} onChange={(e) => { setPreset('custom'); setFromStr(e.target.value); }} />
      </label>
      <label className="field">Do
        <input type="date" value={toStr} onChange={(e) => { setPreset('custom'); setToStr(e.target.value); }} />
      </label>
    </div>
  );
  return { range, ui };
}
