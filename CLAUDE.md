# CLAUDE.md — Поклик Підземелля (callofdungeons)

CLAUDE.md v2, 16.12.2026. Based on `PROJECT_SPEC_v25`, `DATA_MODEL_v8`, `DESIGN_SYSTEM_v10`, `RULES_TESTS_v2`, `firestore_v1.rules`.

## 1. What this is

Mobile-first web app (PWA) for tabletop RPG players and game masters. D&D 5e first. A character sheet is built from blocks; the master («майстер») sees players' sheets live, read-only.

- **Current version: 0.1.** Build only what the spec marks as 0.1. Do not add anything from 0.2+ (combat, applied states, notes, log, bestiary, records) without the owner's decision. Later features keep only placeholders the spec describes (greyed menu items / settings rows with a version tag).
- Principle «живе спілкування за столом»: the app supports the live table, it does not replace talking. No request/approval buttons where people can agree by voice.
- Owner works **only from a phone**. No local machine. All checks run in your environment and in GitHub Actions.
- Owner makes decisions. If a task needs a product decision not covered by the docs, ask one question with options before coding.

## 2. Sources of truth (`docs/`)

Only the **highest version number** of each document is current; older ones are archive.

| Document | Truth for |
| --- | --- |
| `PROJECT_SPEC_v*` | what we build, feature versions, acceptance criteria, glossary (розд. 19), open questions (розд. 9). **Wins all conflicts.** |
| `DATA_MODEL_v*` | collections, fields, who can do what, scenarios, risks |
| `DESIGN_SYSTEM_v*` | tokens, fonts, components, screen states, icons, layout |
| `RULES_TESTS_v*` | access-rule test cases, developer notes |
| `firestore_v*.rules` | copy of `firestore.rules` |
| `wireframes_v*.html`, `wireflow_v*.html` | screens, transitions. For screens drawn on the «Екрани 0.1» canvas, the spec + canvas win (see spec header) |

