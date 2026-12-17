# CLAUDE.md — Поклик Підземелля (callofdungeons)

CLAUDE.md v8, 17.12.2026. Based on `PROJECT_SPEC_v32`, `DATA_MODEL_v12`, `DESIGN_SYSTEM_v13`, `RULES_TESTS_v3`, `firestore_v2.rules`.

## 1. What this is

Mobile-first web app (PWA) for tabletop RPG players and game masters. D&D 5e first. A character sheet is built from blocks; the master («майстер») sees players' sheets live, read-only.

- **Current version: 0.1.** Build only what the spec marks as 0.1. Do not add anything from 0.2+ (combat, applied states (the master's ⚑ layer), notes, log, bestiary, records) without the owner's decision. Later features keep only placeholders the spec describes (greyed menu items / settings rows with a version tag).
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
| `design/` | copies of the Claude Design canvases: `design-system/` (tokens, components), `sheet-0.1/`, `screens-0.1/`, `logo-0.1/`. How to read them: `docs/design/README.md` |

- If documents conflict, the spec wins; **state the conflict and ask** before coding around it.
- Read only the section you need (search, don't read whole files).
- **Mockups:** before building a screen, open its artboards in `docs/design/` (`*.dc.html` is plain HTML with inline styles and SVG; `canvas.json` gives artboard titles). Take values from tokens, not from hex in the mockup. Priority: spec → design system → mockups. Known mismatches are listed in `docs/design/README.md`.
- Do not edit `docs/` — Claude in the project chat updates it with separate PRs (documents and canvas copies). Propose doc changes in the PR description instead.

## 3. Stack and commands

- **React + Vite + TypeScript** (strict).
- **Styles:** `tokens.css` from the design system (CSS variables) + **CSS Modules** per component. No Tailwind, no CSS-in-JS. Never hardcode colors/sizes — use tokens (`var(--accent)`, `var(--space-4)`).
- **Routing:** React Router. Firebase Hosting already rewrites `**` → `/index.html`.
- **Data:** Firebase JS SDK (Firestore, Auth) with **thin custom hooks** over `onSnapshot` (e.g. `useCharacter`, `useCampaignMembers`). The Firestore offline cache is the only cache — no TanStack Query, no Redux copies of server data.
- **Auth:** Google (Google Identity Services button, dark theme, result passed to Firebase) + email link. No passwords. The GIS slot uses `color-scheme: light` (else the iframe gets a white frame). Our own Google button replaces GIS **before 1.0**, not now (spec розд. 17).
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
docs/design/              copies of Claude Design canvases (read-only for you)
.claude/skills/           project skills (see розд. 7)
firestore.rules           access rules (= docs/firestore_v*.rules)
tests/rules.test.js       rules tests (68; 76 after the «Стани» PR), names start with test-case ID
src/
  app/                    router, providers, layout
  screens/<Screen>/       one folder per screen: Screen.tsx, Screen.module.css, tests
  components/<Comp>/      design-system components (Button, Field, Card, BottomSheet…); Logo «Брама», Ornament «Кам'яна брама»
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

1. **System blocks** live in `sheet/public.system`: `hp`, `ac`, `passivePerception`, `initiativeBonus`, `conditions` (block «Стани»: `data` = `{ items: string[], exhaustion: 0–6 }`, always `dynamic`, never locked; spec розд. 3). The app checks each condition name (trimmed, 1–30 chars), duplicates case-insensitively, max 20, and no custom «Виснаження» — the rules cannot iterate the list. Their position is in the block itself (`tabId`, `order`). Regular blocks live in `tabs.{tabId}.blocks` (map by id, not array).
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
8. Applied states (`appliedStates`), combat, notes, log, bestiary are fully closed in 0.1. The player's own states (block «Стани», `system.conditions`) are 0.1.
9. Master queries for characters/memberships **must filter by `campaignId`**.
10. **Hiding is done by rules, not UI:** private blocks go to `sheet/private`, which the master cannot read. Never fetch hidden data and filter it in the UI.
11. Field limits (UI and rules count the same way, by characters): campaign name 1–60, person/character name 1–40, class 0–40, race 0–30, level integer 1–20. Trim edge spaces before writing; empty after trim = empty.
12. **Offline from day one:** Firestore persistent cache on. Creating a character/campaign and restoring from file work offline. Adding by code, removing a player, renaming the profile, deleting a campaign, and sign-in need the network — disable with an explanation. A write rejected on sync must remove the item and show a message (scheme 20C), never fail silently.
13. **No formulas in the sheet.** Exceptions only: total inventory weight (0.5) and death-save reset. **Temp HP in 0.1:** the HP ± buttons change only current HP; the player types temp HP by hand; the app never subtracts, clears or compares temp HP. Death saves appear at current HP = 0 even if temp HP > 0 (expected in 0.1). D&D temp-HP automation is an open question for 0.2 (spec розд. 3, розд. 9 question 34). **No rest buttons** (short/long rest) and no character portrait: the master says what recovers, the player edits values (spec розд. 3, «Чого в застосунку немає»).
14. Every document has `schemaVersion`. Backup JSON has a format version and is validated on restore (all five system blocks present and public, limits respected; exception: a backup without `conditions` is completed with an empty «Стани» block `{ items: [], exhaustion: 0 }` in «Бій» after the other system blocks; missing any other system block, or `conditions` in the private part, means a corrupt file). Restoring the same file twice creates a duplicate character — no duplicate guard in 0.1, the player deletes the extra one (spec розд. 10). Restore always creates a **new** character (new id, new code, no campaign).
15. **Regular `list` block items** are objects (DATA_MODEL розд. 3): row `{ kind: "row", mark: null | "none" | "proficient" | "expertise", name, value }` (value is text as typed, `""` = empty; the mark never changes the value) or header `{ kind: "header", name }`. Tapping a mark cycles `none` → `proficient` → `expertise` → `none`; `null` stays. Read legacy string items as `{ kind: "row", mark: null, name, value: "" }` and write the new shape on the next change. Rules do not check rows — the app validates. **Limits** (owner's decision 17.12.2026): row name and header text 1–30 chars (trimmed), value 0–10 chars, at most 50 items per block headers included (`LIST_LIMITS`). In «Збірка» each row has name and value fields, a «Позначка» switch (on = `"none"`, off = `null`) and delete; below the block «+ рядок» and «+ заголовок» (disabled at 50 with «Не більше 50 рядків»). **In «Гра» a dynamic list changes only `mark` and `value`**; rows and headers are added, renamed and deleted only in «Збірка». Mark icons: Lucide `circle` / filled `circle` / filled `diamond` (not Tabler `diamond-filled`). `system.conditions.items` stay plain strings.
16. **Minimal block set** of a new character (spec розд. 3): tabs `combat` «Бій», `skills` «Навички», `notes` «Нотатки»; in «Бій» the five system blocks (order 0–4) then regular grid «Характеристики» (static, unlocked, six cells СИЛ…ХАР with empty value and note); in «Навички» regular list «Навички» (static, unlocked): headers СИЛ, СПР, ІНТ, МУД, ХАР with the 18 skills under them, alphabetical inside a group, all `mark: "none"`, empty values — exact names and order in spec розд. 3. Both live in `sheet/public`. Existing characters and restored backups are not changed.

## 6. UI rules

- Mobile first (390 px), then tablet layouts from the design system (left column 380 px / 320 px).
- Theme «Таверна», dark only. Tokens and components from `DESIGN_SYSTEM_v*`.
- Every screen has states: **empty, loading (skeleton), error, offline** — plus the extra states listed in the spec for that screen.
- Tap targets ≥ 44 px. Text contrast ≥ 4.5:1. Color is never the only signal.
- Form action buttons are always enabled; validate on press, error under the field, focus the field.
- Long names truncate to one line with ellipsis; screen readers get the full text.
- Terms only from the spec glossary (розд. 19): ХП, КЗ, Пас. уваж., «Гра» / «Збірка», «прибрати гравця», «код персонажа», etc. No emoji in UI text.
- Logo «Брама» (`src/components/Logo`) and ornament «Кам'яна брама» (`src/components/Ornament`: VaultArch, BrickWall, Divider, CornerOrnament) are in code; reuse them. The ornament is decorative only (`aria-hidden`, no taps) and appears only where spec розд. 20 says (login, empty states, divider in profile). The EmptyVault arch is not in code yet: take it from `docs/design/logo-0.1/OrnScreens.dc.html` and DESIGN_SYSTEM розд. 6. The «Екрани 0.1» canvas still shows placeholders for logo, ornament and the Google button — the spec wins.

## 7. Workflow

- Never commit to `main` directly. Branch → PR → GitHub Actions → **you merge your own PR** when all of these hold:
  - every check in the PR is green (unit, e2e, build, preview; rules tests if they ran);
  - the PR has no open question for the owner;
  - the PR does not weaken `firestore.rules` (such a PR only the owner merges).
  After merging, check that «Deploy to Firebase Hosting on merge» succeeded and report the result in the PR (or to the owner). If a check fails, fix it or ask; never merge red.
- Merge to `main` deploys to Firebase Hosting (`firebase-hosting-merge.yml`); PRs get a preview channel (`firebase-hosting-pull-request.yml`). Both run `npm ci && npm run build` before deploy; `dist/` is git-ignored.
- Rules tests run on changes to rules, tests or dependencies (`rules-tests.yml`). App unit and e2e tests run as separate jobs in `app-tests.yml` on every PR.
- Small PRs, one feature or screen group each. PR description: what changed, which spec sections, acceptance criteria covered, open questions.
- Secrets (service accounts, `.env`) are never committed. Firebase web config is public by design and may live in code.
- **Skills:** only the six Firebase skills in `.claude/skills/` (`firebase-basics`, `firebase-auth-basics`, `firebase-firestore`, `firestore-rules-creation`, `firebase-security-rules-auditor`, `firebase-hosting-basics`). Do not add others without the owner's decision; `frontend-design` and `webapp-testing` were rejected (they push away from the approved design system and towards Python tests). Tests are TypeScript only.

## 8. Tests and acceptance

- For every feature list **acceptance criteria and edge cases**: offline, deletion, foreign user, interrupted operation. Use the criteria already in the spec; add missing ones in the PR.
- Test-case format: **ID / preconditions / steps / expected**.
- Any change to `firestore.rules` → update `tests/rules.test.js`; all tests must pass on the emulator. Rules are never weakened to make the app work — fix the app or ask.
- App-level edge cases from `RULES_TESTS_v*` (offline rejection, interrupted campaign deletion, remove-and-return while offline, no unlink notice on a new device) need app tests.

## 9. Don'ts

- No features outside 0.1. No Cloud Functions, Cloud Storage, server code.
- No hiding via UI only. No formulas. No unit conversion.
- No editing `docs/`. No direct commits to `main`. No merging with red checks or a weakened `firestore.rules`.
- No second client cache over Firestore. No hardcoded design values.

## 10. Changelog

| Version | Date | Changes |
| --- | --- | --- |
| v1 | 16.12.2026 | First version: stack, layout, data rules, UI rules, workflow, tests, don'ts |
| v2 | 16.12.2026 | App scaffolded (PR #4): full command list; hosting workflows build before deploy, `dist/` ignored; unit and e2e jobs in `app-tests.yml`. Based on `PROJECT_SPEC_v25`, `DESIGN_SYSTEM_v10` |
| v3 | 16.12.2026 | Mockups in `docs/design/` and how to use them (розд. 2); `docs/` updated by Claude from the project chat via PRs; Claude Code merges its own PR when checks are green (розд. 7); project skills: six Firebase skills only (розд. 7); logo and ornament are in code, GIS slot `color-scheme: light`, own Google button before 1.0 (розд. 3, 6). Based on `PROJECT_SPEC_v26` |
| v4 | 16.12.2026 | Block «Стани» is the fifth system block `conditions` (розд. 5.1, 5.8, 5.14); `docs/firestore_v2.rules` and tests R-SHT-13–20 (appendix of `RULES_TESTS_v3`) go into code in one PR with the app changes (spec розд. 15, plan item 1a). Based on `PROJECT_SPEC_v28` |
| v5 | 16.12.2026 | Temp HP in 0.1 are manual: ± change only current HP, no automation (розд. 5.13). Based on `PROJECT_SPEC_v29` |
| v6 | 16.12.2026 | List rows with mark / value and group headers (розд. 5.15); minimal block set with «Характеристики» and «Навички» (розд. 5.16); no rest buttons, no portrait (розд. 5.13). Based on `PROJECT_SPEC_v30`, `DATA_MODEL_v10` (plan item 1b) |
| v7 | 17.12.2026 | List limits 30 / 10 / 50, «Збірка» controls («+ рядок», «+ заголовок», «Позначка» switch), «Гра» changes only mark and value, Lucide mark icons (розд. 5.15). Based on `PROJECT_SPEC_v31`, `DATA_MODEL_v11`, `DESIGN_SYSTEM_v13`; plan item 1b done (PR #21), next 3b |
| v8 | 17.12.2026 | Restore: backup without `conditions` gets an empty «Стани» block; duplicates from repeated restore are allowed (розд. 5.14). Based on `PROJECT_SPEC_v32`, `DATA_MODEL_v12` |
