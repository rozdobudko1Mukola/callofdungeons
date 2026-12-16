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
} as const;