- If documents conflict, the spec wins; **state the conflict and ask** before coding around it.
- Read only the section you need (search, don't read whole files).
- Do not edit `docs/` — the owner maintains them in the Claude project. Propose doc changes in the PR description instead.

## 3. Stack and commands

- **React + Vite + TypeScript** (strict).
- **Styles:** `tokens.css` from the design system (CSS variables) + **CSS Modules** per component. No Tailwind, no CSS-in-JS. Never hardcode colors/sizes — use tokens (`var(--accent)`, `var(--space-4)`).
- **Routing:** React Router. Firebase Hosting already rewrites `**` → `/index.html`.
- **Data:** Firebase JS SDK (Firestore, Auth) with **thin custom hooks** over `onSnapshot` (e.g. `useCharacter`, `useCampaignMembers`). The Firestore offline cache is the only cache — no TanStack Query, no Redux copies of server data.
- **Auth:** Google (Google Identity Services button, dark theme, result passed to Firebase) + email link. No passwords.
- **PWA:** `vite-plugin-pwa`; app shell cached by the service worker.
- **Icons:** `lucide-react` (main), `@tabler/icons-react` (fallback, stroke 1.75). Import individually so only used icons ship. Keep ISC (Lucide) and MIT (Tabler) license files in the repo.
- **Fonts:** Alegreya + Manrope via `@fontsource`, bundled (must work offline).
- **Tests:** Vitest + Testing Library (logic, components); Playwright against the emulator (offline, batches, interrupted operations); rules tests in `tests/rules.test.js`.
- **No Cloud Functions, no Cloud Storage** (paid plan). Backup is a JSON file on the device.

Commands:

```
npm ci
npm run dev         # Vite dev server
npm run build       # tsc -b + vite build → dist/ (not committed)
npm run typecheck   # tsc -b
npm test            # starts Firestore emulator (project demo-callofdungeons) and runs rules tests (vitest.config.js)
npm run test:unit   # Vitest + Testing Library, src/**/*.test.tsx (vite.config.ts)
npm run test:e2e    # starts Auth + Firestore emulators, Playwright e2e/ against the production build (vite preview)
npm run icons       # renders PWA PNG icons and favicon from public/icons/brama.svg («Брама»)
```

Emulators: Firestore 8080, Auth 9099 (`firebase.json`). Real Firebase project ID: `callofdungeons` (`callofdungeons.web.app`).

## 4. Repository layout (target)

```
CLAUDE.md
docs/                     project documents (read-only for you)
firestore.rules           access rules (= docs/firestore_v*.rules)
tests/rules.test.js       68 rules tests, names start with test-case ID
src/
  app/                    router, providers, layout
  screens/<Screen>/       one folder per screen: Screen.tsx, Screen.module.css, tests
  components/<Comp>/      design-system components (Button, Field, Card, BottomSheet…)
  data/                   firebase init, hooks, batch operations (one module per scenario)
  domain/                 pure types and logic (code format, validation, sheet shape)
  styles/tokens.css       copied from design system, do not edit values here
  strings/uk.ts           all UI texts in Ukrainian
e2e/                      Playwright tests
public/                   icons (Брама), manifest assets
.github/workflows/        CI
```

Code identifiers, file names, Firestore fields and code comments: **English**. UI text: **Ukrainian**, exactly as in the spec/design system.

## 5. Data rules (must follow, or the rules will reject writes)

1. **System blocks** live in `sheet/public.system`: `hp`, `ac`, `passivePerception`, `initiativeBonus`. Their position is in the block itself (`tabId`, `order`). Regular blocks live in `tabs.{tabId}.blocks` (map by id, not array).
2. **Lock only on static blocks.** Rules check this only for system blocks; the app must enforce it for all blocks. Switching a block to `dynamic` sets `locked: false` in the same write.
3. Units: `distanceUnit` is `m`/`ft`, `weightUnit` is `kg`/`lb`. Only the label changes, numbers are never converted.
4. **Character code:** 8 chars from `A–H J K M N P–Z 2–9` (no O, 0, I, 1, L). Stored without dash (`N4RXK7QM`), shown as `N4RX-K7QM`. Input auto-fixes: uppercase, dash after 4th char, O→0, I→1, strip spaces.
5. Character documents **always** have `campaignId` and `unlinkReason` (may be `null`).
6. **Batches** (one `writeBatch`, or the rules reject):
   - create campaign: campaign + master membership;
   - create / restore character: character + code + public sheet (+ private if needed);
   - rename character / change class or level: character + code `preview`;
   - change HP: `sheet/public.system.hp.data` + `characters.summary.hp` + `lastChangedAt`; if HP > 0, reset death saves in the same write;
   - add character: membership + character `campaignId` + code `campaignId`;
   - replace character: unlink old (character + code) + membership + link new (character + code);
   - remove player: delete membership + unlink character + code;
   - delete character: both sheets + character + code;
   - change display name: user + all own memberships + all own codes (codes found via own characters' `characterCode`, listing codes is forbidden).
7. **Delete campaign order:** each player as a separate «remove» batch with `unlinkReason: campaignDeleted`, then master membership + campaign. A repeated delete must finish an interrupted one.
8. States, combat, notes, log, bestiary are fully closed in 0.1.
9. Master queries for characters/memberships **must filter by `campaignId`**.
10. **Hiding is done by rules, not UI:** private blocks go to `sheet/private`, which the master cannot read. Never fetch hidden data and filter it in the UI.
11. Field limits (UI and rules count the same way, by characters): campaign name 1–60, person/character name 1–40, class 0–40, race 0–30, level integer 1–20. Trim edge spaces before writing; empty after trim = empty.
12. **Offline from day one:** Firestore persistent cache on. Creating a character/campaign and restoring from file work offline. Adding by code, removing a player, renaming the profile, deleting a campaign, and sign-in need the network — disable with an explanation. A write rejected on sync must remove the item and show a message (scheme 20C), never fail silently.
13. **No formulas in the sheet.** Exceptions only: total inventory weight (0.5) and death-save reset.
14. Every document has `schemaVersion`. Backup JSON has a format version and is validated on restore (all four system blocks present and public, limits respected). Restore always creates a **new** character (new id, new code, no campaign).

## 6. UI rules

- Mobile first (390 px), then tablet layouts from the design system (left column 380 px / 320 px).
- Theme «Таверна», dark only. Tokens and components from `DESIGN_SYSTEM_v*`.
- Every screen has states: **empty, loading (skeleton), error, offline** — plus the extra states listed in the spec for that screen.
- Tap targets ≥ 44 px. Text contrast ≥ 4.5:1. Color is never the only signal.
- Form action buttons are always enabled; validate on press, error under the field, focus the field.
- Long names truncate to one line with ellipsis; screen readers get the full text.
- Terms only from the spec glossary (розд. 19): ХП, КЗ, Пас. уваж., «Гра» / «Збірка», «прибрати гравця», «код персонажа», etc. No emoji in UI text.
- Logo «Брама», ornament «Кам'яна брама», EmptyVault arch and the Google button are **not yet on the canvases** — build them from the design system and spec розд. 17, 20.

## 7. Workflow

- Never commit to `main`. Branch → PR → GitHub Actions → owner merges.
- Merge to `main` deploys to Firebase Hosting (`firebase-hosting-merge.yml`); PRs get a preview channel (`firebase-hosting-pull-request.yml`). Both run `npm ci && npm run build` before deploy; `dist/` is git-ignored.
- Rules tests run on changes to rules, tests or dependencies (`rules-tests.yml`). App unit and e2e tests run as separate jobs in `app-tests.yml` on every PR.
- Small PRs, one feature or screen group each. PR description: what changed, which spec sections, acceptance criteria covered, open questions.
- Secrets (service accounts, `.env`) are never committed. Firebase web config is public by design and may live in code.

## 8. Tests and acceptance

- For every feature list **acceptance criteria and edge cases**: offline, deletion, foreign user, interrupted operation. Use the criteria already in the spec; add missing ones in the PR.
- Test-case format: **ID / preconditions / steps / expected**.
- Any change to `firestore.rules` → update `tests/rules.test.js`; all tests must pass on the emulator. Rules are never weakened to make the app work — fix the app or ask.
- App-level edge cases from `RULES_TESTS_v*` (offline rejection, interrupted campaign deletion, remove-and-return while offline, no unlink notice on a new device) need app tests.

## 9. Don'ts

- No features outside 0.1. No Cloud Functions, Cloud Storage, server code.
- No hiding via UI only. No formulas. No unit conversion.
- No editing `docs/`. No direct commits to `main`.
- No second client cache over Firestore. No hardcoded design values.

## 10. Changelog

| Version | Date | Changes |
| --- | --- | --- |
| v1 | 16.12.2026 | First version: stack, layout, data rules, UI rules, workflow, tests, don'ts |
| v2 | 16.12.2026 | App scaffolded (PR #4): full command list; hosting workflows build before deploy, `dist/` ignored; unit and e2e jobs in `app-tests.yml`. Based on `PROJECT_SPEC_v25`, `DESIGN_SYSTEM_v10` |
