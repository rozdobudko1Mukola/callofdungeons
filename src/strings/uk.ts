// All UI texts in Ukrainian. Texts must match the spec / design system exactly.
// Screen titles below are temporary stub headings for the 0.1 skeleton;
// each screen replaces them with the texts from its canvas when it is built.
export const uk = {
  appName: 'Поклик Підземелля',
  stub: {
    // Temporary text for empty screens of the skeleton (not in the spec).
    inProgress: 'Екран у розробці',
    scheme: (id: string) => `Схема ${id}`,
  },
  screens: {
    login: 'Вхід',
    loginName: 'Як вас звати?',
    campaigns: 'Кампанії',
    characters: 'Персонажі',
    newCampaign: 'Нова кампанія',
    newCharacter: 'Новий персонаж',
    restore: 'Відновити з файлу',
    sheet: 'Лист персонажа',
    dashboard: 'Дашборд майстра',
    readSheet: 'Лист персонажа (лише читання)',
    campaignSettings: 'Налаштування',
    players: 'Гравці кампанії',
    addCharacter: 'Додати персонажа',
    profile: 'Профіль',
    // DESIGN_SYSTEM_v10 розд. 9, PROJECT_SPEC_v25 розд. 16.
    notFound: 'Сторінку не знайдено',
  },
  notFound: {
    toHome: 'На головний екран',
  },
  // Spec розд. 17, wireframes 14–15, «Екрани 0.1» група 1.
  // Texts marked «not in spec» are proposals listed in the PR.
  login: {
    tagline: 'Лист персонажа й дашборд майстра',
    or: 'або',
    emailLabel: 'Пошта',
    emailPlaceholder: 'name@example.com',
    sendLink: 'Надіслати посилання для входу',
    sending: 'Надсилаємо…', // not in spec
    noPasswords: 'Паролів немає: вхід за посиланням з листа',
    errEmailNoAt: 'Перевірте адресу: бракує знака @',
    errEmailEmpty: 'Введіть пошту', // not in spec
    errEmailInvalid: 'Перевірте адресу пошти', // not in spec
    errSend: 'Не вдалося надіслати посилання. Спробуйте ще раз', // not in spec
    offline: 'Вхід потребує інтернету. Підключіться й спробуйте ще раз',
    googleOffline: 'Вхід через Google потребує мережі',
    googleUnavailable: 'Вхід через Google зараз недоступний. Увійдіть поштою',
    googleSigningIn: 'Входимо…',
    googleHint: 'Завершіть вхід у вікні Google',
    googleError: 'Не вдалося увійти через Google. Спробуйте ще раз або увійдіть поштою',
    googleLoading: 'Завантажуємо кнопку Google', // screen reader only, not in spec
    // 15A
    sentTitle: 'Перевірте пошту',
    sentText: (email: string) => `Ми надіслали посилання на ${email}. Відкрийте його на цьому пристрої`,
    sentSpam: 'Не бачите листа? Перевірте теку «Спам»', // wording not in spec
    resend: 'Надіслати ще раз',
    resendIn: (time: string) => `Надіслати ще раз · ${time}`,
    changeEmail: 'Змінити пошту',
    // Completing a link
    completing: 'Входимо…',
    errLinkNetwork: "Не вдалося увійти: немає зв'язку. Відкрийте посилання ще раз, коли з'явиться інтернет", // not in spec
    // 15D
    linkFailedTitle: 'Посилання не спрацювало',
    linkFailedText: 'Посилання застаріло або вже використане. Надішліть новий лист з екрана входу', // not in spec
    backToLogin: 'Повернутися до входу',
    // 15E
    confirmTitle: 'Підтвердьте пошту',
    confirmText: 'Посилання відкрито на іншому пристрої. Введіть пошту, на яку його надіслали', // not in spec
    signIn: 'Увійти',
    errEmailMismatch: 'Ця пошта не збігається з тією, на яку надіслано посилання', // not in spec
  },
  // 15C
  loginName: {
    title: 'Як вас звати?',
    seenByOthers: '(бачитимуть інші)',
    next: 'Далі',
    saving: 'Зберігаємо…', // not in spec
    errEmpty: "Введіть ім'я",
    errSave: "Не вдалося зберегти ім'я. Спробуйте ще раз", // not in spec
  },
  // 20C: a creation refused by the server (spec розд. 16, «Екрани 0.1» CampaignSyncFail).
  syncFailed: {
    campaignTitle: (name: string) => `Кампанію «${name}» не вдалося зберегти на сервері`,
    campaignText: 'і її прибрано з пристрою. Увійдіть ще раз і створіть її знову',
    // Same wording for a character (created or restored offline): not in spec.
    characterTitle: (name: string) => `Персонажа «${name}» не вдалося зберегти на сервері`,
    characterText: 'і його прибрано з пристрою. Увійдіть ще раз і створіть його знову',
  },
  session: {
    loading: 'Завантаження', // screen reader only, not in spec
    error: 'Не вдалося завантажити профіль', // not in spec
    retry: 'Ще раз',
  },
} as const;
