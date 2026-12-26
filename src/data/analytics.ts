// Anonymous statistics (0.10.5, spec/analytics.md): the only place that sends
// them. Every event and every value is from a closed list below, so a name, an
// email, an id or typed text does not compile. No Firebase import here: the
// landing uses this module too, and both chunks share its one opening.

import { isStandalone } from '../app/standalone';
import type { AuthErrorKind } from './authErrors';
import { appVersion, posthogKey, useEmulators } from './config';

const ENDPOINT = 'https://eu.i.posthog.com/i/v0/e/';
const HOST = 'callofdungeons.web.app';
/** Not `cod.`: those are cleared on sign-out (deviceKeys.ts), this choice stays. */
export const ANALYTICS_OFF = 'analytics.off';
/** Hidden for longer than this: the return is a new opening. */
export const NEW_OPENING_MS = 30 * 60_000;

export type ScreenName =
  | 'Лендінг'
  | 'Вхід'
  | 'Кампанії'
  | 'Персонажі'
  | 'Нова кампанія'
  | 'Новий персонаж'
  | 'Відновити персонажа'
  | 'Відновити кампанію'
  | 'Готові персонажі'
  | 'Лист'
  | 'Бестіарій гравця'
  | 'Дашборд'
  | 'Лист для читання'
  | 'Налаштування кампанії'
  | 'Гравці кампанії'
  | 'Стани кампанії'
  | 'Додати персонажа'
  | 'Профіль'
  | 'Як користуватися'
  | 'Бій'
  | 'НПС у бою'
  | 'Записи сесій'
  | 'Бестіарій'
  | 'Не знайдено';

export type LandingPart = 'Вступ' | 'Герої' | 'Блоки' | 'Закляття' | 'Бій' | 'Істота' | 'Нотатки' | 'Папір' | 'Як почати';

export type FormName =
  | 'Вхід'
  | 'Новий акаунт'
  | 'Новий пароль'
  | 'Новий персонаж'
  | 'Готові персонажі'
  | 'Нова кампанія'
  | 'Додати персонажа'
  | 'Дані персонажа'
  | 'Вкладка'
  | 'Закляття'
  | 'Зброя'
  | 'Свій стан'
  | 'Стан кампанії'
  | 'Істота'
  | 'НПС'
  | 'Показати гравцям';

export type FormField =
  | 'Пошта'
  | 'Пароль'
  | "Ім'я"
  | 'Рівень'
  | 'Назва'
  | 'Код'
  | 'Герой'
  | 'Гравці'
  | 'ХП'
  | 'КЗ'
  | 'Ініціатива'
  | 'Характеристики'
  | 'Інше';

type Method = 'Google' | 'пошта' | 'новий акаунт поштою';

/** What a person did, with the additions of the table «Події». */
export type Events = {
  'Лендінг: частина': { частина: LandingPart };
  'Лендінг: демо': { демо: LandingPart };
  'Лендінг: увійти': { кнопка: 'Увійти' | 'Увійти й узяти' };
  'Вхід: вдалося': { спосіб: Method };
  'Вхід: помилка': { спосіб: Method; помилка: SignInError };
  'Персонажа створено': { як: 'порожній' | 'готовий' | 'з копії' };
  'Лист: Гра': null;
  'Лист: Збірка': null;
  'Лист: блок додано': { блок: BlockName };
  'Кампанію створено': { як: 'нова' | 'з копії' };
  'Персонажа додано': null;
  'Код не підійшов': { помилка: CodeError };
  'Бій почато': null;
  'Істоту показано': null;
  'Помилка у формі': { форма: FormName; поле: FormField };
  'Щось зламалося': null;
};

type SignInError = (typeof SIGN_IN_ERRORS)[keyof typeof SIGN_IN_ERRORS];
export type BlockName = 'Число' | 'Ресурс ±' | 'Комірки' | 'Сітка' | 'Текст' | 'Список' | 'Закляття' | 'Зброя';
export type CodeError = 'не знайдено' | 'вже в іншій кампанії' | 'свій персонаж' | 'вже в цій кампанії' | 'не вдалося перевірити' | 'не вдалося додати';

export const SIGN_IN_ERRORS = {
  wrong: 'пошта або пароль не підходять',
  tooMany: 'забагато спроб',
  taken: 'пошта вже має акаунт',
  weakPassword: 'слабкий пароль',
  invalidEmail: 'неправильна пошта',
  network: 'немає мережі',
  other: 'інша',
  /** Google's window was closed or never answered. */
  unfinished: 'вікно Google закрито',
} as const satisfies Record<AuthErrorKind | 'unfinished', string>;

