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
  // Home screen (spec розд. 16, «Екрани 0.1» група 2: 16, 17).
  home: {
    profile: 'Профіль',
    navLabel: 'Головне меню',
    campaignsTab: 'Кампанії',
    charactersTab: 'Персонажі',
    offlineLead: 'Немає мережі.',
    offlineText: 'Показано збережене на пристрої',
    serverLead: 'Сервер не відповідає.',
    serverText: 'Показано збережене на пристрої',
    retry: 'Ще раз',
    loadingCampaigns: 'Завантаження кампаній',
    loadingCharacters: 'Завантаження персонажів', // screen reader only, not in spec
    errorCampaignsLead: 'Не вдалося завантажити кампанії.',
    errorCharactersLead: 'Не вдалося завантажити персонажів.', // not in spec
    errorText: 'На цьому пристрої ще нічого не збережено. Перевірте інтернет і спробуйте ще раз',
    createCampaign: 'Створити кампанію',
    createCharacter: 'Створити персонажа',
    restore: 'Відновити з файлу',
    emptyCampaignsTitle: 'Кампаній ще немає',
    emptyCampaignsText: 'Створіть свою або дайте майстру код персонажа (меню листа ≡)',
    emptyCharactersTitle: 'Персонажів ще немає',
    emptyCharactersText: 'Створіть першого або відновіть персонажа з копії файлом',
    master: 'Майстер',
    player: 'Гравець',
    players: (n: number, word: string) => `${n} ${word}`,
    playerWords: ['гравець', 'гравці', 'гравців'] as const,
    online: (n: number) => `${n} онлайн`,
    onlineAgo: (n: number, ago: string) => `${n} онлайн, ${ago}`,
    yourCharacter: (text: string) => `Ваш персонаж: ${text}`,
    noCharacterYet: 'Персонажа ще не додано', // not in spec
    noCampaign: 'Без кампанії',
    freeHint: 'Щоб потрапити в кампанію, скажіть майстру код персонажа з меню листа ≡',
    /** «Паладин 3»; without a class «Рівень 3» (not in spec). */
    classLevel: (className: string, level: number) => (className ? `${className} ${level}` : `Рівень ${level}`),
    campaignLoading: '…',
  },
  // Forms 20, 21 (spec розд. 16 «Форми створення», «Правила полів у формах»).
  forms: {
    close: 'Закрити',
    required: "обов'язкове поле", // screen reader only, not in spec
    creating: 'Створюємо…',
    retry: 'Спробувати ще раз',
    errLevelRange: 'Рівень від 1 до 20',
    errLevelInteger: 'Введіть ціле число',
    optional: "Необов'язково",
  },
  newCampaign: {
    title: 'Нова кампанія',
    name: 'Назва',
    namePlaceholder: 'Наприклад, Загублені копальні',
    errName: 'Введіть назву кампанії',
    units: 'Одиниці виміру: метри й кг. Змінити можна пізніше в налаштуваннях кампанії',
    submit: 'Створити кампанію',
    offlineLead: 'Немає мережі.',
    offlineText: "Кампанію збережемо на пристрої й синхронізуємо, коли з'явиться інтернет",
    errorLead: 'Не вдалося створити кампанію.',
    errorText: 'Назву збережено, спробуйте ще раз',
  },
  newCharacter: {
    title: 'Новий персонаж',
    name: "Ім'я",
    namePlaceholder: "Ім'я персонажа",
    errName: "Введіть ім'я персонажа",
    className: 'Клас',
    level: 'Рівень',
    race: 'Раса',
    cardHint: 'Клас, рівень і раса видно на картці персонажа й на дашборді майстра',
    info: "Лист створиться з ХП, КЗ, пас. уваж. і бонусом ініціативи, усі зі значенням 0. Відкриється в режимі «Збірка». Код персонажа з'явиться в меню листа ≡",
    submit: 'Створити персонажа',
    offlineLead: 'Немає мережі.',
    offlineText: "Персонажа збережено на пристрої, він синхронізується, коли з'явиться інтернет",
    errorLead: 'Не вдалося створити персонажа.', // not in spec
    errorText: 'Введене збережено, спробуйте ще раз', // not in spec
  },
  // 20C: a creation refused by the server (spec розд. 16, «Екрани 0.1» CampaignSyncFail).
  syncFailed: {
    campaignTitle: (name: string) => `Кампанію «${name}» не вдалося зберегти на сервері`,
    campaignText: 'і її прибрано з пристрою. Увійдіть ще раз і створіть її знову',
    // Same wording for a character (created or restored offline): not in spec.
    characterTitle: (name: string) => `Персонажа «${name}» не вдалося зберегти на сервері`,
    characterText: 'і його прибрано з пристрою. Увійдіть ще раз і створіть його знову',
  },
  // Player sheet (spec розд. 3, schemes 1, 2, 31; canvas «Лист гравця 0.1»).
  sheet: {
    title: 'Лист персонажа',
    back: 'На головний екран',
    modeLabel: 'Режим листа',
    play: 'Гра',
    build: 'Збірка',
    tabsLabel: 'Вкладки листа',
    buildSub: 'збираєте лист',
    loading: 'Завантаження з пристрою, потім з мережі',
    errorTitle: 'Не вдалося відкрити лист',
    errorText: "Лист ще не збережено на цьому пристрої, а мережі немає. Підключіться й спробуйте ще раз",
    retry: 'Ще раз',
    toHome: 'На головний екран',
    goneTitle: 'Цього персонажа вже немає', // not in spec
    goneText: 'Його видалено, можливо, з іншого пристрою', // not in spec
    offlineLead: 'Без мережі.',
    offlineText: 'Зміни зберігаються на пристрої, майстер побачить їх пізніше',
    serverLead: 'Сервер не відповідає.',
    serverText: 'Показано збережене на пристрої',
    synced: 'Синхронізовано',
    writeFailedLead: 'Не вдалося зберегти зміну.', // not in spec
    writeFailedText: 'Сервер її не прийняв, на листі попереднє значення', // not in spec
    close: 'Закрити',
    emptyTabTitle: (tab: string) => `У вкладці «${tab}» ще порожньо`,
    emptyTabText: 'Додайте блоки в режимі «Збірка»',
    toBuild: 'Перейти в «Збірку»',
    emptyTabBuild: 'Додайте блок',
    systemNote: 'Системний блок: видно майстру завжди, назву й видалення заблоковано',
    hpFields: { current: 'поточні', max: 'макс.', temp: 'тимчасові' },
    tileFields: { ac: 'КЗ', initiativeBonus: 'бонус ініц.', passivePerception: 'пас. уваж.' },
    typeNames: { hp: 'ресурс ±', tiles: 'числа' },
    // Block tags (DESIGN_SYSTEM Block).
    tagVisible: 'видно майстру',
    tagStatic: 'статичний',
    tagPrivate: 'приховано від майстра',
    // ХП (HitPoints).
    hp: 'ХП',
    hpMinus: 'Мінус 1 ХП', // screen reader only, not in spec
    hpPlus: 'Плюс 1 ХП', // screen reader only, not in spec
    hpValue: (cur: number, max: number) => `ХП ${cur} з ${max}. Ввести точне значення`, // screen reader only
    hpExact: 'Поточні ХП', // not in spec
    hpTemp: (n: number) => `тимчасові ХП: ${n}`,
    // Tiles.
    ac: 'КЗ',
    initiative: 'Ініціатива',
    passive: 'Пас. уваж.',
    // Death saves.
    deathSaves: 'Смерть-рятунки',
    deathTag: 'ХП = 0',
    successes: 'Успіхи',
    failures: 'Провали',
    pip: (row: string, n: number) => `${row}: ${n}`, // screen reader only
    // Conditions (spec розд. 3 «Блок «Стани»», DESIGN_SYSTEM Conditions).
    conditions: 'Стани',
    addCondition: '+ стан',
    addConditionLabel: 'Додати стан', // screen reader name of «+ стан»
    conditionsLimit: 'Не більше 20 станів',
    removeCondition: (name: string) => `Зняти стан «${name}»`,
    exhaustion: (n: number) => `Виснаження ${n}`,
    exhaustionLabel: (n: number) => `Виснаження ${n}. Змінити рівень`, // screen reader only
    addSheetTitle: 'Додати стан',
    alreadyHave: 'вже є',
    customCondition: 'Свій стан',
    customPlaceholder: "Наприклад, П'яний", // not in spec
    add: 'Додати',
    errConditionEmpty: 'Введіть назву стану', // not in spec
    errConditionRepeat: 'Такий стан уже є', // not in spec
    exhaustionTitle: 'Рівень виснаження', // not in spec
    // Regular blocks.
    slotLevel: (lvl: string) => `${lvl} рів.`,
    slotsLeft: (left: number, total: number) => `${left}/${total}`,
    slotsLeftLabel: (lvl: string, left: number, total: number) => `${lvl} рівень: доступно ${left} з ${total}`, // screen reader
    slot: (lvl: string, i: number, used: boolean) => `${lvl} рівень, слот ${i}: ${used ? 'витрачено' : 'доступний'}`,
    minus: (title: string) => `${title}: мінус 1`, // screen reader only
    plus: (title: string) => `${title}: плюс 1`, // screen reader only
    // List rows (DESIGN_SYSTEM ListRows, v12).
    marks: { none: 'без володіння', proficient: 'володіння', expertise: 'експертиза' },
    markLabel: (name: string, mark: string) => `${name}: ${mark}`, // screen reader only
    marksHint: '○ без володіння · ● володіння · ◆ експертиза',
    emptyValue: 'порожньо', // screen reader only
    rowValueLabel: (name: string, value: string) => `${name}, число: ${value || 'порожньо'}. Змінити`, // screen reader only, not in spec
    rowValueField: (name: string) => `${name}, число`, // screen reader only, not in spec
  },
  session: {
    loading: 'Завантаження', // screen reader only, not in spec
    error: 'Не вдалося завантажити профіль', // not in spec
    retry: 'Ще раз',
  },
} as const;
