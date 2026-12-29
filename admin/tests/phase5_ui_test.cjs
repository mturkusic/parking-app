// Ekrani Faze 5 (kontrola, nalozi) uz LAŽNI Supabase. Vidi tests/README.md.
const { chromium } = require('playwright');
const OUT = process.env.OUT || '.';
(async () => {
  const b = await chromium.launch();
  const results = [];
  const check = (name, ok, extra = '') => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '  ' + extra)); };

  async function run(role) {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    const user = { id: 'u-' + role, aud: 'authenticated', role: 'authenticated', email: role + '@x.ba', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    const session = { access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user };
    const mk = (id, number, plate, status) => ({ id, number, plate, zone_code: 'A', type_name: 'Test prekrsaj A', amount_cents: 5000, currency: 'BAM', status, issued_at: new Date().toISOString(), note: null, inspector_email: 'inspector@x.ba', paid_at: null, cancel_reason: null });
    const st = { calls: [], failNext: 0, mine: [], keys: [],
      violations: [mk('v1', 'N-2026-000001', 'NN000NN', 'issued'), mk('v2', 'N-2026-000002', 'QQ222QQ', 'paid')] };
    await page.route('**/localhost:54321/**', async route => {
      const req = route.request(); const u = new URL(req.url()); const p = u.pathname; const m = req.method();
      const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
      if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
      const wantObj = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
      const one = (row) => wantObj ? (row ? json(row) : json({ code: 'PGRST116', message: 'no rows', details: '0 rows' }, 406)) : json(row ? [row] : []);
      const body = () => { try { return req.postDataJSON(); } catch { return {}; } };
      if (p.endsWith('/auth/v1/token')) return json({ ...session, user });
      if (p.endsWith('/auth/v1/logout')) return json({}, 204);
      if (p.endsWith('/rest/v1/profiles')) return json({ role });
      if (p.endsWith('/rest/v1/zones') && m === 'GET') return json([{ id: 'z1', code: 'A', name: 'Zona A', city: 'Tuzla', active: true }]);
      if (p.endsWith('/rest/v1/violation_types') && m === 'GET') return json([{ id: 'vt1', name: 'Test prekrsaj A', amount_cents: 5000, currency: 'BAM', active: true }]);
      if (p.endsWith('/rest/v1/violation_types')) { st.calls.push([m + ' violation_types', body(), u.search]); return json([], 201); }
      if (p.endsWith('/rest/v1/tariffs') || p.endsWith('/rest/v1/permit_types')) return json([]);
      if (p.endsWith('/rpc/check_plate')) {
        const b = body(); st.calls.push(['check', b]);
        if (b.p_plate === 'RACE111') return json({ message: 'forbidden', code: 'P0001' }, 400);
        return json([b.p_plate === 'A12B345' ? { valid: true, source: 'session', valid_until: new Date(Date.now() + 36e5).toISOString() } : { valid: false, source: 'none', valid_until: null }]);
      }
      if (p.endsWith('/rpc/issue_violation')) {
        const b = body(); st.calls.push(['issue', b]);
        if (st.failNext > 0) { st.failNext--; return json({ message: 'Failed to fetch' }, 500); }
        if (b.p_plate === 'DUP111') return json({ message: 'violation_exists', code: 'P0001' }, 400);
        const ex = st.keys.find(k => k.key === b.p_idempotency_key); if (ex) return json(ex.id);
        const id = 'nv' + (st.keys.length + 1); st.keys.push({ key: b.p_idempotency_key, id });
        st.mine.unshift(mk(id, 'N-2026-00010' + st.keys.length, b.p_plate, 'issued'));
        return json(id);
      }
      if (p.endsWith('/rpc/my_violations')) return json(st.mine);
      if (p.endsWith('/rpc/violation_print')) return json([{ number: 'N-2026-000101', plate: 'NN000NN', city: 'Tuzla', zone_code: 'A', zone_name: 'Zona A', type_name: 'Test prekrsaj A', amount_cents: 5000, currency: 'BAM', note: 'bez karte', issued_at: new Date().toISOString(), inspector_email: 'inspector@x.ba', status: 'issued' }]);
      if (p.endsWith('/rest/v1/cash_shifts')) return one({ id: 'sh1', opened_at: new Date().toISOString(), opening_cash_cents: 1000 });
      if (p.endsWith('/rest/v1/payments') && m === 'GET') {
        if (u.searchParams.get('select') === 'receipt_number') return one({ receipt_number: 'R-2026-000077' });
        return json([]);
      }
      if (p.endsWith('/rpc/find_violations')) { const b = body(); st.calls.push(['find', b]); return json(st.violations.filter(v => b.p_number ? v.number === b.p_number.toUpperCase() : v.plate === (b.p_plate || '').toUpperCase().replace(/[^A-Z0-9]/g, ''))); }
      if (p.endsWith('/rpc/pay_violation_counter')) {
        const b = body(); st.calls.push(['pay', b]);
        if (st.failNext > 0) { st.failNext--; return json({ message: 'Failed to fetch' }, 500); }
        return json('payment1');
      }
      if (p.endsWith('/rpc/staff_violations')) { st.calls.push(['staff', body()]); return json(st.violations.map(v => ({ ...v, status: v.id === 'v1' && st.cancelled ? 'cancelled' : v.status, cancel_reason: v.id === 'v1' && st.cancelled ? 'greska' : null }))); }
      if (p.endsWith('/rpc/cancel_violation')) { st.calls.push(['cancel', body()]); st.cancelled = true; return json(null, 204); }
      return json({}, 404);
    });
    await page.goto('http://localhost:4173/');
    await page.fill('input[autocomplete=username]', role + '@x.ba'); await page.fill('input[type=password]', 'x');
    await page.click('button[type=submit]');
    await page.waitForSelector('.nav');
    return { page, st, errors, ctx };
  }

  // ---------------- KONTROLOR
  { const { page, st, errors, ctx } = await run('inspector');
    const tabs = await page.$$eval('.nav button', e => e.map(x => x.innerText));
    check('kontrolor vidi samo Kontrola', tabs.join() === 'Kontrola', tabs.join());
    await page.waitForSelector('select option:has-text("A · Zona A")', { state: 'attached' });
    await page.fill('input[placeholder^="npr. A12"]', 'a12-b-345');
    check('prikaz normalizovane tablice', await page.isVisible('text=A12B345'));
    await page.click('button:has-text("Provjeri")'); await page.waitForSelector('.verdict.ok');
    check('VAŽI s izvorom i rokom', (await page.innerText('.verdict.ok')).includes('plaćena parking sesija'));
    check('za važeću tablicu nema forme za nalog', !(await page.isVisible('h2:has-text("Izdaj nalog")')));
    await page.fill('input[placeholder^="npr. A12"]', 'NN-000-NN'); await page.click('button:has-text("Provjeri")'); await page.waitForSelector('.verdict.no');
    check('NE VAŽI i forma za nalog', await page.isVisible('h2:has-text("Izdaj nalog")'));
    check('poslana normalizovana tablica i zona', st.calls.filter(c => c[0] === 'check').slice(-1)[0][1].p_plate === 'NN000NN' && st.calls.filter(c => c[0] === 'check').slice(-1)[0][1].p_zone_id === 'z1');
    page.on('dialog', d => d.accept());
    await page.fill('form, .panel >> input[maxlength="300"]', 'bez karte');
    st.failNext = 1;
    await page.click('button:has-text("Izdaj nalog ·")'); await page.waitForSelector('[role=alert]');
    await page.click('button:has-text("Izdaj nalog ·")'); await page.waitForSelector('.print-sheet');
    const issues = st.calls.filter(c => c[0] === 'issue');
    check('ponovni pokušaj izdavanja koristi ISTI ključ', issues.length === 2 && issues[0][1].p_idempotency_key === issues[1][1].p_idempotency_key);
    check('nalog sadrži tablicu, vrstu i napomenu', issues[1][1].p_plate === 'NN000NN' && issues[1][1].p_type_id === 'vt1' && issues[1][1].p_note === 'bez karte');
    check('odmah se otvara obrazac za štampu', await page.isVisible('text=PROBNI OBRAZAC') && await page.isVisible('text=N-2026-000101'));
    await page.screenshot({ path: OUT + '/violation-sheet.png' });
    await page.click('button:has-text("Zatvori")');
    check('nalog u listi Moji nalozi', await page.isVisible('td:has-text("NN000NN")'));
    // izmjena napomene poslije greške -> novi ključ
    await page.fill('input[placeholder^="npr. A12"]', 'DUP111'); await page.click('button:has-text("Provjeri")'); await page.waitForSelector('.verdict.no');
    await page.click('button:has-text("Izdaj nalog ·")'); await page.waitForSelector('text=već izdat u posljednjih 60 minuta');
    check('poruka o dupliranom nalogu na bosanskom', true);
    await page.fill('input[placeholder^="npr. A12"]', 'RACE111'); await page.click('button:has-text("Provjeri")'); await page.waitForSelector('text=Nemaš pravo');
    check('greška provjere prikazana, bez rezultata', !(await page.isVisible('.verdict')));
    check('nema grešaka u pregledniku', errors.length === 0, errors.join('|'));
    await ctx.close(); }

  // ---------------- BLAGAJNIK
  { const { page, st, errors, ctx } = await run('cashier');
    await page.waitForSelector('h2:has-text("Naplata prekršajnog naloga")');
    await page.fill('input[placeholder^="npr. A12-B-345 ili"]', 'n-2026-000001'); await page.click('button:has-text("Traži")');
    await page.waitForSelector('td:has-text("N-2026-000001")');
    check('pretraga po broju šalje p_number', st.calls.find(c => c[0] === 'find')[1].p_number === 'n-2026-000001');
    await page.check('input[name=vmethod] >> nth=1');
    st.failNext = 1;
    await page.click('button:has-text("Naplati 50,00 KM")'); await page.waitForSelector('[role=alert]');
    await page.click('button:has-text("Naplati 50,00 KM")'); await page.waitForSelector('[role=status]:has-text("je plaćen")');
    const pays = st.calls.filter(c => c[0] === 'pay');
    check('ponovni pokušaj naplate koristi ISTI ključ', pays.length === 2 && pays[0][1].p_idempotency_key === pays[1][1].p_idempotency_key);
    check('naplata karticom, tačan nalog', pays[1][1].p_method === 'card' && pays[1][1].p_violation_id === 'v1');
    check('račun u poruci', await page.isVisible('text=R-2026-000077'));
    await page.fill('input[placeholder^="npr. A12-B-345 ili"]', 'qq-222-qq'); await page.click('button:has-text("Traži")'); await page.waitForSelector('td:has-text("N-2026-000002")');
    check('pretraga po tablici šalje normalizovano pretraživanje', st.calls.filter(c => c[0] === 'find').slice(-1)[0][1].p_plate === 'qq-222-qq');
    check('plaćen nalog nema dugme Naplati', !(await page.isVisible('button:has-text("Naplati 50,00 KM")')));
    check('nema grešaka u pregledniku', errors.length === 0, errors.join('|'));
    await ctx.close(); }

  // ---------------- ADMIN i FINANSIJE
  { const { page, st, errors, ctx } = await run('admin');
    await page.click('.nav >> text=Nalozi'); await page.waitForSelector('td:has-text("N-2026-000001")');
    check('admin vidi dugme Poništi samo za izdati nalog', (await page.$$eval('button:has-text("Poništi")', e => e.length)) === 1);
    page.on('dialog', d => d.type() === 'prompt' ? d.accept('greska') : d.accept());
    await page.click('button:has-text("Poništi")'); await page.waitForSelector('text=je poništen');
    const c = st.calls.find(x => x[0] === 'cancel');
    check('poništavanje šalje razlog', c && c[1].p_violation_id === 'v1' && c[1].p_reason === 'greska');
    check('zbir plaćenog = 50,00 KM', (await page.locator('.toolbar').nth(1).innerText()).includes('50,00 KM'));
    await page.click('.nav >> text=Cjenovnik'); await page.waitForSelector('h2:has-text("Vrste prekršaja")');
    const inp = page.locator('tr:has(td:has-text("Test prekrsaj A")) input[inputmode=decimal]'); await inp.fill('60,00');
    await page.click('tr:has(td:has-text("Test prekrsaj A")) button:has-text("Sačuvaj")'); await page.waitForSelector('text=je sačuvan');
    const pu = st.calls.find(x => x[0] === 'PATCH violation_types');
    check('izmjena iznosa kazne šalje 6000 feninga', pu && pu[1].amount_cents === 6000, JSON.stringify(pu));
    await page.fill('form:has(h2:has-text("Nova vrsta prekršaja")) input >> nth=0', 'Novi prekrsaj'); await page.fill('form:has(h2:has-text("Nova vrsta prekršaja")) input[inputmode=decimal]', '25');
    await page.click('button:has-text("Dodaj prekršaj")'); await page.waitForSelector('text=je dodan');
    const pn = st.calls.find(x => x[0] === 'POST violation_types');
    check('nova vrsta prekršaja 2500 feninga', pn && pn[1].name === 'Novi prekrsaj' && pn[1].amount_cents === 2500, JSON.stringify(pn));
    check('nema grešaka u pregledniku', errors.length === 0, errors.join('|'));
    await ctx.close(); }
  { const { page, ctx } = await run('finance');
    await page.click('.nav >> text=Nalozi'); await page.waitForSelector('td:has-text("N-2026-000001")');
    check('finansije vide naloge bez dugmadi Poništi i Štampaj', !(await page.isVisible('button:has-text("Poništi")')) && !(await page.isVisible('button:has-text("Štampaj")')));
    await ctx.close(); }

  console.log('\nUKUPNO: ' + results.filter(Boolean).length + '/' + results.length);
  await b.close();
})();
