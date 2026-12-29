const { chromium } = require('playwright');
const OUT = process.env.OUT || '.';
(async () => {
  const b = await chromium.launch();
  const results = [];
  const check = (name, ok, extra='') => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '  ' + extra)); };

  async function run(role) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    const user = { id: 'u-' + role, aud: 'authenticated', role: 'authenticated', email: role + '@x.ba', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    const session = { access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600, refresh_token: 'r', user };
    const st = { shift: null, sales: [], keys: [], failNext: 0, calls: [], permits: [{ id: 'pm1', plate: 'A12B345', type_name: 'Mjesečna karta', valid_from: new Date().toISOString(), valid_to: new Date(Date.now()+30*864e5).toISOString(), status: 'active', sold_channel: 'app', price_cents: 4000, currency: 'BAM', holder_label: null, buyer_email: role==='admin'?'k@x.ba':null, created_at: new Date().toISOString() }],
      types: [{ id: 't1', name: 'Dnevna karta', price_cents: 800, currency: 'BAM' }, { id: 't2', name: 'Mjesečna karta', price_cents: 4000, currency: 'BAM' }],
      tariffs: [{ id: 'tf1', zone_id: 'z1', name: '1 sat', duration_minutes: 60, price_cents: 100, active: true }],
      zones: [{ id: 'z1', city: 'Tuzla', code: 'A', name: 'Zona A', active: true }], ptypes: [{ id: 't1', name: 'Dnevna karta', kind: 'daily', period_unit: 'day', period_count: 1, city: 'Tuzla', price_cents: 800, sold_online: true, sold_at_counter: true, active: true }],
      staff: [{ id: 'u-admin', email: 'admin@x.ba', role: 'admin', created_at: new Date().toISOString() }] };
    await page.route('**/localhost:54321/**', async route => {
      const req = route.request(); const u = new URL(req.url()); const p = u.pathname; const m = req.method();
      const H = {'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
      const json = (o, s=200) => route.fulfill({ status: s, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
      if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
      const accept = req.headers()['accept'] || ''; const wantObj = accept.includes('vnd.pgrst.object');
      const one = (row) => wantObj ? (row ? json(row) : json({ code: 'PGRST116', message: 'no rows', details: '0 rows' }, 406)) : json(row ? [row] : []);
      const body = () => { try { return req.postDataJSON(); } catch { return {}; } };
      if (p.endsWith('/auth/v1/token')) return json({ ...session, user });
      if (p.endsWith('/auth/v1/logout')) return json({}, 204);
      if (p.endsWith('/rest/v1/profiles')) return json({ role });
      if (p.endsWith('/rpc/staff_summary')) return json([{ revenue_cents: 0, payments_count: 0, cash_cents: 0, card_cents: 0, active_sessions: 0, active_permits: 0 }]);
      if (p.endsWith('/rpc/staff_payments')) return json([]);
      if (p.endsWith('/rest/v1/cash_shifts')) return one(st.shift);
      if (p.endsWith('/rest/v1/permit_types') && m === 'GET') { return u.searchParams.get('select').startsWith('id, name, price_cents') ? json(st.types) : json(st.ptypes); }
      if (p.endsWith('/rest/v1/payments') && m === 'GET') {
        if (u.searchParams.get('select') === 'receipt_number') return one({ receipt_number: 'R-2026-000042' });
        return json(st.sales);
      }
      if (p.endsWith('/rpc/open_shift')) { const b = body(); st.calls.push(['open_shift', b]); st.shift = { id: 'sh1', opened_at: new Date().toISOString(), opening_cash_cents: b.p_opening_cents }; return json('sh1'); }
      if (p.endsWith('/rpc/sell_permit_counter')) {
        const b = body(); st.calls.push(['sell', b]);
        if (st.failNext > 0) { st.failNext--; return json({ message: 'Failed to fetch', code: 'X' }, 500); }
        if (b.p_plate === 'DUP111') return json({ message: 'permit_overlap', code: 'P0001' }, 400);
        const existing = st.keys.find(k => k.key === b.p_idempotency_key);
        if (existing) return json(existing.id);
        const id = 'pm' + (st.keys.length + 2); st.keys.push({ key: b.p_idempotency_key, id });
        const t = st.types.find(x => x.id === b.p_permit_type_id);
        st.sales.unshift({ id: 'pay' + id, created_at: new Date().toISOString(), amount_cents: t.price_cents, currency: 'BAM', method: b.p_method, receipt_number: 'R-2026-000042', status: 'succeeded', permit: { plate: b.p_plate, permit_type: { name: t.name } } });
        return json(id);
      }
      if (p.endsWith('/rpc/close_shift')) { const b = body(); st.calls.push(['close', b]); const cash = st.sales.filter(s => s.method === 'cash').reduce((a, s) => a + s.amount_cents, 0); const exp = st.shift.opening_cash_cents + cash; st.shift = null; return json([{ expected_cents: exp, counted_cents: b.p_counted_cents, difference_cents: b.p_counted_cents - exp }]); }
      if (p.endsWith('/rpc/staff_permits')) { st.calls.push(['permits', body()]); return json(st.permits); }
      if (p.endsWith('/rpc/staff_shifts')) return json([{ id: 's1', cashier_email: 'b@x.ba', opened_at: new Date().toISOString(), closed_at: new Date().toISOString(), opening_cash_cents: 1000, expected_cash_cents: 5800, counted_cash_cents: 5600, difference_cents: -200, note: 'manjak' }]);
      if (p.endsWith('/rpc/admin_cancel_permit')) { st.calls.push(['cancel', body()]); st.permits[0].status = 'cancelled'; return json(null, 204); }
      if (p.endsWith('/rpc/admin_list_staff')) return json(st.staff);
      if (p.endsWith('/rpc/admin_find_user')) return json(body().p_email === 'nova@x.ba' ? [{ id: 'u-new', email: 'nova@x.ba', role: 'user' }] : []);
      if (p.endsWith('/rpc/admin_set_role')) { st.calls.push(['role', body()]); st.staff.push({ id: 'u-new', email: 'nova@x.ba', role: body().p_role, created_at: new Date().toISOString() }); return json(null, 204); }
      if (p.endsWith('/rest/v1/zones') && m === 'GET') return json(st.zones);
      if (p.endsWith('/rest/v1/tariffs') && m === 'GET') return json(st.tariffs);
      if (['PATCH', 'POST'].includes(m) && /\/rest\/v1\/(tariffs|permit_types|zones)$/.test(p)) { st.calls.push([m + ' ' + p.split('/').pop(), body(), u.search]); return json([], 201); }
      return json({}, 404);
    });
    await page.goto('http://localhost:4173/');
    await page.fill('input[autocomplete=username]', role + '@x.ba'); await page.fill('input[type=password]', 'x');
    await page.click('button[type=submit]');
    await page.waitForSelector('.nav, h1:has-text("Nemaš pristup")');
    return { page, st, errors, ctx };
  }

  // ---------------- BLAGAJNIK
  { const { page, st, errors, ctx } = await run('cashier');
    const tabs = await page.$$eval('.nav button', e => e.map(x => x.innerText));
    check('blagajnik vidi samo Blagajna', tabs.join() === 'Blagajna', tabs.join());
    await page.waitForSelector('text=Otvori smjenu');
    await page.fill('input[inputmode=decimal]', 'abc'); await page.click('button:has-text("Otvori smjenu")');
    check('neispravan iznos odbijen u pregledniku', await page.isVisible('text=Upiši iznos u KM') && st.calls.length === 0);
    await page.fill('input[inputmode=decimal]', '50,00'); await page.click('button:has-text("Otvori smjenu")');
    await page.waitForSelector('text=Prodaj kartu');
    check('smjena otvorena s 5000 feninga', st.calls[0][0] === 'open_shift' && st.calls[0][1].p_opening_cents === 5000);
    // pad veze, pa ponovni pokusaj: isti kljuc
    await page.fill('input[placeholder^="npr. A12"]', 'tz-555-aa');
    check('prikaz normalizovane tablice', await page.isVisible('text=TZ555AA'));
    st.failNext = 1;
    await page.click('button:has-text("izdaj kartu")'); await page.waitForSelector('[role=alert]');
    await page.click('button:has-text("izdaj kartu")'); await page.waitForSelector('[role=status]:has-text("Karta izdata")');
    const sells = st.calls.filter(c => c[0] === 'sell');
    check('ponovni pokusaj koristi ISTI kljuc', sells.length === 2 && sells[0][1].p_idempotency_key === sells[1][1].p_idempotency_key);
    check('salje normalizovanu tablicu i gotovinu', sells[1][1].p_plate === 'TZ555AA' && sells[1][1].p_method === 'cash');
    check('racun prikazan u poruci', await page.isVisible('text=R-2026-000042'));
    check('prodaja je u tabeli smjene', (await page.$$eval('tbody tr', r => r.length)) === 1);
    // nova prodaja: novi kljuc
    await page.fill('input[placeholder^="npr. A12"]', 'K-111-AA'); await page.check('input[name=method] >> nth=1');
    await page.click('button:has-text("izdaj kartu")'); await page.waitForSelector('[role=status]:has-text("K111AA")');
    const sells2 = st.calls.filter(c => c[0] === 'sell');
    check('nova prodaja ima NOVI kljuc i karticu', sells2[2][1].p_idempotency_key !== sells2[1][1].p_idempotency_key && sells2[2][1].p_method === 'card');
    // promjena tablice poslije greske mijenja kljuc
    await page.fill('input[placeholder^="npr. A12"]', 'DUP111'); await page.click('button:has-text("izdaj kartu")'); await page.waitForSelector('text=već postoji važeća karta');
    const k1 = st.calls.filter(c => c[0] === 'sell').slice(-1)[0][1].p_idempotency_key;
    await page.fill('input[placeholder^="npr. A12"]', 'DUP112'); await page.click('button:has-text("izdaj kartu")'); await page.waitForTimeout(300);
    const k2 = st.calls.filter(c => c[0] === 'sell').slice(-1)[0][1].p_idempotency_key;
    check('poruka o preklapanju na bosanskom', true);
    check('izmjena tablice poslije greske daje novi kljuc', k1 !== k2);
    check('ocekivano u blagajni = 50 + 8 gotovina = 58,00 KM', (await page.innerText('.cards')).includes('58,00 KM'));
    await page.screenshot({ path: OUT + '/counter.png', fullPage: true });
    // zatvaranje
    page.on('dialog', d => d.accept());
    await page.fill('form:has(h2:has-text("Zatvori smjenu")) input[inputmode=decimal]', '57,00'); await page.click('button:has-text("Zatvori smjenu")');
    await page.waitForSelector('text=Smjena zatvorena');
    const txt = await page.innerText('.panel');
    check('zatvaranje: razlika od 1,00 KM manjka', txt.includes('58,00 KM') && txt.includes('57,00 KM') && txt.includes('manjak'), txt);
    check('poslije zatvaranja opet nudi otvaranje smjene', await page.isVisible('h2:has-text("Otvori smjenu")'));
    check('nema gresaka u pregledniku', errors.length === 0, errors.join('|'));
    await ctx.close(); }

  // ---------------- ADMIN
  { const { page, st, errors, ctx } = await run('admin');
    const tabs = await page.$$eval('.nav button', e => e.map(x => x.innerText));
    check('admin vidi sve tabove', tabs.join() === 'Pregled,Uplate,Blagajna,Kontrola,Karte,Nalozi,Smjene,Cjenovnik,Osoblje', tabs.join());
    await page.click('.nav >> text=Karte'); await page.waitForSelector('text=A12B345');
    check('karte: admin vidi e-mail kupca', await page.isVisible('th:has-text("Kupac")'));
    page.on('dialog', d => d.type() === 'prompt' ? d.accept('pogresna prodaja') : d.accept());
    await page.click('button:has-text("Poništi")'); await page.waitForSelector('text=je poništena');
    const c = st.calls.find(x => x[0] === 'cancel');
    check('ponistavanje salje razlog', c && c[1].p_permit_id === 'pm1' && c[1].p_reason === 'pogresna prodaja');
    check('karta prikazana kao Poništena', await page.isVisible('.badge.bad:has-text("Poništena")'));
    await page.fill('input[placeholder="npr. A12"]', 'a12'); await page.click('button:has-text("Traži")'); await page.waitForTimeout(300);
    check('pretraga tablice salje p_plate', st.calls.filter(x => x[0] === 'permits').slice(-1)[0][1].p_plate === 'a12');
    await page.click('.nav >> text=Smjene'); await page.waitForSelector('text=manjak');
    check('smjene: razlika -2,00 KM istaknuta', await page.isVisible('.diff-bad'));
    await page.click('.nav >> text=Cjenovnik'); await page.waitForSelector('text=Nova tarifa');
    const priceInput = page.locator('input[aria-label="Cijena u KM"]').first();
    await priceInput.fill('1,50'); await page.click('button:has-text("Sačuvaj") >> nth=1'); await page.waitForSelector('text=je sačuvana');
    const pt = st.calls.find(x => x[0] === 'PATCH tariffs');
    check('izmjena tarife salje 150 feninga', pt && pt[1].price_cents === 150 && pt[2].includes('id=eq.tf1'), JSON.stringify(pt));
    await page.fill('input[placeholder="npr. 4 sata"]', '4 sata'); await page.locator('form:has(h2:has-text("Nova tarifa")) input[inputmode=decimal]').last().fill('3,00');
    await page.fill('form:has(h2:has-text("Nova tarifa")) input[inputmode=numeric]', '240'); await page.click('button:has-text("Dodaj tarifu")'); await page.waitForSelector('text=je dodana');
    const nt = st.calls.find(x => x[0] === 'POST tariffs');
    check('nova tarifa: 240 min, 300 feninga', nt && nt[1].duration_minutes === 240 && nt[1].price_cents === 300, JSON.stringify(nt));
    await page.fill('input[placeholder^="npr. Polugod"]', 'Polugodišnja'); await page.locator('form:has(h2:has-text("Nova vrsta karte")) input[inputmode=decimal]').fill('210'); await page.fill('form:has(h2:has-text("Nova vrsta karte")) input[inputmode=numeric]', '6');
    await page.click('button:has-text("Dodaj vrstu")'); await page.waitForSelector('text=Polugodišnja" je dodana');
    const nty = st.calls.find(x => x[0] === 'POST permit_types');
    check('nova vrsta karte: mjesecna x6, 21000', nty && nty[1].kind === 'monthly' && nty[1].period_unit === 'month' && nty[1].period_count === 6 && nty[1].price_cents === 21000, JSON.stringify(nty));
    await page.screenshot({ path: OUT + '/pricing.png', fullPage: true });
    await page.click('.nav >> text=Osoblje'); await page.waitForSelector('text=Trenutno osoblje');
    await page.fill('form:has(h2:has-text("Pronađi")) input[autocomplete=username]', 'niko@x.ba'); await page.click('button:has-text("Traži")'); await page.waitForSelector('text=ne postoji');
    await page.fill('form:has(h2:has-text("Pronađi")) input[autocomplete=username]', 'nova@x.ba'); await page.click('button:has-text("Traži")'); await page.waitForSelector('text=Nova uloga');
    await page.selectOption('select', 'finance'); await page.click('button:has-text("Postavi ulogu")'); await page.waitForSelector('text=Uloga za nova@x.ba je postavljena');
    check('postavljanje uloge salje finance', st.calls.find(x => x[0] === 'role')[1].p_role === 'finance');
    check('nova osoba na popisu', await page.isVisible('td:has-text("nova@x.ba")'));
    check('nema gresaka u pregledniku', errors.length === 0, errors.join('|'));
    await ctx.close(); }

  // ---------------- FINANSIJE i KONTROLOR
  { const { page, ctx } = await run('finance');
    const tabs = await page.$$eval('.nav button', e => e.map(x => x.innerText));
    check('finansije: Pregled, Uplate, Karte, Nalozi, Smjene (bez Cjenovnika i Osoblja)', tabs.join() === 'Pregled,Uplate,Karte,Nalozi,Smjene', tabs.join());
    await page.click('.nav >> text=Karte'); await page.waitForSelector('text=A12B345');
    check('finansije ne vide dugme Poništi', !(await page.isVisible('button:has-text("Poništi")')));
    await ctx.close(); }
  { const { page, ctx } = await run('user');
    check('vozac (uloga user) dobija poruku bez pristupa', await page.isVisible('h1:has-text("Nemaš pristup")') && !(await page.isVisible('.nav')));
    await ctx.close(); }

  console.log('\nUKUPNO: ' + results.filter(Boolean).length + '/' + results.length);
  await b.close();
})();