/** Once per opening; those with a value, once for each value. */
const ONCE: ReadonlySet<string> = new Set<keyof Events>(['Лендінг: частина', 'Лендінг: демо', 'Лист: Гра', 'Лист: Збірка']);

type Opening = { id: string; source: string; announced: boolean; done: Set<string> };
const newOpening = (source: string): Opening => ({ id: crypto.randomUUID(), source, announced: false, done: new Set() });

// In memory only: a closed or reloaded page is a new opening.
let opening: Opening | null = null;
let screen: ScreenName | null = null;
let signedIn = false;
let hiddenAt: number | null = null;

/** Statistics must never stop or change what the person does. */
function quietly(run: () => void) {
  try {
    run();
  } catch {
    // Not sent.
  }
}

/** The switch in the profile. Blocked storage: the choice cannot be known, so nothing is sent. */
export function isAnalyticsOn(): boolean {
  try {
    return localStorage.getItem(ANALYTICS_OFF) === null;
  } catch {
    return false;
  }
}

export function setAnalyticsOn(on: boolean) {
  quietly(() => {
    if (on) localStorage.removeItem(ANALYTICS_OFF);
    else localStorage.setItem(ANALYTICS_OFF, '1');
  });
}

const canSend = () => window.location.hostname === HOST && posthogKey !== '' && !useEmulators && isAnalyticsOn();

function device() {
  const wide = (px: number) => window.matchMedia(`(min-width: ${px}px)`).matches;
  return wide(1280) ? 'ноутбук' : wide(768) ? 'планшет' : 'телефон';
}

function post(from: Opening, event: string, details: object | null) {
  void fetch(ENDPOINT, {
    method: 'POST',
    keepalive: true, // the page may be on its way out
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: posthogKey,
      event,
      distinct_id: from.id,
      properties: {
        ...details,
        версія: appVersion,
        екран: screen ?? 'Запуск',
        пристрій: device(),
        відкрито: isStandalone() ? 'встановлений' : 'браузер',
        вхід: signedIn ? 'з входом' : 'без входу',
        звідки: from.source,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    }),
  }).catch(() => undefined);
}

/** «Відкриття» goes first, as soon as the first screen is known. */
function send(event: string, details: object | null) {
  if (!canSend()) return;
  opening ??= newOpening(NO_LABEL);
  const key = JSON.stringify([event, details]);
  if (ONCE.has(event) && opening.done.has(key)) return;
  opening.done.add(key);
  announce(opening);
  post(opening, event, details);
}

function announce(o: Opening) {
  if (o.announced) return;
  o.announced = true;
  post(o, 'Відкриття', null);
}

export function track<E extends keyof Events>(event: E, ...details: Events[E] extends null ? [] : [Events[E]]) {
  quietly(() => {
    if (event === 'Вхід: вдалося') signedIn = true; // the session tells it a moment later
    send(event, details[0] ?? null);
  });
}

/** «Екран», when it differs from the one before. */
export function trackScreen(next: ScreenName) {
  if (next === screen) return;
  screen = next;
  quietly(() => send('Екран', null));
}

export function setSignedIn(value: boolean) {
  signedIn = value;
}

const NO_LABEL = 'без мітки';
const LABEL = 'utm_source';

/** Where the person came from (296): only `utm_source`, only a short plain word. */
export function sourceOf(search: string): string {
  const label = new URLSearchParams(search).get(LABEL);
  if (label === null) return NO_LABEL;
  return /^[a-z0-9-]{1,30}$/.test(label) ? label : 'інше';
}

function dropLabel() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(LABEL)) return;
  url.searchParams.delete(LABEL);
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}

function onVisibility() {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now();
    return;
  }
  const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
  hiddenAt = null;
  if (away <= NEW_OPENING_MS) return;
  quietly(() => {
    opening = newOpening(NO_LABEL);
    if (canSend()) announce(opening);
  });
}

/** Called once by main.tsx, before the router reads the address. */
export function startAnalytics() {
  quietly(() => {
    const source = sourceOf(window.location.search);
    dropLabel();
    hiddenAt = document.visibilityState === 'hidden' ? Date.now() : null;
    document.addEventListener('visibilitychange', onVisibility);
    opening = newOpening(source);
  });
}

export function resetAnalyticsForTests() {
  document.removeEventListener('visibilitychange', onVisibility);
  opening = null;
  screen = null;
  signedIn = false;
  hiddenAt = null;
}
