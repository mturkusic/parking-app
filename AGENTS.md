# AGENTS.md: instructions for any AI assistant or developer continuing this project

You are continuing an existing project. **Do not start over and do not ask the owner what the project is.**
Everything needed is in the repository. Read in this order, then work:

1. `docs/STATUS.md` (what is done, what is unverified, **the next step**)
2. `docs/ROADMAP.md` (phase list with acceptance criteria; do ONE phase at a time)
3. `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/DECISIONS.md`
4. `docs/TESTING.md`, `docs/LEGAL_FISCAL.md` when relevant

`mobile/AGENTS.md` is the Expo template's own note for the mobile app (Expo SDK 58 specifics). Follow it when editing `mobile/`.

## The project in 5 lines

Own parking app for Tuzla, Bosnia and Herzegovina, modelled on the features of ParkON BH but with its own name, design and database.
`mobile/` (Expo, drivers) + `admin/` (Vite/React, staff) + `supabase/` (Postgres, RLS, SECURITY DEFINER functions).
All business rules and security live **in the database**; clients are thin. Payments are **simulated** until a processor is chosen.
Owner: Midhat Turkušić, IT engineer. **Talk to him in Bosnian (ijekavian), simple step-by-step instructions, Windows + VS Code.**
Currency BAM, money as integer cents, timezone Europe/Sarajevo for display.

## Hard rules (never break)

1. **Never** put a Supabase `service_role` / secret key in code, `.env.example`, the apps, logs or chat. Clients use only the anon/publishable key. Never commit `.env`.
2. **Never write to sessions, payments, permits, receipts, audit_log from the client.** Only through the SQL functions. New money/permission logic = new `SECURITY DEFINER` function with `set search_path = public`, a role check first, `write_audit` for staff actions, and `revoke execute ... from public, anon, authenticated` then an explicit grant. `anon` must never be able to execute a SECURITY DEFINER function (the only exception is `email_for_username`, see docs/STATUS.md); `supabase/tests/phase10_test.sql` fails CI if a migration forgets the `revoke`. Never change the live database by hand in the Supabase editor without also adding a numbered migration to the repo.
3. **Migrations are append-only.** Add `supabase/migrations/003_*.sql`, never edit `001`/`002` once the owner has run them (001 is run; 002 is delivered, check `docs/STATUS.md`). Every migration must be idempotent-safe to read and must pass `supabase/tests/run_local_tests.sh`.
4. **Every new SQL function gets tests per role** in `supabase/tests/` (allowed role, forbidden roles, another user's data, anon, repeated request, overlap). Run `bash supabase/tests/run_local_tests.sh` before saying anything works. It must print `FAIL: 0`.
5. **Never claim something works that you did not run.** Use "not verified" in `docs/STATUS.md`. Known unverified: PostGIS zone functions, `auth.users` deletion on real Supabase, panel against a real Supabase project.
6. **Do not invent legal or fiscal facts.** Violation-order form fields and fine amounts come from the owner. Fiscal device commands come from the manufacturer's protocol document, never from guesses. See `docs/LEGAL_FISCAL.md`.
7. **Do not add npm packages casually.** `mobile/` pins exact versions; `react` and `react-dom` must match (19.3.0). After any dependency change run `npm install` from a clean `node_modules`, then `npx tsc --noEmit` (mobile) or `npm run build` (admin).
8. Do not copy ParkON BH's assets, texts, logo or screens. Design comes from `docs/reference/tokens.json` and `components.md`. The `docs/reference/obsolete/` folder is obsolete, do not use it.
9. UI text is Bosnian (ijekavian), clear and short. Keep the red "Probni način" notice while payments are fake.
10. Ask the owner only for things that are really his to decide or provide (listed in `docs/STATUS.md` under "Čekaju se od vlasnika"). For everything else, choose the sensible default, write it in `docs/DECISIONS.md`, and continue.

## Commands

| What | Command |
| --- | --- |
| Database tests | `bash supabase/tests/run_local_tests.sh` |
| Mobile typecheck | `cd mobile && npx tsc --noEmit` |
| Mobile bundle check | `cd mobile && npx expo export --platform android` |
| Admin build (includes typecheck) | `cd admin && npm run build` |
| Run mobile | `cd mobile && npx expo start` |
| Run admin | `cd admin && npm run dev` |

## Definition of done for any task

- Acceptance criteria of the phase in `docs/ROADMAP.md` are met and **checked**, not assumed.
- DB tests pass (`FAIL: 0`); type checks/builds pass.
- `docs/STATUS.md` table and "SLJEDEĆI KORAK" updated; new decisions added to `docs/DECISIONS.md`; changed tables/functions reflected in `docs/DATABASE.md`.
- The owner gets: what changed in one or two sentences, what was NOT verified, and the exact next action he must take (in Bosnian, step by step).
