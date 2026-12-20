# CLAUDE.md — Поклик Підземелля (callofdungeons)

Mobile-first PWA for tabletop RPG players and masters («майстер»), D&D 5e first. A character sheet is built from blocks; the master sees players' sheets live, read-only. Live site: `callofdungeons.web.app`.

## Rules of the game

- **Version:** 0.4 is released (`docs/releases/`). Next: **0.4.1** (`docs/ROADMAP.md`): `0.4.1-combat-prep.md` waits for a mockup; open questions 44–47 belong to 0.4.1. Create branch `version/0.4.1` from `main`; start only tasks marked ready. Work only on what a task in `docs/tasks/` or `docs/ROADMAP.md` assigns to the current version. Nothing from later versions without the owner's decision.
- Principle «живе спілкування за столом»: no request/approval buttons where people can agree by voice.
- The owner works **only from a phone**; all checks run in your environment and GitHub Actions.
- A product decision not covered by the docs → ask **one question with options** before coding. Docs conflict → state it and ask; `docs/spec/` wins.
- **Do not edit `docs/`** (the project chat owns it). Propose doc changes in the PR description.

## Read only what the task needs

Start from the task file (`docs/tasks/<version>-<topic>.md`), then:

| Task about | Read |
| --- | --- |
| any data write or query | `docs/data/code-rules.md` (always), then `data/collections.md`, `data/scenarios.md` |
| access rules | `firestore.rules`, `docs/data/access.md`, `docs/RULES_TESTS.md` |
| sheet, blocks, modes, tablet | `docs/spec/sheet.md`, `design/components.md`, `design/layout.md` |
| «Список» block | `docs/spec/list-block.md` |
| «Стани» block | `docs/spec/conditions.md` |
| home screen, create forms, field rules | `docs/spec/home.md` |
| sign-in | `docs/spec/login.md` |
| dashboard, settings, players, add by code, read-only sheet | `docs/spec/campaign.md` |
| profile, sheet menu, delete, backup file | `docs/spec/profile-backup.md` |
| combat, applied states (0.2+) | `docs/spec/combat.md` |
| records, pinned, companion (0.6) | `docs/spec/records.md` |
| stack, offline, hosting, process | `docs/spec/tech.md` |
| screens and transitions | `docs/spec/navigation.md` |
| UI states, texts, accessibility | `docs/design/states-text.md`; tokens `design/tokens.md`; icons, logo, ornament `design/icons-brand.md` |
| mockups | `docs/design/README.md`, then the artboards in `docs/design/*-<version>/` |
| words | `docs/GLOSSARY.md` |

Never read `docs/DECISIONS.md`, `docs/CHANGELOG.md` or `docs/archive/` unless the task says so. Search a file for the section you need instead of reading it whole.

## Stack and commands

React + Vite + TypeScript (strict); `src/styles/tokens.css` + CSS Modules (no Tailwind, no CSS-in-JS, no hardcoded colors/sizes); React Router; Firebase JS SDK with thin hooks over `onSnapshot` — the Firestore offline cache is the only cache; Auth: Google Identity Services button + email link, no passwords; `vite-plugin-pwa`; icons `lucide-react` (main), `@tabler/icons-react` (stroke 1.75), imported one by one; fonts via `@fontsource`. **No Cloud Functions, no Cloud Storage, no server code.**

```
npm ci
npm run dev
npm run build       # tsc -b + vite build → dist/ (not committed)
npm run typecheck
npm test            # rules tests on the Firestore emulator
npm run test:unit   # Vitest + Testing Library
npm run test:e2e    # Playwright + Auth/Firestore emulators, production build
npm run icons       # PWA icons from public/icons/brama.svg
```

Emulators: Firestore 8080, Auth 9099. Firebase project `callofdungeons`.

Layout: `src/app` (router), `src/screens/<Screen>/`, `src/components/<Comp>/`, `src/data/` (firebase, hooks, batches), `src/domain/` (pure logic), `src/strings/uk.ts` (all UI text), `e2e/`, `tests/rules.test.js`. Identifiers, files, fields, comments: English. UI text: Ukrainian, exactly as in the spec.

## UI musts

Mobile first (390 px); every screen has empty, loading (skeleton), error and offline states; tap targets ≥ 44 px; contrast ≥ 4.5:1; color never the only signal; form buttons always enabled, validate on press; long names truncate with ellipsis, full text for screen readers; terms only from the glossary; no emoji in UI text.

## Workflow

- Branch → PR → GitHub Actions. Never commit to `main`. Task PRs target `version/<current version>` (decision 95); PRs that change `firestore.rules` go to `main` first, and only if safe for the live app. A finished version reaches `main` in one PR. Test a version on its permanent test site `callofdungeons-test.web.app` (live database, `spec/tech.md`).
- **You merge your own PR** only when every check is green, the PR has no open question for the owner and it does not weaken `firestore.rules` (those only the owner merges). After merging, check the deploy (into `main`: «Deploy to Firebase Hosting on merge»; into `version/*`: «Deploy version branch preview» to the test site) and report.
- Small PRs, one task or screen group each. PR description: what changed, which `docs/spec/` sections, which acceptance criteria / test IDs are covered, open questions, proposed doc changes.
- For every feature: acceptance criteria and edge cases — offline, deletion, foreign user, interrupted operation. Test cases: ID / preconditions / steps / expected.
- Any change to `firestore.rules` → update `tests/rules.test.js`; all must pass on the emulator. Never weaken rules to make the app work.
- Secrets are never committed; the Firebase web config is public and may live in code.
- Skills: only those in `.claude/skills/` (table below). Do not add others without the owner's decision. No Firebase MCP server.

## Skills: when to use which

| Skill | Use when |
| --- | --- |
| `firebase-firestore` | writing Firestore queries, listeners, batches, indexes (`firestore.indexes.json`); always together with `docs/data/code-rules.md` |
| `firestore-rules-creation` | changing `firestore.rules` (then `tests/rules.test.js`, see Workflow) |
| `firebase-security-rules-auditor` | reviewing `firestore.rules` before a PR that touches them, or when the owner asks for an audit; report only, no rule changes in the same step |
| `firebase-auth-basics` | sign-in work (Google button, email link) and `request.auth` in rules |
| `firebase-hosting-basics` | `firebase.json` hosting config, deploy and preview workflows |
| `firebase-basics` | Firebase CLI, emulators, project selection (`demo-callofdungeons` for tests) |
| `playwright-cli` | checking a screen in a real browser (390 px), screenshots for a PR, writing or debugging `e2e/` tests; use `npx playwright cli` (the project's Playwright) |
| `systematic-debugging` | any failing test, red CI check, or bug: find the root cause before changing code |
| `verification-before-completion` | before saying a task is done, committing, opening or merging a PR: run `typecheck`, `test:unit`, `test`, `test:e2e`, `build` as relevant and quote the result |

## Don'ts

No features outside the current version. No hiding via UI only — hiding is done by rules. No formulas in the sheet (exceptions are listed in `spec/sheet.md`). No unit conversion. No second client cache. No hardcoded design values. No edits to `docs/`. No merging red.
