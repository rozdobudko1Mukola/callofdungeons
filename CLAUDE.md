# CLAUDE.md — Поклик Підземелля (callofdungeons)

Mobile-first PWA for tabletop RPG players and masters («майстер»), D&D 5e first. A character sheet is built from blocks; the master sees players' sheets live, read-only. Live site: `callofdungeons.web.app`.

## Rules of the game

- **Version:** 0.10.6 is released. Current: 0.10.7, `docs/tasks/0.10.7-move-tabs.md`. Next: the group plays, then 1.0. Every version changes `appVersion` in `src/data/config.ts`. Nothing from other versions without the owner's decision.
- Principle «живе спілкування за столом»: no request/approval buttons where people can agree by voice.
- The owner has **only a phone**: run every check yourself or in GitHub Actions.
- Before coding compare the task with `docs/spec/` and `code-rules.md`; name any conflict and ask (`docs/spec/` wins). A product decision not in the docs → ask **one question with options**.
- **Do not edit `docs/`** (the project chat owns it). Propose doc changes in the PR description.

## Read only what the task needs

Start from the task file (`docs/tasks/<version>-<topic>.md`), then:

| Task about | Read |
| --- | --- |
| any data write or query | `docs/data/code-rules.md` (always), then `data/collections.md`, `data/scenarios.md`; sheet documents `data/sheet-data.md` |
| access rules | `firestore.rules`, `docs/data/access.md`, `docs/RULES_TESTS.md` |
| sheet: modes, tabs, tablet | `docs/spec/sheet.md`, `design/components-sheet.md`, `design/layout.md` |
| system blocks: HP, AC, speed, proficiency, death saves | `docs/spec/system-blocks.md`, `design/components-sheet.md` |
| block types, number fields, ⚙, minimal set | `docs/spec/blocks.md` |
| «Список» block | `docs/spec/list-block.md` |
| «Стани» block | `docs/spec/conditions.md` |
| home screen, create forms, field rules | `docs/spec/home.md` |
| sign-in | `docs/spec/login.md` |
| dashboard, read-only sheet | `docs/spec/dashboard.md` |
| campaign settings, players, conditions list | `docs/spec/campaign.md` |
| add or replace by code | `docs/spec/add-character.md` |
| profile, sheet menu, unlink notice, delete | `docs/spec/profile.md` |
| backup files, restore | `docs/spec/backup.md` |
| combat | `docs/spec/combat.md`; preparation `docs/spec/combat-prep.md`; applied states ⚑ `docs/spec/applied-states.md` |
| bestiary, «З бестіарію», example creatures | `docs/spec/bestiary.md`, `data/example-creatures.json` |
| session notes of the master | `docs/spec/notes.md` |
| weapons (0.8) | `docs/spec/weapons.md` |
| player's bestiary, showing creatures | `docs/spec/player-bestiary.md`, `docs/spec/bestiary.md` |
| landing, ready-made characters, how-to | `docs/spec/landing.md`, `data/ready-characters.json` |
| own tabs; spells (0.7) | `docs/spec/tabs.md`, dragging `design/layout.md`; `docs/spec/spells.md`, `data/example-spells.json` |
| anonymous statistics, any new event | `docs/spec/analytics.md` |
| stack, offline, hosting, process | `docs/spec/tech.md` |
| screens and transitions | `docs/spec/navigation.md` |
| UI states, texts, accessibility | `docs/design/states-text.md`, `design/acceptance.md`; tokens `design/tokens.md`; icons, logo, ornament `design/icons-brand.md` |
| mockups | `docs/design/README.md`, then the artboards in `docs/design/*-<version>/` |
| words | `docs/GLOSSARY.md` |

Never read `docs/DECISIONS.md`, `docs/CHANGELOG.md`, `docs/archive/` or `docs/tasks/done/` unless the task says so. Search for the section you need, do not read whole files.

## Stack and commands

React + Vite + TypeScript (strict), React Router, `vite-plugin-pwa`. Styles: `src/styles/tokens.css` + CSS Modules; no Tailwind, no CSS-in-JS, no hardcoded colors or sizes. Firebase JS SDK with thin hooks over `onSnapshot`; the Firestore offline cache is the only cache. Auth: Google button + email and password. Icons `lucide-react` (main) and `@tabler/icons-react` (stroke 1.75), imported one by one; fonts `@fontsource`. **No Cloud Functions, Cloud Storage or server code.**

```
npm ci
npm run build       # tsc -b + vite build → dist/ (not committed)
npm run typecheck
npm run lint        # oxlint, also a step of the PR checks
npm test            # rules tests on the Firestore emulator
npm run test:unit   # Vitest + Testing Library
npm run test:e2e    # Playwright + Auth/Firestore emulators, production build
npm run icons       # PWA icons from public/icons/brama.svg
```

Emulators: Firestore 8080, Auth 9099. Firebase project `callofdungeons`.

Layout: `src/app` (router), `src/screens/<Screen>/`, `src/components/<Comp>/`, `src/data/` (firebase, hooks, batches), `src/domain/` (pure logic), `src/strings/uk.ts` (all UI text), `e2e/`, `tests/rules.test.js`. Code and comments in English; UI text in Ukrainian, exactly as in the spec.

## UI musts

Mobile first (390 px); every screen has empty, loading (skeleton), error and offline states; tap targets ≥ 44 px; contrast ≥ 4.5:1; color never the only signal; form buttons always enabled, validate on press; no automatic cursor in a field when something opens (`design/components.md`); long names truncate with ellipsis, full text for screen readers; terms only from the glossary; no emoji in UI text.

## Workflow

- Branch → PR → GitHub Actions. Never commit to `main`. **Merge order (decision 191):** PRs with `firestore.rules` go to `main` first (only if safe for the live app), then task PRs into `version/<version>`, then the version into `main`, then the release docs. No test site (261): when every task of the version is done and checks are green, merge the version into `main` yourself, check the deploy and tell the owner what to check on the live site (`spec/tech.md`).
- **You merge your own PR** only when every check is green, it has no open question for the owner and does not weaken or widen `firestore.rules` (those only the owner merges). Then check the deploy and report.
- **One task per PR.** Description: what changed, `docs/spec/` sections, test IDs covered, **test results**, open questions, proposed doc changes. No results → not done.
- For every feature: acceptance criteria and edge cases — offline, deletion, foreign user, interrupted operation. Test cases: ID / preconditions / steps / expected.
- Any change to `firestore.rules` → update `tests/rules.test.js`. Never weaken rules to make the app work.
- Secrets are never committed; the Firebase web config is public.

## Skills

Only these; no others and no Firebase MCP server without the owner's decision.

- `firebase-firestore`: queries, listeners, batches, indexes; `code-rules.md` wins
- `firestore-rules-creation`: changing `firestore.rules`; then `firebase-security-rules-auditor` before the PR, report only
- `firebase-auth-basics`: sign-in; `firebase-hosting-basics`: hosting, deploy; `firebase-basics`: CLI, emulators (`demo-callofdungeons`)
- `playwright-cli` (`npx playwright cli`): checking a screen at 390 px, PR screenshots, `e2e/`
- `mobile-native`: building or changing a screen for phones; docs/design/ and docs/spec/ win
- `break-ui`: before a release or for a new screen, report only; never ship its toggle
- `systematic-debugging`: any failing test, red check or bug, before changing code
- `verification-before-completion`: before «done», a commit or a PR

## Don'ts

No hiding via UI only: hiding is done by rules. No formulas in the sheet (exceptions in `spec/sheet.md`). No unit conversion. No merging red.
