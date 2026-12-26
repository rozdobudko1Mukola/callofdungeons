// All UI texts in Ukrainian. Texts must match the spec / design system exactly.
// Screen titles below are temporary stub headings for the 0.1 skeleton;
// each screen replaces them with the texts from its canvas when it is built.
export const uk = {
  appName: 'Поклик Підземелля',
  screens: {
    login: 'Вхід',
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
  // «Щось зламалося» (0.5, decision 218), design/states-text.md.
  crash: {
    title: 'Щось зламалося',
    text: 'Це помилка застосунку, не ваша. Усе, що вже збережено, лишилося на місці.',
    reload: 'Перезавантажити',
    reloading: 'Перезавантажуємо…',
    toHome: 'На головний екран',
    again: 'Знову не вийшло? Поверніться на головний екран: решта застосунку має працювати.',
  },
  // Spec розд. 17, wireframes 14–15, «Екрани 0.1» група 1.
  // Texts marked «not in spec» are proposals listed in the PR.
  login: {
    or: 'або',
    emailLabel: 'Пошта',
    emailPlaceholder: 'name@example.com',
    passwordLabel: 'Пароль',
    showPassword: 'Показати пароль',
    hidePassword: 'Сховати пароль',
    signIn: 'Увійти',
    signingIn: 'Входимо…',
    toSignUp: 'Створити акаунт',
    toForgot: 'Забули пароль?',
    errEmailNoAt: 'Перевірте адресу: бракує знака @',
    errEmailEmpty: 'Введіть пошту',
    errEmailInvalid: 'Перевірте адресу пошти', // not in spec: an address Firebase refuses
    errPasswordEmpty: 'Введіть пароль',
    errWrong: 'Пошта або пароль не підходять. Якщо ви входили через Google, скористайтеся кнопкою вище',
    errTooMany: 'Забагато спроб. Зачекайте кілька хвилин або задайте новий пароль',
    errSignIn: 'Не вдалося увійти. Спробуйте ще раз', // not in spec: any other failure
    offline: 'Вхід потребує інтернету. Підключіться й спробуйте ще раз',
    googleOffline: 'Вхід через Google потребує мережі',
    googleUnavailable: 'Вхід через Google зараз недоступний. Увійдіть поштою',
    googleHint: 'Завершіть вхід у вікні Google',
    googleError: 'Не вдалося увійти через Google. Спробуйте ще раз або увійдіть поштою',
    googleLoading: 'Завантажуємо кнопку Google', // screen reader only, not in spec
    // Built-in browser of a messenger (266)
    inApp: 'Вхід через Google тут може не спрацювати. Відкрийте сторінку в Safari або Chrome чи увійдіть поштою',
    copyLink: 'Скопіювати посилання',
    linkCopied: 'Скопійовано',
  },
  signUp: {
    title: 'Створити акаунт',
    emailHint: 'Перевірте адресу: на неї прийде лист, якщо забудете пароль',
    passwordRule: 'Щонайменше 8 символів',
    submit: 'Створити акаунт',
    creating: 'Створюємо…',
    haveAccount: 'Уже маєте акаунт?',
    signIn: 'Увійти',
    errTaken: 'Акаунт із цією поштою вже є. Увійдіть паролем або через Google',
    errTooMany: 'Забагато спроб. Зачекайте кілька хвилин', // not in spec
    errOther: 'Не вдалося створити акаунт. Спробуйте ще раз', // not in spec
  },
  forgot: {
    title: 'Забули пароль?',
    submit: 'Надіслати лист',
    sending: 'Надсилаємо…', // not in spec
    sent: 'Якщо акаунт із цією поштою є, ми надіслали лист. Перевірте також «Спам»',
    sentTo: (email: string) => `Лист на ${email}. Задайте новий пароль за посиланням у ньому й поверніться сюди.`,
    resend: 'Надіслати ще раз',
    resendIn: (time: string) => `Надіслати ще раз · ${time}`,
    back: 'Повернутися до входу',
    errLimit: 'Листи на сьогодні закінчилися. Спробуйте завтра або увійдіть через Google',
    errOther: 'Не вдалося надіслати лист. Спробуйте ще раз', // not in spec
  },
  // «Готові персонажі» (0.10, spec/landing.md, 268)
  ready: {
    title: 'Готові персонажі',
    back: 'До персонажів',
    lead: '5 рівень, лист уже заповнений. Далі це ваш персонаж: змінюйте в ньому що завгодно.',
    numbers: (hp: number, ac: number) => `ХП ${hp} · КЗ ${ac}`,
    spells: (n: number, word: string) => ` · ${n} ${word}`,
    spellWords: ['закляття', 'закляття', 'заклять'] as const,
    takeNone: 'Взяти персонажа',
    take: (id: 'ratybor' | 'dornar' | 'aeliria' | 'mirko') =>
      `Взяти ${{ ratybor: 'Ратибора', dornar: 'Дорнара', aeliria: 'Аелірію', mirko: 'Мірка' }[id]}`,
    errNone: 'Оберіть одного з чотирьох',
    error: 'Не вдалося створити персонажа. Спробуйте ще раз',
    offlineLead: 'Немає мережі.',
    offlineText: "Персонажа можна взяти зараз, код запрацює, коли з'явиться мережа",
    taken: 'Персонажа взято. Код для майстра в меню листа ≡',
  },
  // Landing at `/` (0.10; spec/landing.md, mockup «Main»). The built index.html has these texts.
  landing: {
    title: 'Лист персонажа для НРІ онлайн — Поклик Підземелля',
    description: 'Гравці ведуть героїв на планшеті, ноутбуці чи телефоні, а майстер бачить, у кого скільки ХП. Сумісно з 5e.', // the preview in messengers
    imageAlt: 'Поклик Підземелля. Лист персонажа, який ви складаєте самі. Сумісно з 5e', // not in spec
    signIn: 'Увійти',
    heading: 'Лист персонажа, який ви складаєте самі',
    lead: '«Поклик Підземелля» для тих, хто збирається за одним столом. Гравці ведуть героїв на планшеті, ноутбуці чи телефоні, а майстер бачить, у кого скільки ХП, і не перепитує щоразу. Сумісно з 5e.',
    howLink: 'Як почати',
    heroes: {
      title: 'Оберіть героя',
      text: 'Ще не маєте персонажа? Візьміть когось із цих чотирьох. Лист уже заповнений: грайте одразу або змініть у ньому що завгодно й зробіть героя своїм.',
      group: 'Готові персонажі',
      about: (className: string, level: number, race: string) => `${className} рів. ${level} · ${race}`,
      hp: 'ХП',
      hpMinus: 'Мінус 1 ХП',
      hpPlus: 'Плюс 1 ХП',
      tiles: { ac: 'КЗ', initiative: 'Ініц.', passive: 'Пас. ув.', speed: 'Швидк.' },
      meters: (n: number) => `${n} м`,
      abilities: 'Характеристики',
      spells: (n: number) => `Закляття · ${n}`,
      spellLevel: (level: number) => (level === 0 ? 'заговір' : `${level} рівень`),
      skills: 'Навички',
      marks: { proficient: '●', expertise: '◆' },
      take: (firstName: string) => `Увійти й узяти: ${firstName}`,
    },
    blocks: {
      title: 'Лишіть те, чим граєте',
      text: 'Не чаклуєте? Приберіть закляття. Щоходу рахуєте стріли? Поставте їх нагору. Спробуйте тут, нічого не зламаєте.',
      group: 'Блоки листа',
      types: { spells: 'Закляття', weapons: 'Зброя', supplies: 'Ресурс ±', gear: 'Список', notes: 'Текст' },
      titles: { spells: 'Закляття', weapons: 'Зброя', supplies: 'Запаси', gear: 'Спорядження', notes: 'Нотатки' },
      note: 'Борг корчмареві, 5 золотих. Не нагадувати.',
      up: 'Вище',
      upLabel: (title: string) => `${title}: вище`,
      less: (name: string) => `${name}: менше`,
      more: (name: string) => `${name}: більше`,
      added: (title: string) => `Додано: ${title}`, // screen readers, not in spec
      removed: (title: string) => `Прибрано: ${title}`, // screen readers, not in spec
      place: (title: string, n: number, count: number) => `${title}: місце ${n} з ${count}`, // screen readers, as on the dashboard
      empty: 'Порожньо. Додайте блок кнопкою вище.',
    },
    magic: {
      title: 'Ще одну вогняну кулю?',
      text: 'Натисніть на закляття, і опис перед очима: книгу гортати не треба. Свої закляття вписуєте один раз. Поруч комірки: яскравий ромб ще є, сірий уже витрачено. Чаклуєте — «−», відпочили — «+».',
      more: 'У застосунку закляття додають у «Збірці». Там є ще школа, дистанція, тривалість, компоненти й решта полів.',
      start: 'Аелірія кидає «Вогняну кулю». Натисніть «−» на 3\u00a0рівні.',
      left: (level: string, left: number, total: number) => `${level} рівень: лишилося ${left} з ${total}.`,
      none: (level: string) => `${level} рівень: комірок більше немає.`,
    },
    combat: {
      title: 'Скільки залишилося ХП?',
      text: "Коли на столі п'ять гоблінів і четверо гравців, це питають щоходу. Тепер можна просто глянути на екран.",
      round: (n: number) => `Раунд ${n}`,
      next: 'Наступний хід',
      queue: 'Черга бою', // screen readers, not in spec
      turnMark: '· хід',
      start: 'Знімайте гоблінові ХП, доки не впаде, і передайте хід.',
      left: (name: string, hp: number) => `${name}: лишилося ${hp} ХП.`,
      down: (name: string) => `${name} упав. Черга його пропустить.`,
      turn: (name: string) => `Хід: ${name}.`,
      newRound: (n: number, name: string) => `Раунд ${n}. Хід: ${name}.`, // screen readers hear the round, not in spec
      minus: (name: string) => `${name}: мінус 1 ХП`,
      plus: (name: string) => `${name}: плюс 1 ХП`,
    },
    creature: {
      title: 'А як він виглядає?',
      text: 'Десять істот уже чекають у бестіарії майстра, решту він додає сам. Знайшов за назвою чи небезпечністю — усе на одній картці. Захоче, то покаже її гравцям. Доти вони нічого не бачать.',
      bestiary: 'Бестіарій майстра',
      list: 'Істоти', // screen readers
      row: (kind: string, challenge: string) => `${kind} · ${challenge}`,
      master: 'У майстра',
      player: 'У гравця',
      about: (size: string, type: string, ac: number, hp: number, speed: string) => `${size} ${type} · КЗ ${ac} · ХП ${hp} · ${speed}`,
      note: 'Нотатка майстра: вміє торгуватися. Її гравці не побачать.',
      show: 'Показати гравцям',
      hide: 'Сховати від усіх',
      isNew: 'нове',
      nothing: 'Майстер ще нічого не показав',
    },
    notes: {
      title: 'Як звали того корчмаря?',
      text: "Ви вигадали його три сесії тому, а гравці пам'ятають. Майстер записує імена, хід сесії й таємниці, закріплює важливе й шукає за назвою. Гравці цих нотаток не бачать, а свої ведуть у листі.",
      example: 'Це приклад: пишіть що завгодно, після закриття сторінки воно зникне.',
      samples: [
        { name: 'Імена', when: 'вчора, 22:48', pinned: true, text: 'Корчмар — Остап, шепелявить.\nКоваль — Зоряна, боїться мишей.\nСтароста — пан Гнат, щось приховує.' },
        { name: 'Сесія 7', when: 'вчора, 22:31', pinned: false, text: 'Дійшли до старого млина. Мірко поцупив ключ.\n\nДалі: хто запалив світло у вежі?' },
        { name: 'Таємниця старости', when: '19 грудня', pinned: false, text: 'Продав гоблінам мапу підземелля. Гравці ще не знають.' },
        { name: 'Сесія 6', when: '18 грудня', pinned: false, text: 'Заночували в корчмі. Дорнар програв в кості 5 золотих.' },
      ],
    },
    paper: {
      title: 'Знайомо?',
      text: 'Папір ми любимо. Але з ним буває так:',
      pairs: [
        ['На місці ХП аркуш протерся до дірки.', 'Тут ви просто натискаєте мінус.'],
        ['«Скільки в тебе ХП?» Учетверте за бій.', 'Майстер бачить сам.'],
        ['Один шукає закляття в книзі, решта чекає.', 'Запишіть його в лист один раз, і опис завжди під рукою.'],
        ['Персонаж лишився вдома на столі.', 'Увійдіть з будь-якого пристрою, він там.'],
      ] as const,
      honest: 'Кубиків тут немає, і бонуси за вас ніхто не порахує. Це навмисно: кидати й сперечатися про правила веселіше вголос.',
    },
    start: {
      title: 'Як почати',
      text: 'Хто ви за столом?',
      data: "Інтернет потрібен, щоб уперше відкрити сайт і увійти. Далі грайте хоч на дачі без зв'язку. Зберігаємо ваше ім'я, пошту й те, що ви самі записали.",
      statistics:
        'Ще збираємо анонімну статистику через сервіс PostHog: які екрани відкривають і які кнопки натискають. Вимкнути можна в профілі.',
    },
  },
  // «Як користуватися» (0.10; mockup «Steps», «Help»): one text for the landing and the profile.
  howTo: {
    title: 'Як користуватися',
    back: 'До профілю', // not in spec
    who: 'Хто ви за столом',
    player: 'Гравець',
    master: 'Майстер',
    playerSteps: [
      ['Увійдіть', 'Через Google або поштою й паролем.'],
      ['Візьміть персонажа', 'На вкладці «Персонажі» натисніть «Взяти готового» або «Створити персонажа».'],
      ['Скажіть код майстрові', 'Відкрийте лист, меню ≡ угорі. Там код персонажа, 8 символів.'],
      ['Грайте', 'У «Грі» змінюєте ХП, комірки й запаси. Майстер бачить ваші ХП і стани сам.'],
      ['Підлаштуйте лист', 'У «Збірці» додаєте, пересуваєте й прибираєте блоки. Це можна робити будь-коли.'],
    ] as const,
    masterSteps: [
      ['Створіть кампанію', 'Увійдіть, вкладка «Кампанії», кнопка «Створити кампанію».'],
      // The row is «Гравці» in the app (the mockup says «Гравці кампанії», the name of the screen behind it).
      ['Додайте гравців', 'Унизу «Кампанія» → «Гравці» → «Додати персонажа за кодом». Код каже гравець. Тут потрібен інтернет.'],
      ['Підготуйте бій', 'Унизу «Бій» → «Підготувати бій». Далі «+ Додати» (на телефоні «+») → «З бестіарію». Десять істот для прикладу там уже є.'],
      ['Впишіть ініціативу', 'Гравці кидають кубик і кажуть число, ви пишете його в картку. Потім «Почати бій».'],
      ['Ведіть чергу', '«Наступний хід» передає хід. ХП істот знімаєте ви, свої ХП — гравці.'],
      ['Покажіть істоту', 'Відкрийте її картку й натисніть «Показати гравцям». Ваших нотаток вони не побачать.'],
    ] as const,
    installTitle: 'Щоб відкривати, як застосунок',
    devices: 'Ваш пристрій',
    install: [
      ['iPhone, iPad', 'Відкрийте сайт у Safari, натисніть «Поділитися» і додайте сайт на головний екран.'],
      ['Android', 'Відкрийте сайт у Chrome, меню ⋮, установіть або додайте на головний екран.'],
      ['Ноутбук', 'У Chrome чи Edge натисніть значок установлення праворуч в адресному рядку.'],
    ] as const,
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
    takeReady: 'Взяти готового',
    restore: 'Відновити з файлу',
    emptyCampaignsTitle: 'Кампаній ще немає',
    emptyCampaignsText: 'Створіть свою або дайте майстру код персонажа (меню листа ≡)',
    emptyCharactersTitle: 'Персонажів ще немає',
    emptyCharactersText: 'Створіть свого, візьміть готового й одразу грайте або відновіть персонажа з копії файлом',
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
    /** «Паладин рів. 3»; without a class «рів. 3» (decision 133). */
    classLevel: (className: string, level: number) => (className ? `${className} рів. ${level}` : `рів. ${level}`),
    /** The level part alone, kept whole when the class is cut with an ellipsis. */
    level: (level: number) => `рів. ${level}`,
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
    units: 'Відстань у метрах. Змінити можна пізніше в налаштуваннях кампанії',
    submit: 'Створити кампанію',
    offlineLead: 'Немає мережі.',
    offlineText: "Кампанію збережемо на пристрої й синхронізуємо, коли з'явиться інтернет",
    errorLead: 'Не вдалося створити кампанію.',
    errorText: 'Назву збережено, спробуйте ще раз',
  },
  // Campaign screens: bottom menu (DESIGN_SYSTEM BottomNav, spec розд. 5).
  campaignNav: {
    label: 'Меню кампанії',
    players: 'Гравці',
    notes: 'Нотатки',
    campaign: 'Кампанія',
    combat: 'Бій',
    bestiary: 'Бестіарій',
    /** Screen readers: the marker on «Бій» while a combat runs (decision 50). */
    combatRunning: 'Бій, іде бій',
  },
  // Session notes of the master (0.6; spec/notes.md; «Екрани 0.6», Notes*).
  notes: {
    title: 'Нотатки',
    noteTitle: 'Нотатка',
    back: 'До гравців',
    toList: 'До нотаток',
    noteWords: ['нотатка', 'нотатки', 'нотаток'] as const,
    sub: (campaign: string, count: string) => `${campaign} · ${count}`,
    add: 'Нотатка',
    limit: 'Не більше 200 нотаток',
    search: 'Пошук за назвою',
    clearSearch: 'Очистити пошук',
    list: 'Нотатки',
    listPane: 'Список нотаток',
    changed: (when: string) => `Змінено ${when}`,
    pinned: 'закріплено', // screen reader only
    pin: 'Закріпити',
    unpin: 'Відкріпити',
    removedEnd: 'видалено',
    undo: 'Повернути',
    name: 'НАЗВА',
    text: 'ТЕКСТ',
    textPlaceholder: 'Що сталося, хто що сказав, що далі',
    nameHint: (date: string) => `Без назви у списку буде дата: ${date}`,
    counter: (length: number, max: number) => `${length.toLocaleString('uk-UA')} / ${max.toLocaleString('uk-UA')}`,
    autosave: 'Зберігається автоматично',
    autosaveDevice: 'Зберігається на пристрої',
    saving: 'Зберігаємо…',
    saved: 'Збережено',
    savedDevice: 'Збережено на пристрої',
    pick: 'Виберіть нотатку зі списку',
    emptyTitle: 'Нотаток ще немає',
    emptyText: 'Записуйте хід сесії, імена й таємниці. Гравці цього не бачать.',
    noneTitle: 'Нічого не знайдено',
    noneText: 'Шукаємо лише в назвах, не в тексті нотаток.',
    loadingLabel: 'Завантажуємо нотатки', // screen reader only
    errorTitle: 'Не вдалося завантажити нотатки',
    errorText: 'Перевірте мережу й спробуйте ще раз.',
    errorRetry: 'Спробувати ще раз',
    offlineLead: 'Немає мережі.',
    offlineText: 'Нотатки зберігаються на пристрої й надішлються, коли мережа повернеться.',
    goneTitle: 'Цієї нотатки вже немає',
    goneText: 'Її видалено на іншому пристрої. Решта нотаток на місці.',
    goneOk: 'Гаразд',
    writeFailedLead: 'Не вдалося зберегти зміну.', // not in spec
    writeFailedText: 'Сервер її не прийняв. Спробуйте ще раз.', // not in spec
  },
  // Master's bestiary (0.5; spec/bestiary.md; «Екрани 0.5»).
  bestiary: {
    title: 'Бестіарій',
    back: 'До дашборду',
    creatureWords: ['істота', 'істоти', 'істот'] as const,
    sub: 'Один на всі ваші кампанії',
    subCount: (count: string) => `${count} · один на всі ваші кампанії`,
    search: 'Пошук за назвою',
    clearSearch: 'Очистити пошук',
    challenge: 'Небезпечність',
    challengeChip: (values: string) => `Небезп.: ${values}`,
    kind: 'Вид',
    kindChip: (values: string) => `Вид: ${values}`,
    filterReset: 'Скинути',
    filterShow: (n: number) => `Показати ${n}`,
    filterEmpty: 'Тут з\'являться значення з ваших істот', // not in spec
    list: 'Істоти',
    listPane: 'Список істот',
    creaturePane: 'Істота',
    rowChallenge: (v: string) => `небезп. ${v}`,
    noDescription: 'без опису',
    hp: 'ХП',
    ac: 'КЗ',
    add: 'Додати істоту',
    noneTitle: 'Нічого не знайдено',
    noneText: 'Перевірте назву або зніміть фільтри.',
    noneReset: 'Скинути пошук і фільтри',
    emptyTitle: 'Істот ще немає',
    emptyText: 'Додайте монстра чи НПС, щоб узяти його в бій одним натиском.',
    loadingLabel: 'Завантажуємо бестіарій', // screen reader only
    errorTitle: 'Не вдалося завантажити бестіарій',
    errorText: 'Перевірте мережу й спробуйте ще раз.',
    errorRetry: 'Спробувати ще раз',
    neverTitle: 'Бестіарій ще не завантажено',
    neverText: 'Бестіарій завантажиться, коли з\'явиться мережа.',
    offlineLead: 'Немає мережі.',
    offlineText: 'Зміни збережуться на пристрої й надішлються пізніше.',
    offlineNever: 'На цьому пристрої бестіарію ще немає.',
    pick: 'Виберіть істоту зі списку',
    // Card.
    toList: 'До бестіарію',
    edit: 'Змінити',
    menu: 'Меню істоти',
    duplicate: 'Дублювати',
    remove: 'Видалити',
    cardChallenge: (v: string) => `небезпечність ${v}`,
    speed: 'Швидкість',
    abilities: 'Характеристики',
    defence: 'Захист і навички',
    notes: 'Нотатки майстра',
    bare: 'Поки лише назва. Решту можна дописати будь-коли.',
    goneTitle: 'Істоти вже немає',
    goneText: 'Її видалено на іншому пристрої.',
    deleteTitle: (name: string) => `Видалити істоту «${name}»?`,
    deleteText: 'Вона зникне з бестіарію в усіх ваших кампаніях. Повернути не можна.',
    /** 0.9 (250): only when the creature is shown in some campaign. */
    deleteShown: 'Гравці, яким ви її показали, теж більше її не бачитимуть.',
    deleteInCombat: 'Ця істота зараз у бою. НПС лишаться в бою зі своїми значеннями, але без картки.',
    no: 'Ні',
    removed: (name: string) => `Істоту «${name}» видалено`,
    writeFailedLead: 'Не вдалося зберегти зміну.', // not in spec
    writeFailedText: 'Сервер її не прийняв, у бестіарії попереднє значення', // not in spec
    // Form.
    close: 'Закрити',
    newTitle: 'Нова істота',
    editTitle: 'Змінити істоту',
    name: 'Назва',
    hpMax: 'ХП макс.',
    hpFormula: 'Формула ХП',
    hpFormulaPlaceholder: '2к6',
    acNote: 'Примітка до КЗ',
    acNotePlaceholder: 'обладунок, щит',
    speedPlaceholder: '6 м, політ 18 м',
    more: 'Докладніше',
    moreHint: "Усе необов'язкове. Порожнє на картці не показується.",
    groupAbout: 'Опис',
    groupCombat: 'Бій',
    groupCount: (n: number, all: number) => `${n} з ${all}`,
    groupHasText: 'є текст',
    size: 'Розмір',
    sizePlaceholder: 'малий',
    kindPlaceholder: 'гуманоїд',
    alignment: 'Світогляд',
    challengePlaceholder: '1/4 (50)',
    abilityPlaceholder: '14 (+2)',
    saves: 'Кидки рятунку',
    skills: 'Навички',
    vulnerabilities: 'Вразливості',
    resistances: 'Опори',
    damageImmunities: 'Імунітети до ушкоджень',
    conditionImmunities: 'Імунітети до станів',
    senses: 'Чуття',
    languages: 'Мови',
    traits: 'Особливості',
    actions: 'Вчинки',
    reactions: 'Реакції',
    legendaryActions: 'Легендарні вчинки',
    lair: 'Лігво',
    notesField: 'Про вид загалом, гравці не бачать',
    save: 'Зберегти',
    errName: 'Введіть назву',
    errNumber: 'Ціле число від 0 до 999',
    errLong: (over: number, max: number) => `Забагато на ${over}. Не більше ${max} знаків`,
    notSaved: 'Не збережено. Перевірте поля з червоною рамкою.',
    leaveTitle: 'Вийти без збереження?',
    leaveText: 'Введене зникне.',
    leaveStay: 'Лишитися',
    leaveGo: 'Вийти',
  },
  // Combat manager (spec/combat.md 37–67; «Екрани 0.2»).
  combat: {
    title: 'Бій',
    back: 'До дашборду',
    emptyTitle: 'Бою немає',
    /** Names the button as it looks (239): «+» on the phone, «+ Додати» from 768 px. */
    emptyText: (phone: boolean) =>
      `У бій одразу потраплять усі гравці кампанії. Монстрів додасте кнопкою «${phone ? '+' : '+ Додати'}».`,
    start: 'Почати бій',
    // Preparation (0.4, decisions 149, 150, 167; spec/combat.md «Підготовка бою»).
    prepare: 'Підготувати бій',
    prepareHint: 'Додайте монстрів та ініціативу заздалегідь, раунд 1 почнеться пізніше',
    prepTitle: 'Підготовка бою',
    prepInitiative: (k: number, n: number) => `ініціатива ${k} з ${n}`,
    prepStartHint: 'Гравці не бачать підготовки. «Почати бій» відсортує чергу за ініціативою й почне раунд 1.',
    prepCancel: 'Скасувати',
    prepCancelDesktop: 'Скасувати підготовку',
    prepCancelTitle: 'Скасувати підготовку?', // decision 188
    prepCancelText: 'НПС та ініціатива зітруться. Накладені стани ⚑ лишаться на гравцях.',
    prepCancelYes: 'Так, скасувати',
    fromBestiary: 'З бестіарію',
    fromBestiaryHint: 'Ваші монстри: ХП, КЗ і швидкість уже заповнено',
    // «З бестіарію» (0.5, decisions 200, 214).
    pickEmpty: 'Істот ще немає.',
    pickEmptyHint: 'Додайте їх у «Бестіарії» в нижньому меню.',
    pickNever: "Бестіарій завантажиться, коли з'явиться мережа.",
    pickNeverHint: 'НПС можна додати вручну.',
    pickError: 'Не вдалося завантажити бестіарій.',
    speed: 'Швидкість',
    creatureCard: 'Картка з бестіарію',
    /** The creature's own notes under an NPC, apart from the notes of this NPC (223). */
    creatureNotes: 'Нотатки майстра про вид',
    creatureGone: 'Картку видалено з бестіарію',
    creatureWait: "Картка завантажиться, коли з'явиться мережа",
    /** The rules refuse a bigger combat; not in spec. */
    errTooMany: (max: number, now: number) => `У бою не більше ${max} учасників, зараз ${now}`,
    addNpcRowHint: 'Нова картка збережеться й у бестіарії',
    // Without a fight and in preparation (decisions 147, 194).
    whoTitle: 'Хто буде в бою',
    /** From the «Екрани 0.3.1» mockup («4 гравці · лише для перегляду»), not in spec. */
    whoSub: (count: string) => `${count} · лише для перегляду`,
    /** In preparation (194). */
    whoTapHint: 'натисніть картку, щоб відкрити',
    whoEmpty: 'Гравців ще немає',
    whoLoading: 'Завантаження гравців', // screen reader only
    whoError: 'Не вдалося завантажити гравців', // not in spec
    errorTitle: 'Не вдалося відкрити бій',
    errorText: 'Копії бою на цьому пристрої немає, а сервер не відповів. Перевірте мережу.',
    errorRetry: 'Спробувати ще',
    loadingLabel: 'Завантаження бою', // screen reader only
    round: (n: number) => `Раунд ${n}`,
    participantWords: ['учасник', 'учасники', 'учасників'] as const,
    enterInitiative: 'введіть ініціативу гравців',
    selected: (name: string) => `вибрано: ${name}`,
    sort: 'Сортувати за ініціативою',
    sorted: 'Чергу відсортовано за ініціативою', // screen reader only (105)
    end: 'Завершити бій',
    next: 'Наступний хід',
    // At least one participant (289).
    needOne: 'Додайте хоча б одного учасника',
    nobodyTitle: 'У бою нікого немає',
    nobodyAdd: 'Додати учасників',
    queue: 'Черга бою',
    turnTag: 'ХІД',
    turnNow: (name: string) => `Хід: ${name}`,
    separator: (n: number) => `РАУНД ${n}`,
    separatorLabel: (n: number) => `Далі раунд ${n}`,
    initiativeShort: 'ІНІЦ',
    initiativeOf: (name: string) => `Ініціатива ${name}`,
    initiativeEmpty: 'не введено',
    npc: 'НПС',
    hp: 'ХП',
    ac: 'КЗ',
    zeroHp: '0 ХП',
    /** Screen reader for «+5» after the maximum (222). */
    tempHp: (n: number) => `тимчасові ХП: ${n}`,
    hpLabel: (percent: number) => `ХП ${percent}%`,
    online: 'онлайн',
    offline: 'не в мережі',
    imposed: 'накладений',
    menu: (name: string) => `Меню: ${name}`,
    add: 'Додати в бій',
    addShort: 'Додати', // «+ Додати» in the header (221)
    offlineLead: 'Немає мережі.',
    offlineText: 'Бій зберігається на пристрої й надішлеться, коли мережа повернеться. Гравців показано за останнім відомим станом.',
    // Card menu (49, 53, 56).
    states: 'Стани ⚑',
    up: 'Вище',
    down: 'Нижче',
    remove: 'Прибрати з бою',
    removeHintPlayer: 'Гравець лишається в кампанії. Повернути можна 5 с або через «+».',
    removed: (name: string) => `${name}: прибрано з бою`,
    undo: 'Повернути',
    // «Додати в бій» (63).
    addNpcRow: 'Створити НПС або монстра',
    playersOut: 'Гравці поза боєм',
    playersOutHint: 'Гравець стане в кінець черги без ініціативи.',
    // «Додати НПС» (64).
    addNpcTitle: 'Додати НПС',
    fromCreatureHint: 'Зміни діють лише в цьому бою, картка в бестіарії лишиться як є.',
    name: 'Назва',
    count: 'Кількість',
    // «Створити НПС або монстра»: the new card is saved in the bestiary too (0.10.3).
    createHint: 'Картка збережеться й у бестіарії. Решту можна дописати там.',
    sameName: 'У бестіарії вже є така картка.',
    takeExisting: 'Взяти з бестіарію',
    createAnyway: 'Створити',
    less: 'Менше',
    more: 'Більше',
    hpMax: 'ХП макс.',
    initiative: 'Ініціатива',
    errName: 'Введіть назву',
    errNameLong: 'Не більше 40 знаків',
    errNumber: 'Ціле число від −999 до 999',
    errNumberPositive: 'Ціле число від 0 до 999',
    // Current HP of an NPC by a tap on «current / max» (decision 99).
    hpCurrent: 'Поточні ХП',
    hpValue: (cur: number, max: number) => `ХП ${cur} з ${max}. Ввести точне значення`, // screen reader only
    errHp: 'Введіть ціле число', // states-text.md «Межі»
    batchHint: (names: string[]) =>
      names.length > 1
        ? `Буде ${names.map((n) => `«${n}»`).join(', ')}: у кожного свої ХП, ініціатива спільна. Порожні поля покажуться «—».`
        : 'Порожні поля покажуться «—».',
    batchHintMany: (first: string, last: string, n: number) =>
      `Буде ${n}: від «${first}» до «${last}»: у кожного свої ХП, ініціатива спільна. Порожні поля покажуться «—».`,
    addN: (n: number) => `Додати ${n}`,
    // NPC screen (54).
    npcSub: (initiative: string) => `НПС · ініціатива ${initiative}`,
    /** The player's card opened in preparation («Екрани 0.4.1» mockup). */
    playerSub: (classLevel: string, initiative: string) => `${classLevel} · ініціатива ${initiative}`,
    npcMenu: 'Меню НПС',
    // The panel is for reading, the form «Змінити» (223).
    edit: 'Змінити',
    done: 'Готово',
    backToQueue: 'Назад',
    hpMinus: 'Мінус 1 ХП',
    hpPlus: 'Плюс 1 ХП',
    conditions: 'Стани',
    addCondition: 'Стан',
    removeCondition: (name: string) => `Зняти стан ${name}`,
    notes: 'Нотатки майстра',
    autosave: 'Зміни зберігаються самі',
    zeroHint: '«Наступний хід» пропускає цього НПС. Підніміть ХП, щоб повернути.',
    errNameEmpty: (old: string) => `Назва не може бути порожньою. Збережено стару: «${old}»`,
    goneTitle: 'Цього учасника вже немає в бою',
    goneText: 'Його прибрали або бій завершили на іншому пристрої.',
    toCombat: 'До бою',
    panel: 'Вибрана картка',
    panelEmpty: 'Черга порожня',
    // «Стани ⚑» (56).
    statesTitle: (name: string) => `Стани ⚑ · ${name}`,
    statesHint: (name: string) => `Стан одразу з'являється в листі гравця ${name}. Хто наклав, гравець не бачить.`,
    // «Завершити бій?» (65).
    endTitle: 'Завершити бій?',
    endText: 'НПС, ініціатива, хід і раунди зітруться. Накладені стани ⚑ лишаться на гравцях.',
    endNo: 'Ні',
    endYes: 'Так, завершити',
    writeFailedLead: 'Не вдалося зберегти зміну.', // not in spec
    writeFailedText: 'Сервер її не прийняв, у бою попереднє значення', // not in spec
  },
  // Master dashboard (spec розд. 5, схеми 3, 20B; «Екрани 0.1» група 3).
  dashboard: {
    layout: 'Розкладка карток',
    layouts: { column: 'Одна колонка', grid: 'Сітка', row: 'Один рядок' },
    /** Screen readers after «Вище» / «Нижче» or a drop: «Арін: місце 2 з 5». */
    cardPlace: (name: string, n: number, count: number) => `${name}: місце ${n} з ${count}`,
    cards: 'Картки гравців',
    back: 'На головний екран',
    master: 'Майстер',
    loading: 'завантажуємо…',
    loadingLabel: 'Завантаження гравців', // screen reader only
    notSynced: 'не синхронізовано',
    hp: 'ХП',
    ac: 'КЗ',
    passivePerception: 'Пас. уваж.',
    speed: 'Швидк.',
    speedFull: 'Швидкість', // screen reader
    justChanged: '· щойно змінилось',
    dying: '· при смерті',
    online: 'онлайн',
    offline: 'не в мережі',
    /** Tablet: «не в мережі · 20:41». */
    offlineAt: (time: string) => `не в мережі · ${time}`,
    lastStateAt: (time: string) => `останній стан о ${time}`,
    hpLabel: (percent: number) => `ХП ${percent}%`,
    offlineLead: 'Немає мережі.',
    offlineText: "Показано останній відомий стан. Зміни гравців з'являться, коли повернеться мережа",
    offlineEmptyText: 'Кампанію збережено на пристрої. Налаштування працюють',
    serverLead: 'Сервер не відповідає.',
    serverText: (time: string) => `Показано збережене о ${time}`,
    retry: 'Ще раз',
    errorTitle: 'Не вдалося завантажити гравців',
    errorText: "Перевірте з'єднання й спробуйте ще раз. Ваші дані не загубились",
    errorRetry: 'Спробувати ще раз',
    toHome: 'На головний екран',
    emptyTitle: 'Гравців ще немає',
    emptyText: 'Попросіть у гравців коди персонажів і додайте їх',
    emptyOfflineText: "Додати персонажа за кодом можна, коли з'явиться інтернет",
    addCharacter: 'Додати персонажа',
  },
  // Profile (spec розд. 18 схема 22; «Екрани 0.1» група 5).
  profile: {
    title: 'Профіль',
    back: 'На головний екран',
    account: 'Акаунт',
    name: "Ім'я",
    namePlaceholder: "Ваше ім'я",
    autosave: "Зберігається автоматично. Ім'я бачать майстри й гравці ваших кампаній",
    nameEmpty: (previous: string) => `Введіть ім'я. Збережено попереднє: «${previous}»`,
    nameFailed: (previous: string) => `Не вдалося зберегти ім'я. Збережено попереднє: «${previous}». Спробуйте ще раз`,
    nameOffline: "Ім'я можна змінити, коли з'явиться мережа",
    email: 'Пошта',
    method: 'Спосіб входу',
    methods: { google: 'Google', email: 'Пошта й пароль' }, // «Пошта й пароль»: not in spec
    /** The name of a new account without a Google name (265). */
    defaultName: 'Гравець',
    statistics: 'Анонімна статистика',
    statisticsHint: 'Які екрани відкривають і які кнопки натискають. Без імен, пошти й вмісту листів',
    sources: 'Джерела',
    sourcesWhat: 'Приклади істот і заклять, готові персонажі.', // before the line about the changes (0.7, 0.10)
    offlineLead: 'Немає мережі.',
    offlineText: "Зміни в листах надішлються, коли вона з'явиться",
    signOut: 'Вийти',
    signOutHint: 'Персонажі й кампанії лишаються в акаунті',
    checking: 'Перевіряємо…', // not in spec: while looking for unsent changes
    signingOut: 'Виходимо…', // not in spec
    confirmTitle: 'Вийти з акаунта?',
    confirmText: 'Персонажі й кампанії лишаться в акаунті. Щоб повернутися, увійдіть знову.',
    unsentTitle: 'Вийти без мережі?',
    unsentText: 'Частину змін ще не надіслано. Якщо вийти зараз, вони пропадуть з цього пристрою.',
    unsentAdvice: 'Краще дочекатися мережі: зміни надішлються самі.',
    cancel: 'Скасувати',
    confirm: 'Вийти',
    confirmAnyway: 'Все одно вийти',
    signOutFailed: 'Не вдалося вийти. Спробуйте ще раз', // not in spec
  },
  // Read-only sheet of the master (spec розд. 18 схема 26; «Екрани 0.1» група 3).
  readSheet: {
    back: 'До дашборду',
    readOnly: 'лише читання',
    loading: 'завантажуємо…',
    loadingLabel: 'Завантажуємо лист',
    online: 'онлайн',
    offline: 'не в мережі',
    /** Header, player offline: «не в мережі · 20:41». */
    offlineAt: (time: string) => `не в мережі · ${time}`,
    /** Header, master offline: «стан на 21:05». */
    stateAt: (time: string) => `стан на ${time}`,
    playerOfflineLead: (name: string) => `${name} не в мережі.`,
    /**
     * DESIGN_SYSTEM: «Її зміни з'являться, коли вона повернеться». The app does
     * not know the player's gender: neutral wording (proposal in the PR).
     */
    playerOfflineText: (time: string | null) =>
      `${time ? `Останній стан о ${time}. ` : ''}Зміни з'являться, коли гравець повернеться`,
    offlineLead: 'Немає мережі.',
    offlineText: (time: string | null) => (time ? `Показано стан на ${time}` : 'Показано останній відомий стан'),
    serverLead: 'Сервер не відповідає.',
    serverText: (time: string | null) => (time ? `Показано збережене о ${time}` : 'Показано збережене на пристрої'),
    retry: 'Ще раз',
    errorTitle: 'Не вдалося відкрити лист',
    errorText: "Перевірте з'єднання й спробуйте ще раз",
    errorRetry: 'Спробувати ще раз',
    goneTitle: 'Цього персонажа вже немає в кампанії',
    goneText: 'Гравець замінив його іншим, або персонажа прибрали з кампанії',
    toDashboard: 'До дашборду',
  },
  // Campaign settings (spec розд. 4, 18 схема 28C; «Екрани 0.1» група 4, схема 4).
  campaignSettings: {
    title: 'Налаштування',
    loadingLabel: 'Завантаження налаштувань',
    general: 'Загальне',
    name: 'Назва',
    namePlaceholder: 'Назва кампанії',
    autosave: 'Зберігається автоматично',
    nameEmpty: (previous: string) => `Введіть назву кампанії. Збережено попередню: «${previous}»`,
    players: 'Гравці',
    /** Screen readers: «Гравці, 5». */
    playersLabel: (count: number) => `Гравці, ${count}`,
    units: 'Одиниці виміру',
    distance: 'Відстань',
    meters: 'метри',
    feet: 'фути',
    unitsHint: 'Змінюється лише підпис у листах, числа не перераховуються',
    lists: 'Списки',
    conditions: 'Стани',
    /** Screen readers: «Стани, 14». */
    conditionsLabel: (count: number) => `Стани, ${count}`,
    /** Tag of a later row: «з 0.3». */
    since: (version: string) => `з ${version}`,
    deleteCampaign: 'Видалити кампанію',
    deleteHint: 'Персонажі лишаться в гравців у меню «Персонажі»',
    offlineLead: 'Немає мережі.',
    offlineText: "Зміни збережемо на пристрої й синхронізуємо, коли з'явиться інтернет",
    errorTitle: 'Не вдалося відкрити налаштування',
    errorText: 'На пристрої немає збереженої копії, а сервер не відповідає. Перевірте інтернет',
    errorRetry: 'Спробувати ще раз',
    toPlayers: 'До гравців',
    // 28C
    deleteTitle: (name: string) => `Видалити «${name}»?`,
    deletePoints: [
      'Гравці лишаться з персонажами без кампанії і побачать повідомлення',
      'Кампанія зникне з їхніх списків',
      'Повернути не можна',
    ],
    confirmLabel: 'Введіть назву кампанії для підтвердження',
    cancel: 'Скасувати',
    confirmDelete: 'Видалити',
    deleting: 'Видаляємо…',
    deleteNeedsNetwork: 'Видалення потребує інтернету',
    deleteFailed: 'Не вдалося видалити кампанію. Перевірте інтернет і спробуйте ще раз', // not in spec
  },
  // Campaign conditions list (spec/campaign.md «Список станів кампанії», 0.3, decisions 125–128).
  conditionsList: {
    title: 'Стани',
    back: 'До налаштувань',
    loadingLabel: 'Завантаження станів',
    add: '+ Додати стан',
    limit: 'Не більше 30 станів',
    emptyTitle: 'Станів ще немає',
    emptyText: 'Додайте стани, які накладатимете гравцям',
    edit: (name: string) => `Змінити ${name}`,
    remove: (name: string) => `Видалити ${name}`,
    hasDescription: 'є опис',
    sheetNew: 'Новий стан',
    name: 'Назва',
    namePlaceholder: 'Наприклад, Отруєний',
    description: "Опис (необов'язково)",
    descriptionPlaceholder: '– кожен пункт з нового рядка',
    save: 'Зберегти',
    errEmpty: 'Введіть назву стану',
    errRepeat: 'Такий стан уже є в списку',
    errExhaustion: 'Виснаження — окремий стан з рівнями',
    offlineLead: 'Немає мережі.',
    offlineText: "Зміни збережемо на пристрої й синхронізуємо, коли з'явиться інтернет",
    failed: 'Не вдалося зберегти список станів. Спробуйте ще раз',
    errorTitle: 'Не вдалося відкрити стани',
    errorText: 'На пристрої немає збереженої копії, а сервер не відповідає. Перевірте інтернет',
    errorRetry: 'Спробувати ще раз',
    /** The right column of the settings (147): from the «Екрани 0.3.1» mockup, not in spec. */
    paneSub: (count: number) => `${count} · опис бачать гравці й майстер на плашках`,
  },
  // The player's bestiary (0.9; spec/player-bestiary.md «Гравець»).
  playerBestiary: {
    title: 'Бестіарій',
    back: 'До листа',
    menuNew: 'Нова картка від майстра',
    menuCampaign: 'Ваші істоти й картки від майстра',
    menuOwn: 'Ваші істоти',
    menuButtonNew: 'Меню листа, нова картка в бестіарії',
    shared: 'Від майстра',
    own: 'Мої',
    group: (title: string, count: number) => (count > 0 ? `${title} · ${count}` : title),
    noShared: 'Майстер ще не показав жодної істоти',
    noOwn: 'Тут будуть істоти, яких ви додасте самі',
    limit: 'Не більше 50 на персонажа. Щоб додати нову, видаліть якусь.',
    isNew: 'нове',
    fromMaster: 'від майстра', // screen reader only
    noneText: 'Перевірте назву.',
    noneReset: 'Очистити пошук',
    emptyText: 'Своїх можна додати самому: фамільяра, скакуна чи того, кого вже зустріли.',
    soloTitle: 'Істот ще немає',
    soloText: "Додайте свою. Бестіарій майстра з'явиться, коли вас додадуть у кампанію.",
    neverText: "Завантажиться, коли з'явиться мережа.",
    readOnly: 'Від майстра · лише читання',
    bareShared: 'Поки лише назва. Решту майстер ще не заповнив.',
    goneTitle: 'Картки вже немає',
    goneText: 'Майстер її прибрав.',
    deleteText: 'Повернути не можна.',
    /** The copy and the deletion need all own creatures. */
    wait: 'Бестіарій персонажа ще не завантажено на цей пристрій', // not in spec
  },
  // «Показати гравцям» (0.9; spec/player-bestiary.md «Майстер»).
  share: {
    button: 'Показати гравцям',
    region: 'Кому показано',
    all: 'Бачать усі:',
    some: 'Бачать:',
    one: 'Бачить:',
    stale: 'Після показу картку змінено. Гравці бачать попередню, доки не покажете ще раз.',
    text: (name: string) => `Позначені бачать усю картку «${name}», крім ваших нотаток.`,
    textHide: 'Зніміть позначку, щоб сховати.',
    players: 'Гравці кампанії',
    markAll: 'Позначити всіх',
    unmarkAll: 'Зняти всіх',
    show: 'Показати',
    done: 'Готово',
    hideAll: 'Сховати від усіх',
    pickOne: 'Виберіть хоча б одного гравця',
    noPlayers: 'У кампанії ще немає гравців. Додайте їх у «Кампанія» → «Гравці».',
    failed: 'Не вдалося зберегти, кому показано. Спробуйте ще раз', // not in spec
    unknown: 'Не вдалося завантажити, кому показано картку.', // not in spec
    unknownOffline: "Показати гравцям можна буде, коли з'явиться мережа: на цьому пристрої ще немає списку, кому показано.", // not in spec
  },
  // Campaign players (spec розд. 4 «Гравці кампанії», схема 10; «Екрани 0.1» група 4).
  players: {
    title: 'Гравці кампанії',
    back: 'До налаштувань',
    loadingLabel: 'Завантаження гравців',
    /** «Паладин рів. 3 · гравець Олег». */
    line: (classLevel: string, player: string) => `${classLevel} · гравець ${player}`,
    player: (player: string) => `гравець ${player}`,
    /** Screen readers: «Арін, Паладин 3, гравець Олег, онлайн». */
    rowLabel: (name: string, classLevel: string, player: string, status: string) =>
      [name, classLevel, `гравець ${player}`, status].filter(Boolean).join(', '),
    remove: 'Прибрати',
    removeLabel: (name: string) => `Прибрати ${name} з кампанії`,
    add: 'Додати персонажа за кодом',
    offlineLead: 'Немає мережі.',
    offlineText: "Додати й прибрати гравців можна, коли з'явиться інтернет",
    needsNetwork: 'Додавання й прибирання потребують інтернету',
    emptyTitle: 'Гравців ще немає',
    emptyText: 'Попросіть у гравця код персонажа: він у меню листа ≡ → «Код персонажа»',
    errorTitle: 'Не вдалося завантажити гравців',
    errorText: 'На пристрої немає збереженої копії, а сервер не відповідає',
    errorRetry: 'Спробувати ще раз',
    // Remove sheet. Names are not declined: «Прибрати Тарн з кампанії?».
    removeTitle: (name: string) => `Прибрати ${name} з кампанії?`,
    removeStaysBefore: 'Персонаж лишиться в гравця ',
    removeStaysAfter: ' без кампанії',
    removePoints: ['Ви більше не бачитимете його лист', 'Накладені стани буде скинуто'],
    cancel: 'Скасувати',
    confirmRemove: 'Прибрати',
    removeFailed: 'Не вдалося прибрати гравця. Спробуйте ще раз', // not in spec
  },
  // Add a character by code and replace (spec розд. 16, схема 30; «Екрани 0.1» група 4).
  addCharacter: {
    title: 'Додати персонажа',
    code: 'Код персонажа',
    hint: '8 символів. Гравець бачить код у меню листа ≡ → «Код персонажа» і каже його вам',
    searching: 'Шукаємо персонажа',
    noCampaign: 'Без кампанії',
    player: 'Гравець: ',
    /** Screen readers: «Знайдено: Нір, Розбійниця 1, гравець Олег, без кампанії». */
    foundLabel: (name: string, classLevel: string, player: string) =>
      ['Знайдено: ' + name, classLevel, `гравець ${player}`, 'без кампанії'].filter(Boolean).join(', '),
    check: 'Перевірте з гравцем, що це той персонаж',
    submit: 'Додати в кампанію',
    adding: 'Додаємо…',
    errEmpty: 'Введіть код персонажа',
    errShort: 'Код має 8 символів, як N4RX-K7QM',
    errNotFound: 'Код не знайдено. Перевірте код у гравця',
    errTaken: 'Персонаж уже в іншій кампанії. Його має прибрати майстер тієї кампанії',
    errOwn: 'Це ваш персонаж: майстер не грає у своїй кампанії',
    errAlreadyHere: 'Цей персонаж уже в цій кампанії', // not in spec
    errLookup: 'Не вдалося перевірити код. Спробуйте ще раз', // not in spec
    errAdd: 'Не вдалося додати персонажа. Спробуйте ще раз', // not in spec
    offlineLead: 'Немає мережі.',
    offlineText: 'Щоб знайти персонажа за кодом, потрібен інтернет',
    needsNetwork: 'Додавання потребує інтернету',
    // Replace sheet (3a). Names are not declined.
    replaceTitle: (player: string) => `Замінити персонажа гравця ${player}?`,
    replaceLeadBefore: 'У цій кампанії вже є його персонаж ',
    replaceLeadAfter: '. В одній кампанії в гравця один персонаж',
    replaceStays: (player: string) => ` лишиться в гравця ${player} без кампанії`,
    replaceStates: (old: string) => `Накладені стани персонажа ${old} буде скинуто`,
    replacePlace: (old: string) => ` стане на місце персонажа ${old} на дашборді`,
    cancel: 'Скасувати',
    replace: 'Замінити',
  },
  // Unlink notices (spec розд. 18 схема 27; «Екрани 0.1» група 5). Names are not declined.
  unlink: {
    removedTitle: (campaign: string | null) =>
      campaign ? `Вас прибрано з кампанії «${campaign}»` : 'Вас прибрано з кампанії',
    removedText: (name: string) => `Персонаж ${name} лишився у вас без кампанії. Накладені майстром стани скинуто.`,
    deletedTitle: (campaign: string | null) => (campaign ? `Кампанію «${campaign}» видалено` : 'Кампанію видалено'),
    deletedText: (name: string) =>
      `Майстер видалив кампанію. Персонаж ${name} лишився у вас без кампанії, накладені стани скинуто.`,
    replacedTitle: (name: string, campaign: string | null) =>
      campaign ? `Персонажа ${name} замінено в кампанії «${campaign}»` : `Персонажа ${name} замінено в кампанії`,
    replacedText: (name: string) =>
      `Майстер додав у кампанію іншого вашого персонажа. Персонаж ${name} лишився у вас без кампанії, накладені стани скинуто.`,
    ok: 'Гаразд',
  },
  // Restore from a file (spec розд. 10, 18 схема 24; «Екрани 0.1» група 5).
  restore: {
    title: 'Відновити з файлу',
    back: 'До персонажів',
    lead: 'Оберіть копію листа (.json), яку зберегли раніше через меню листа ≡ → «Зберегти копію».',
    infoBefore: 'З копії буде створено ',
    infoBold: 'нового персонажа',
    infoAfter: ': вкладки, блоки й значення. У нього буде новий код і не буде кампанії. Наявні персонажі не зміняться.',
    pick: 'Обрати файл .json',
    pickOther: 'Обрати інший файл',
    checking: 'Перевіряємо файл…',
    size: (kb: number) => `${kb} КБ`,
    bad: 'Файл пошкоджено або створено не цим застосунком. Персонажа не створено.',
    newer: 'Копію створено новішою версією застосунку. Оновіть застосунок і спробуйте знову. Персонажа не створено.',
    confirmTitle: 'Створити персонажа з копії?',
    copyFrom: (date: string) => `копія від ${date}`,
    points: [
      "З'явиться новий персонаж з новим кодом, без кампанії",
      'Щоб грати ним у кампанії, скажіть майстру новий код',
      'Наявні персонажі не зміняться',
    ],
    cancel: 'Скасувати',
    create: 'Створити',
    errorText: 'Не вдалося створити персонажа. Файл лишився на пристрої, спробуйте ще раз', // not in spec
    done: 'Персонажа створено з копії. Новий код у меню листа ≡',
  },
  // Master's campaign copy (spec/profile-backup.md «Відновлення кампанії», 0.3, decision 131).
  campaignBackup: {
    save: 'Зберегти копію кампанії',
    saveHint: 'Файл з налаштуваннями, станами, боєм і нотатками сесії. Листів гравців у ньому немає',
    // With the bestiary (0.5, 199). The spec gives the meaning, not the words.
    saveBestiaryHint: 'У файлі будуть усі нотатки сесії й весь ваш бестіарій з нотатками майстра. Не надсилайте файл гравцям',
    saveNeedsNetwork: "Бестіарій ще не завантажено на цей пристрій. Копія збережеться, коли з'явиться мережа",
    saveLoading: 'Завантажуємо бестіарій, потім збережемо файл…',
    saveNotesNeedNetwork: "Нотатки сесії ще не завантажено на цей пристрій. Копія збережеться, коли з'явиться мережа",
    saveNotesLoading: 'Завантажуємо нотатки сесії, потім збережемо файл…',
    restoreLoading: 'Бестіарій ще завантажується. Спробуйте за мить',
    saved: 'Копію кампанії збережено у файл',
    restore: 'Відновити кампанію з файлу',
    title: 'Відновити кампанію з файлу',
    back: 'До кампаній',
    lead: 'Оберіть копію кампанії (.json), яку зберегли раніше в налаштуваннях кампанії → «Зберегти копію кампанії».',
    infoBefore: 'З копії буде створено ',
    infoBold: 'нову кампанію',
    infoAfter: ': назва, налаштування, стани з описами, нотатки сесії й бій з монстрами та НПС. Гравців і накладених станів у ній не буде. Наявні кампанії не зміняться.',
    bad: 'Файл пошкоджено або створено не цим застосунком. Кампанію не створено.',
    newer: 'Копію створено новішою версією застосунку. Оновіть застосунок і спробуйте знову. Кампанію не створено.',
    character: 'Це копія листа персонажа, а не кампанії. Її відновлюють на вкладці «Персонажі». Кампанію не створено.',
    confirmTitle: 'Створити кампанію з копії?',
    points: ["З'явиться нова кампанія без гравців", 'Персонажів додайте знову за кодами'],
    /** Creatures of the file (0.5, 199). */
    creaturesAdded: (n: number, words: string) => `До бестіарію додасться ${n} ${words}. Наявні не зміняться`,
    creaturesNone: 'Усі істоти з копії вже є у вашому бестіарії, вони не зміняться',
    creaturesUnknown: 'Істоти з копії додадуться до бестіарію. Наявні не зміняться',
    restoreNeedsNetwork: "Бестіарій ще не завантажено на цей пристрій. Відновіть копію, коли з'явиться мережа",
    create: 'Створити',
    cancel: 'Скасувати',
    errorText: 'Не вдалося створити кампанію. Файл лишився на пристрої, спробуйте ще раз',
    done: 'Кампанію створено з копії',
    /** On the new campaign's dashboard, once. */
    hadPlayers: (names: string) => `У копії були: ${names}`,
    hadPlayersHint: 'Додайте їх знову за кодами персонажів',
    closeHint: 'Закрити підказку', // screen reader only (decision 143)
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
    info: "Лист створиться з ХП, КЗ, пас. уваж. і бонусом ініціативи зі значенням 0. Змінити їх можна в режимі «Збірка», у ньому лист і відкриється. Код персонажа з'явиться в меню листа ≡",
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
  /** Menu «⋯» of a row (225): «Список», «Ресурс ±», session notes. */
  rowMenu: {
    label: (name: string) => `Дії: ${name}`,
    remove: 'Видалити',
  },
  sheet: {
    title: 'Лист персонажа',
    back: 'На головний екран',
    modeLabel: 'Режим листа',
    play: 'Гра',
    build: 'Збірка',
    tabsLabel: 'Вкладки листа',
    buildSub: 'Редагувати лист',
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
    // «Дані персонажа» in «Збірка» (spec/sheet.md, 0.1.1).
    characterDataTitle: 'Дані персонажа', // not in spec
    characterDataOpen: 'Змінити ім\'я, клас, рівень і расу', // screen reader only, not in spec
    characterDataSave: 'Зберегти',
    emptyTabTitle: (tab: string) => `У вкладці «${tab}» ще порожньо`,
    emptyTabText: 'Додайте блоки в режимі «Збірка»',
    toBuild: 'Перейти в «Збірку»',
    emptyTabBuild: 'Додайте блок',
    // Own tabs (0.7, spec/tabs.md).
    newTab: 'Нова вкладка',
    renameTab: 'Перейменувати вкладку',
    tabName: 'Назва',
    tabAdd: 'Додати',
    tabSave: 'Зберегти',
    errTabName: 'Введіть назву вкладки',
    tabsLimit: 'Не більше 10 вкладок',
    tabRename: 'Перейменувати',
    tabLeft: 'Лівіше',
    tabRight: 'Правіше',
    /** Screen readers: a tab moved from ⋯ or dragged (0.10.7). */
    tabPlace: (tab: string, n: number, count: number) => `${tab}: місце ${n} з ${count}`,
    tabDelete: 'Видалити',
    deleteTabTitle: (tab: string) => `Видалити вкладку «${tab}»?`,
    deleteTabBlocks: (n: number) => `Разом із нею видалиться вся інформація з вкладки: блоків — ${n}. Повернути її не можна.`,
    deleteTabSystem: 'ХП, КЗ та інші системні блоки перейдуть в «Основну».',
    noOtherTabsTitle: 'Інших вкладок немає',
    noOtherTabsText: 'Додайте вкладку для навичок, заклять чи нотаток.',
    systemNote: 'Системний блок: видно майстру завжди, назву й видалення заблоковано',
    hpFields: { current: 'поточні', max: 'макс.', temp: 'тимчасові' },
    tileFields: { ac: 'КЗ', initiativeBonus: 'бонус ініц.', passivePerception: 'пас. уваж.' },
    tilesType: 'числа',
    // Block tags (DESIGN_SYSTEM Block).
    // Header marks are icons only (decision 107): screen reader and desktop tooltip.
    tagVisible: 'Видно майстру',
    tagStatic: 'Статичний: у грі не змінюється',
    tagPrivate: 'Приховано від майстра',
    /** Read-only sheet (26): a block the player has just changed, 5 s. */
    justChanged: 'щойно змінилось',
    // ХП (HitPoints).
    hp: 'ХП',
    hpMinus: 'Мінус 1 ХП', // screen reader only, not in spec
    hpPlus: 'Плюс 1 ХП', // screen reader only, not in spec
    hpValue: (cur: number, max: number) => `ХП ${cur} з ${max}. Ввести точне значення`, // screen reader only
    hpExact: 'Поточні ХП', // not in spec
    hpTemp: (n: number) => `тимчасові ХП: ${n}`,
    hpTempTap: (n: number) => `Тимчасові ХП ${n}. Ввести точне значення`, // screen reader only
    hpTempField: 'Тимчасові ХП',
    errHpTemp: 'Введіть ціле число від 0',
    collapseLabel: (title: string) => `Згорнути ${title}`,
    expandLabel: (title: string) => `Розгорнути ${title}`,
    collapsedTitle: (title: string, n: number) => `${title} · ${n}`,
    hpReadValue: (cur: number, max: number) => `ХП ${cur} з ${max}`, // screen reader only
    // Tiles.
    ac: 'КЗ',
    initiative: 'Ініціатива',
    passive: 'Пас. уваж.',
    speed: 'Швидкість',
    speedEmpty: 'Швидкість: не введено', // screen reader only
    speedField: (unit: string) => `Швидкість, ${unit}`,
    errSpeed: (kept: string) => `Число від 0 до 999, після коми один знак. Збережено попереднє: ${kept}`,
    proficiency: 'Бонус майстерності',
    proficiencyField: 'бонус майст.',
    errProficiency: (kept: string) => `Ціле число від 0 до 99. Збережено попереднє: ${kept}`,
    /** Four tiles in a row (217), five from 0.10.4 (293). */
    tileShort: { ac: 'КЗ', initiativeBonus: 'Ініц.', passivePerception: 'Пас. ув.', speed: 'Швидк.', proficiencyBonus: 'Майст.' },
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
    /** Read-only sheet (26) without conditions: «Стани · немає». */
    noConditions: 'немає',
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
    slotSpend: (lvl: string) => `${lvl} рівень: витратити комірку`, // screen reader only, not in spec
    slotReturn: (lvl: string) => `${lvl} рівень: повернути комірку`, // screen reader only, not in spec
    errInteger: 'Введіть ціле число', // states-text.md «Межі»
    minus: (title: string) => `${title}: мінус 1`, // screen reader only
    plus: (title: string) => `${title}: плюс 1`, // screen reader only
    // List rows (DESIGN_SYSTEM ListRows, v12).
    marks: { none: 'без володіння', proficient: 'володіння', expertise: 'експертиза' },
    markLabel: (name: string, mark: string) => `${name}: ${mark}`, // screen reader only
    marksHint: '○ без володіння · ● володіння · ◆ експертиза',
    emptyValue: 'порожньо', // screen reader only
    /** An empty block in «Гра» and in the read-only sheet (280). */
    emptyBlock: 'Порожньо',
    rowValueLabel: (name: string, value: string) => `${name}, число: ${value || 'порожньо'}. Змінити`, // screen reader only, not in spec
    resourceValue: (cur: number, max: number) => (max > 0 ? `${cur} з ${max}` : `${cur}`), // screen reader only, inside `rowValueLabel`
    rowValueField: (name: string) => `${name}, число`, // screen reader only, not in spec
    // «Збірка»: regular blocks, ⚙ and deletion (spec розд. 3, 18, схема 25; DESIGN_SYSTEM BuildBlock, BlockSettingsSheet, Toast).
    blockTypes: {
      number: 'число',
      resource: 'ресурс ±',
      slots: 'комірки',
      grid: 'сітка',
      text: 'текст',
      list: 'список',
      spells: 'закляття',
      weapons: 'зброя',
    },
    modeWords: { static: 'статичний', dynamic: 'динамічний' },
    settingsLabel: (title: string) => `Налаштування блока «${title}»`,
    deleteLabel: (title: string) => `Видалити блок «${title}»`,
    typeLine: (type: string) => `Тип: ${type}`,
    blockName: 'Назва',
    errBlockName: 'Введіть назву блока', // owner's decision 17.12.2026
    blockMode: 'Режим',
    modeStatic: 'Статичний',
    modeDynamic: 'Динамічний',
    modeHintDynamic: 'У грі значення змінюються',
    modeHintStatic: 'У грі лише показ',
    visibleToMaster: 'Видно майстру',
    yes: 'Так',
    no: 'Ні',
    hiddenHint: 'Майстер не бачить цей блок',
    privateInfo: 'Блок приватний: його немає на пристрої майстра. Вкладку, де всі блоки приватні, майстер не бачить.',
    deleteBlock: 'Видалити блок',
    locked: 'заблок.',
    always: 'завжди',
    systemInfo:
      'Системний блок (ХП, КЗ, пас. уваж., бонус ініціативи, стани): назву, режим і видимість змінити не можна, видалити теж. Майстер бачить його на дашборді.',
    deleted: (title: string) => `Блок «${title}» видалено`,
    added: (title: string) => `Блок «${title}» додано`, // decision 104
    done: 'Готово',
    undo: 'Повернути',
    // Grip ⠿ and its menu (plan 0.1, п. 3c; owner's decision 17.12.2026). Not on the canvas.
    moveLabel: (title: string) => `Перемістити блок «${title}»`,
    moveUp: 'Вище',
    moveDown: 'Нижче',
    /** Screen readers after «▲» / «▼» on a row (165); the card of a weapon (0.8). */
    rowPlace: (n: number, count: number) => `Місце ${n} з ${count}`,
    moveTop: 'На початок',
    moveBottom: 'В кінець',
    moveToTab: 'В іншу вкладку…',
    moveNoTabs: 'Інших вкладок немає',
    movePlace: (n: number, count: number, tab: string) => `Місце ${n} з ${count} у вкладці «${tab}»`,
    moveTabTitle: 'В іншу вкладку',
    moveTabHint: 'Блок стане в кінець вкладки',
    moveBack: 'Назад',
    moved: (title: string, tab: string) => `«${title}» перенесено у вкладку «${tab}»`,
    // 0.2.1 free layout (spec/sheet.md «Вільна розкладка», design/layout.md «Перетягування»); proposed in the PR.
    moveLeftColumn: 'У ліву колонку',
    moveRightColumn: 'У праву колонку',
    movePlaceColumn: (column: 1 | 2, n: number, count: number, tab: string) =>
      `${column === 1 ? 'Ліва' : 'Права'} колонка, місце ${n} з ${count} у вкладці «${tab}»`,
    dragLifted: (title: string) => `Піднято «${title}»`,
    dragPlaceColumn: (column: 1 | 2, n: number) => `${column === 1 ? 'Ліва' : 'Права'} колонка, місце ${n}`,
    dragPlaceTab: (tab: string, n: number) => `Вкладка «${tab}», місце ${n}`,
    dragDropped: 'Покладено',
    dragCancelled: 'Скасовано',
    dragInstructions: 'Пробіл — підняти блок, стрілки — вибрати місце, пробіл — покласти, Esc — скасувати. Торкання відкриває меню переміщення.',
    // Values in «Збірка» (not in spec: field names).
    numberValue: 'значення',
    // «Ресурс ±» in «Збірка» (225): column captions, field names for screen readers.
    resourceColumns: { name: 'Назва', current: 'Зараз', max: 'Макс.' },
    resourceCurrent: (name: string) => `${name}, зараз`,
    resourceMax: (name: string) => `${name}, максимум, порожнє — без межі`,
    noLimitHint: '∞ — без межі: максимум порожній',
    noSlots: 'Рівнів комірок ще немає', // not in spec
    gridName: (n: number) => `Клітинка ${n}, назва`, // screen reader only
    gridValue: (name: string) => `${name}, значення`, // screen reader only
    gridNote: (name: string) => `${name}, примітка`, // screen reader only
    // Rows of «Список» and «Ресурс ±» in «Збірка» and their menu ⋯ (225).
    rowLabel: (n: number) => `Рядок ${n}`,
    rowNoName: 'Без назви',
    newRow: 'Новий рядок',
    newHeader: 'Новий заголовок',
    rowNameField: 'Назва',
    markSwitch: 'Позначка володіння',
    addRowHere: '+ рядок у цю групу',
    lastRow: 'Останній рядок не видаляється',
    rowDeleted: (name: string) => `«${name}» видалено`,
    addRow: 'рядок',
    addHeader: 'заголовок',
    addRowLabel: 'Додати рядок', // screen reader only
    addHeaderLabel: 'Додати заголовок', // screen reader only
    listLimit: 'Не більше 50 рядків',
    resourceLimit: 'Не більше 20 рядків', // decision 116
    noLimit: '∞', // empty max of a «Ресурс ±» row (decisions 102, 225)
    // Palette «Додати блок» (spec розд. 3; owner's decision 17.12.2026: the title is the type name).
    addBlockTitle: 'Додати блок',
    addBlockTo: (tab: string) => `Додати блок у «${tab}»`, // tablet: two palettes at once
    combatColumn: (tab: string) => `Колонка «${tab}»`, // tablet: left column
    paletteChips: { number: 'Число', resource: 'Ресурс ±', slots: 'Комірки', grid: 'Сітка', text: 'Текст', list: 'Список', spells: 'Закляття', weapons: 'Зброя' },
    newBlockTitles: { number: 'Число', resource: 'Ресурс', slots: 'Комірки', grid: 'Сітка', text: 'Текст', list: 'Список', spells: 'Закляття', weapons: 'Зброя' },
    addBlockLabel: (type: string, tab?: string) => `Додати блок «${type}»${tab ? ` у «${tab}»` : ''}`, // screen reader only
    // Locks (spec розд. 3; DESIGN_SYSTEM BuildBlock: lock / lock-open).
    toPlay: 'Перейти до гри',
    // Grid cells and slot levels in «Збірка» (not in spec, proposed in the PR).
    newCell: (n: number) => `Клітинка ${n}`,
    addCell: 'клітинка',
    addCellLabel: 'Додати клітинку', // screen reader only
    deleteCell: (name: string) => `Видалити клітинку «${name}»`,
    gridLimit: 'Не більше 12 клітинок',
    addLevel: 'рівень',
    addLevelLabel: 'Додати рівень комірок', // screen reader only
    deleteLevel: (lvl: string) => `Видалити ${lvl} рівень комірок`,
    slotsLimit: 'Не більше 9 рівнів',
    // Sheet menu ≡ (схема 23, spec розд. 18; DESIGN_SYSTEM MenuSheet, CodeBox, ActionRow).
    menu: 'Меню листа',
    closeMenu: 'Закрити меню',
    codeLabel: 'Код персонажа',
    copy: 'Копіювати',
    copied: 'Скопійовано',
    copyFailed: 'Не вдалося скопіювати. Перепишіть код вручну', // not in spec
    codeHint: 'Скажіть код майстру, щоб він додав персонажа в кампанію',
    menuOffline: 'Немає мережі. Копію можна зберегти, зміни листа надішлються пізніше',
    saveCopy: 'Зберегти копію',
    saveCopySub: 'Файл .json на цей пристрій. Відновити: «Персонажі» → «Відновити з файлу»',
    saveCopyWait: 'Лист ще завантажується з пристрою', // not in spec
    copySaved: (file: string) => `Копію збережено: ${file}`,
    copyNotSaved: 'Не вдалося зберегти файл', // not in spec
    deleteCharacter: 'Видалити персонажа',
    deleteCharacterSub: 'Назавжди, з підтвердженням',
    deleteInCampaign: 'Персонаж у кампанії. Попросіть майстра прибрати вас',
    unavailable: 'недоступно', // screen reader only
    // Confirmation 28B. The canvas declines the name («Торвіна»); names are not declined in code.
    deleteTitle: (name: string) => `Видалити «${name}» назавжди?`,
    deletePoints: [
      'Лист, усі вкладки й значення зникнуть',
      'Код персонажа перестане працювати',
      'Повернути можна лише з копії файлом',
    ],
    saveFirst: 'Спершу зберегти копію',
    cancel: 'Скасувати',
    confirmDelete: 'Видалити',
  },
  // «Закляття» block (0.7; spec/spells.md, artboards `Spell*`).
  spells: {
    group: (level: number | null) => (level === null ? 'Рівень не вказано' : level === 0 ? 'Заговори' : `${level} рівень`),
    level: (level: number) => (level === 0 ? 'Заговір' : `${level} рівень`),
    levelNone: 'Рівень не вказано',
    schools: {
      transmutation: 'Видозміна',
      conjuration: 'Виклик',
      divination: 'Віщування',
      evocation: 'Втілення',
      illusion: 'Ілюзія',
      necromancy: 'Некромантія',
      abjuration: 'Огородження',
      enchantment: 'Причарування',
    },
    concentrationMark: 'К',
    ritualMark: 'Р',
    legend: 'К — концентрація · Р — ритуал',
    rowLabel: (name: string, marks: string[]) => [name, ...marks].join(', '), // screen reader
    concentrationWord: 'концентрація', // screen reader
    ritualWord: 'ритуал', // screen reader
    add: 'Додати закляття',
    addExamples: 'Додати приклади',
    examplesHint: "П'ять заклять з D&D 5e для знайомства",
    limit: 'Не більше 100 заклять',
    emptyBuild: 'Додайте закляття, які знає персонаж',
    emptyPlay: 'Заклять ще немає',
    // Card.
    castingTime: 'Час виконання',
    range: 'Дистанція',
    components: 'Компоненти',
    duration: 'Тривалість',
    componentLetters: { v: 'С', s: 'Т', m: 'М' },
    higherLevels: 'На вищих рівнях',
    bare: 'Заповнено лише назву.',
    remove: 'Видалити',
    edit: 'Змінити',
    // Form.
    newTitle: 'Нове закляття',
    editTitle: 'Змінити закляття',
    name: 'Назва',
    errName: 'Введіть назву закляття',
    levelField: 'Рівень',
    schoolField: 'Школа',
    castingTimePlaceholder: '1 вчинок',
    rangePlaceholder: '24 м',
    durationPlaceholder: 'Миттєва',
    componentNames: { v: 'С словесний', s: 'Т тілесний', m: 'М матеріальний' },
    material: 'Матеріал',
    features: 'Особливості',
    concentration: 'Концентрація',
    ritual: 'Ритуал',
    description: 'Опис',
    goneTitle: 'Цього закляття вже немає',
    goneText: 'Його видалено на іншому пристрої, тож зміни не збережено.',
    blockGoneText: 'Його видалено на іншому пристрої, тож закляття не збережено.', // not in spec
  },
  // The full-screen form of a spell or a weapon.
  recordForm: {
    close: 'Закрити',
    notSet: 'Не вказано',
    save: 'Зберегти',
    leaveTitle: 'Вийти без збереження?',
    leaveText: 'Введене зникне.',
    leaveStay: 'Лишитися',
    leaveGo: 'Вийти',
    blockGoneTitle: 'Цього блока вже немає',
    ok: 'Гаразд',
  },
  // «Зброя» block (0.8; spec/weapons.md, artboards `Weapon*`).
  weapons: {
    add: 'Додати зброю',
    limit: 'Не більше 30',
    emptyBuild: 'Додайте зброю, з якою ходить персонаж',
    emptyPlay: 'Зброї ще немає',
    // Screen reader: «Довгий меч, попадання +7, шкода 1к8+4».
    rowLabel: (name: string, attack: string, damage: string) =>
      `${name}, попадання ${attack || 'не вказано'}, шкода ${damage || 'не вказано'}`,
    attack: 'Попадання',
    damage: 'Шкода',
    damageType: 'Вид шкоди',
    damageTypes: {
      slashing: 'Рубана',
      piercing: 'Колота',
      bludgeoning: 'Дробильна',
      fire: 'Вогнем',
      cold: 'Холодом',
      lightning: 'Електрикою',
      thunder: 'Звуком',
      acid: 'Кислотою',
      poison: 'Отрутою',
      radiant: 'Випромінюванням',
      necrotic: 'Некротичною енергією',
      psychic: 'Психічною енергією',
      force: 'Силовим полем',
    },
    range: 'Дистанція',
    properties: 'Властивості',
    propertyNames: {
      ammunition: 'Боєприпас',
      heavy: 'Важка',
      twoHanded: 'Дворучна',
      reach: 'Далекосяжна',
      light: 'Легка',
      thrown: 'Метальна',
      special: 'Особлива',
      loading: 'Перезарядка',
      versatile: 'Універсальна',
      finesse: 'Фехтувальна',
    },
    // Card.
    twoHanded: 'Двома руками',
    bare: 'Заповнено лише назву.',
    remove: 'Видалити',
    edit: 'Змінити',
    // Form.
    newTitle: 'Нова зброя',
    editTitle: 'Змінити зброю',
    name: 'Назва',
    errName: 'Введіть назву зброї',
    twoHandedField: 'Шкода двома руками',
    attackPlaceholder: '+7',
    damagePlaceholder: '1к8+4',
    twoHandedPlaceholder: '1к10+4',
    rangePlaceholder: '30/120 м',
    description: 'Опис',
    goneTitle: 'Цієї зброї вже немає',
    goneText: 'Її видалено на іншому пристрої, тож зміни не збережено.',
    blockGoneText: 'Його видалено на іншому пристрої, тож зброю не збережено.',
  },
  session: {
    loading: 'Завантаження', // screen reader only, not in spec
    error: 'Не вдалося завантажити профіль', // not in spec
    retry: 'Ще раз',
  },
} as const;
