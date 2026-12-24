# Testovi panela u pregledniku (lažni Supabase)

Skripte otvaraju panel u Chromiumu (Playwright) i **presreću Supabase pozive lažnim odgovorima**, pa provjeravaju ekrane i ono što panel šalje bazi (ključevi, iznosi u feninzima, tablice). **Ne dokazuju da baza radi**, za to služe testovi u `supabase/tests/`.

```
cd admin
npm install --save-dev playwright        (jednom; pa: npx playwright install chromium)
printf 'VITE_SUPABASE_URL=http://localhost:54321\nVITE_SUPABASE_KEY=test-anon-key\n' > .env.test     (PowerShell: Set-Content .env.test ...)
npx vite build --mode test
npx vite preview --port 4173 --strictPort        (u drugom terminalu)
node tests/phase3_ui_test.cjs                     (ispisuje PASS/FAIL, očekivano 30/30)
node tests/phase2_ui_test.cjs
```
Obriši `.env.test` i `dist` poslije. Bez `.env` se aplikacija sastavi kao ekran "Nedostaje podešavanje", pa je `--mode test` obavezan.
