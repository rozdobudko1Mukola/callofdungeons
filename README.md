# Поклик Підземелля

Застосунок для гравців і майстрів настільних рольових ігор (спершу D&D 5e). Лист персонажа збирається з блоків, а майстер наживо бачить листи гравців. Працює без мережі.

**Сайт:** https://callofdungeons.web.app

## Встановити на телефон

- **iPhone:** відкрити сайт у Safari → «Поділитися» → «На початковий екран».
- **Android:** відкрити сайт у Chrome → меню ⋮ → «Додати на головний екран» (або «Встановити застосунок»).

Після першого входу застосунок відкривається й без інтернету.

## Стан

Поточна версія й план: `docs/ROADMAP.md`. Що увійшло в кожну версію: `docs/releases/`.

## Стек

React + Vite + TypeScript, CSS Modules і токени дизайн-системи, Firebase (Firestore, Auth, Hosting) без серверних функцій, PWA (`vite-plugin-pwa`), тести Vitest, Playwright і тести правил доступу на емуляторі.

## Команди

```
npm ci
npm run dev         # локальний сервер
npm run build       # збірка в dist/
npm test            # тести правил доступу (емулятори Auth і Firestore)
npm run test:unit   # тести логіки й компонентів
npm run test:e2e    # e2e з емуляторами
```

Злиття в `main` публікує сайт автоматично (GitHub Actions).

## Документи

- `docs/OVERVIEW.md` — мета, ролі, вимоги й карта всіх документів.
- `docs/spec/` — як працює кожна частина застосунку.
- `docs/ROADMAP.md` — версії. `docs/releases/` — що увійшло в кожну.
- `CLAUDE.md` — інструкції для Claude Code.

## Ліцензії

Іконки: Lucide (ISC), Tabler Icons (MIT) — `LICENSES/`. Шрифти Alegreya і Manrope (SIL OFL).
