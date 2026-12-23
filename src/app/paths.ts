// Route paths of the 0.1 screens. Scheme numbers: wireframes / «Екрани 0.1».
export const paths = {
  home: '/',
  login: '/login', // 14, also «Створити акаунт» and «Забули пароль?»
  campaigns: '/campaigns', // 16
  characters: '/characters', // 17
  newCampaign: '/campaigns/new', // 20
  newCharacter: '/characters/new', // 21
  restore: '/characters/restore', // 24
  restoreCampaign: '/campaigns/restore', // 0.3, decision 131
  // 1, 2. Modes «Гра» / «Збірка» are screen state, not routes (owner's decision).
  readyCharacters: '/characters/ready', // 0.10, «Готові персонажі», ?hero= marks one
  sheet: '/characters/:characterId',
  // 0.9 the player's bestiary («Екрани 0.9», Player): shown cards and own creatures.
  playerBestiary: '/characters/:characterId/bestiary',
  newOwnCreature: '/characters/:characterId/bestiary/new',
  ownCreature: '/characters/:characterId/bestiary/:creatureId',
  editOwnCreature: '/characters/:characterId/bestiary/:creatureId/edit',
  dashboard: '/campaigns/:campaignId', // 3, 20B
  readSheet: '/campaigns/:campaignId/characters/:characterId', // 26
  campaignSettings: '/campaigns/:campaignId/settings', // 4
  players: '/campaigns/:campaignId/players', // 10
  campaignConditions: '/campaigns/:campaignId/settings/conditions', // 0.3, pattern 29
  addCharacter: '/campaigns/:campaignId/players/add', // 30
  profile: '/profile', // 22
  howTo: '/profile/how-to', // 0.10, «Як користуватися»
  // 0.2 combat manager («Екрани 0.2»): the queue and, on a phone, the NPC screen.
  combat: '/campaigns/:campaignId/combat',
  combatNpc: '/campaigns/:campaignId/combat/npc/:npcId',
  // 0.6 session notes («Екрани 0.6», Notes*): the list and the open note.
  notes: '/campaigns/:campaignId/notes',
  note: '/campaigns/:campaignId/notes/:noteId',
  // 0.5 bestiary («Екрани 0.5»): one per account, opened from any campaign.
  bestiary: '/campaigns/:campaignId/bestiary',
  newCreature: '/campaigns/:campaignId/bestiary/new',
  creature: '/campaigns/:campaignId/bestiary/:creatureId',
  editCreature: '/campaigns/:campaignId/bestiary/:creatureId/edit',
} as const;
