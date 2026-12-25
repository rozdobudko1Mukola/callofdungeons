// Document shapes of 0.1 (DATA_MODEL_v8 розд. 3). Pure types, no Firebase.

export type DistanceUnit = 'm' | 'ft';
export type WeightUnit = 'kg' | 'lb';
export type UnlinkReason = 'removed' | 'campaignDeleted' | 'replaced';
export type Role = 'master' | 'player';

/** Server timestamps become `Date` when read; null while a write is pending. */
export type Time = Date | null;

export type CampaignSettings = {
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  abilityNames: string[];
  conditions: string[];
  /** 0.3: name → description (≤ 500); absent in campaigns before 0.3. */
  conditionDescriptions?: Record<string, string>;
  /** 0.3: dashboard card order, player uids (decisions 21, 129). */
  cardOrder?: string[];
};

export type Campaign = {
  id: string;
  name: string;
  masterUid: string;
  settings: CampaignSettings;
  createdAt: Time;
};

export type Membership = {
  id: string;
  campaignId: string;
  uid: string;
  role: Role;
  displayName: string;
  characterId: string | null;
  joinedAt: Time;
  lastSeenAt: Time;
};

export type CharacterSummary = {
  hp: number;
  hpMax: number;
  ac: number;
  passivePerception: number;
  initiativeBonus: number;
  /** 0.5, optional: null or absent = not filled in (decision 210). */
  speed?: number | null;
};

export type Character = {
  id: string;
  ownerUid: string;
  characterCode: string;
  campaignId: string | null;
  unlinkReason: UnlinkReason | null;
  name: string;
  className: string;
  level: number;
  race: string;
  summary: CharacterSummary;
  lastChangedAt: Time;
  createdAt: Time;
};

export type CharacterCodeDoc = {
  code: string;
  characterId: string;
  ownerUid: string;
  ownerDisplayName: string;
  preview: { name: string; className: string; level: number };
  campaignId: string | null;
};

// ---------- sheet ----------

export type BlockType = 'number' | 'resource' | 'slots' | 'grid' | 'text' | 'list' | 'spells' | 'weapons';
export type BlockMode = 'static' | 'dynamic';
export type SystemRole = 'hp' | 'ac' | 'passivePerception' | 'initiativeBonus' | 'conditions' | 'speed' | 'proficiencyBonus';

/** Column of a block in the right part on a landscape tablet and desktop (0.2.1): 1 left, 2 right. */
export type Column = 1 | 2;

export type Block = {
  type: BlockType;
  title: string;
  order: number;
  mode: BlockMode;
  locked: boolean;
  /** Absent: the column follows the place by `order` (odd left, even right). */
  column?: Column;
  data: Record<string, unknown>;
};

export type HpData = {
  current: number;
  max: number;
  temp: number;
  deathSaves: { successes: number; failures: number };
};

/** Own conditions (spec розд. 3 «Блок «Стани»», DATA_MODEL_v9): names, exhaustion 0–6. */
export type ConditionsData = { items: string[]; exhaustion: number };

export type SystemBlock<D> = {
  type: BlockType;
  title: string;
  mode: BlockMode;
  locked: boolean;
  systemRole: SystemRole;
  tabId: string;
  order: number;
  column?: Column;
  data: D;
};

export type SystemBlocks = {
  hp: SystemBlock<HpData>;
  ac: SystemBlock<{ value: number }>;
  passivePerception: SystemBlock<{ value: number }>;
  initiativeBonus: SystemBlock<{ value: number }>;
  conditions: SystemBlock<ConditionsData>;
  /** 0.5: absent in sheets made before it, until the first value or move. */
  speed?: SystemBlock<{ value: number | null }>;
  /** 0.10.4, the same way; not in the character's summary (decision 293). */
  proficiencyBonus?: SystemBlock<{ value: number | null }>;
};

export type Tab = {
  title: string;
  order: number;
  blocks: Record<string, Block>;
};

export type PublicSheet = {
  schemaVersion: number;
  system: SystemBlocks;
  tabs: Record<string, Tab>;
};

export type PrivateSheet = {
  schemaVersion: number;
  tabs: Record<string, Tab>;
};

// ---------- 0.2: applied states ----------

/** `campaigns/{id}/appliedStates/{stateId}`: a state the master applied (⚑). */
export type AppliedState = {
  id: string;
  characterId: string;
  ownerUid: string;
  state: string;
  appliedAt: Time;
};
