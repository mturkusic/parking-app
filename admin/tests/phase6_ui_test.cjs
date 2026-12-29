// Izmjena zone (oznaka, grad, naziv) i prikaz na telefonu uz LAŽNI Supabase. Vidi tests/README.md.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + x)); };
  const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'admin@x.ba', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const session = { access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user };
  async function open(viewport, patches, failPatch) {
    const ctx = await b.newContext({ viewport });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.route('**/localhost:54321/**', async route => {
      const req = route.request(); const p = new URL(req.url()).pathname; const m = req.method();
      const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
      if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
      if (p.endsWith('/auth/v1/token')) return json({ ...session, user });
      if (p.endsWith('/rest/v1/profiles')) return json({ role: 'admin' });
      if (p.endsWith('/rest/v1/zones') && m === 'PATCH') { patches.push(req.postDataJSON()); return failPatch ? json({ message: 'zone_code_taken', code: 'P0001' }, 400) : json([], 204); }
      if (p.endsWith('/rest/v1/zones')) return json([{ id: 'z1', code: 'A', name: 'Probna zona A', city: 'Tuzla', active: true }]);
      return json([]);
    });
    await page.goto('http://localhost:4173/');
    await page.fill('input[autocomplete=username]', 'admin@x.ba'); await page.fill('input[type=password]', 'lozinka123'); await page.click('button[type=submit]');
    await page.waitForSelector('.nav'); await page.click('.nav button:has-text("Cjenovnik")'); await page.waitForSelector('tbody tr');
    return { page, errs };
  }
  // desktop: izmjena oznake i grada
  let patches = []; let { page, errs } = await open({ width: 1100, height: 900 }, patches, false);
  check('Sacuvaj je ugasen dok nema izmjene', await page.locator('tbody tr').first().locator('button:has-text("Sačuvaj")').isDisabled());
  const row = page.locator('tbody tr').first();
  await row.locator('input[aria-label="Oznaka zone A"]').fill('c');
  await row.locator('input[aria-label="Grad zone A"]').fill('Tuzla Centar');
  await row.locator('button:has-text("Sačuvaj")').click(); await page.waitForTimeout(400);
  check('PATCH nosi grad, VELIKU oznaku, naziv i aktivnost', patches.length === 1 && JSON.stringify(patches[0]) === JSON.stringify({ city: 'Tuzla Centar', code: 'C', name: 'Probna zona A', active: true }), JSON.stringify(patches));
  check('poruka o uspjehu', await page.locator('.success').innerText().then(t => /Zona C je sačuvana/.test(t)).catch(() => false));
  check('nema JS gresaka', errs.length === 0, errs.join('|'));
  // greska iz baze se prikazuje na bosanskom
  patches = []; ({ page, errs } = await open({ width: 1100, height: 900 }, patches, true));
  await page.locator('tbody tr').first().locator('input[aria-label="Oznaka zone A"]').fill('B');
  await page.locator('tbody tr').first().locator('button:has-text("Sačuvaj")').click(); await page.waitForTimeout(400);
  check('duplikat oznake: poruka na bosanskom', await page.locator('.error').innerText().then(t => /već postoji zona s tom oznakom/.test(t)).catch(() => false));
  // telefon: tabela kao kartice, bez vodoravnog klizanja
  patches = []; ({ page, errs } = await open({ width: 390, height: 800 }, patches, false));
  check('telefon: zaglavlje tabele skriveno', !(await page.locator('thead').first().isVisible()));
  check('telefon: celije imaju oznake kolona', (await page.locator('tbody td').first().getAttribute('data-label')) === 'Oznaka');
  check('telefon: nema vodoravnog klizanja stranice', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  check('telefon: meni se prevlaci prstom (nowrap)', (await page.locator('.nav').evaluate(e => getComputedStyle(e).flexWrap)) === 'nowrap');
  await b.close();
  console.log(`\n${res.filter(Boolean).length}/${res.length}`); process.exit(res.every(Boolean) ? 0 : 1);
})();
