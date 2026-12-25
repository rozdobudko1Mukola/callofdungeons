import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { challenges, findCreatures, kinds, liveFilter, type Creature, type CreatureFilter } from '../../domain/bestiary';
import { uk } from '../../strings/uk';
import styles from './Bestiary.module.css';

const t = uk.bestiary;

type Props = { list: Creature[]; filter: CreatureFilter; onChange: (f: CreatureFilter) => void };

/**
 * Search by name and the filters «Небезпечність» and «Вид», several values in
 * each. The screen and «З бестіарію» in combat hold separate filters.
 */
export function CreatureSearch({ list, filter, onChange }: Props) {
  const [sheet, setSheet] = useState<'challenges' | 'kinds' | null>(null);
  const live = liveFilter(list, filter);
  return (
    <div className={styles.search}>
      <SearchField query={filter.query} onChange={(query) => onChange({ ...filter, query })} />
      <div className={styles.chips}>
        <FilterChip
          text={live.challenges.length > 0 ? t.challengeChip(live.challenges.join(', ')) : t.challenge}
          on={live.challenges.length > 0}
          onClick={() => setSheet('challenges')}
        />
        <FilterChip
          text={live.kinds.length > 0 ? t.kindChip(live.kinds.join(', ')) : t.kind}
          on={live.kinds.length > 0}
          onClick={() => setSheet('kinds')}
        />
      </div>
      {sheet && (
        <FilterSheet
          title={sheet === 'challenges' ? t.challenge : t.kind}
          values={sheet === 'challenges' ? challenges(list) : kinds(list)}
          chosen={live[sheet]}
          found={findCreatures(list, filter).length}
          onChange={(values) => onChange({ ...live, [sheet]: values })}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

/** Search by name. */
export function SearchField({ query, onChange }: { query: string; onChange: (query: string) => void }) {
  return (
    <div className={styles.searchField}>
      <Search className={styles.searchIcon} aria-hidden="true" />
      <input
        type="text"
        className={styles.searchInput}
        aria-label={t.search}
        placeholder={t.search}
        autoComplete="off"
        enterKeyHint="search"
        value={query}
        onChange={(e) => onChange(e.target.value)}
      />
      {query !== '' && (
        <button type="button" className={styles.searchClear} aria-label={t.clearSearch} onClick={() => onChange('')} data-icon>
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function FilterChip({ text, on, onClick }: { text: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`${styles.chip} ${on ? styles.chipOn : ''}`} aria-haspopup="dialog" onClick={onClick}>
      <span className={styles.chipText}>{text}</span>
      <ChevronDown aria-hidden="true" />
    </button>
  );
}

function FilterSheet({
  title,
  values,
  chosen,
  found,
  onChange,
  onClose,
}: {
  title: string;
  values: string[];
  chosen: string[];
  found: number;
  onChange: (values: string[]) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet title={title} onClose={onClose}>
      {values.length === 0 && <p className={styles.sheetText}>{t.filterEmpty}</p>}
      {values.map((v) => {
        const on = chosen.includes(v);
        return (
          <button
            key={v}
            type="button"
            className={`${styles.option} ${on ? styles.optionOn : ''}`}
            aria-pressed={on}
            onClick={() => onChange(on ? chosen.filter((x) => x !== v) : [...chosen, v])}
          >
            <span className={styles.optionText}>{v}</span>
            {on && <Check aria-hidden="true" />}
          </button>
        );
      })}
      <div className={styles.sheetButtons}>
        <Button variant="secondary" block onClick={() => onChange([])}>
          {t.filterReset}
        </Button>
        <Button block onClick={onClose}>
          {t.filterShow(found)}
        </Button>
      </div>
    </BottomSheet>
  );
}

/** «гуманоїд · небезп. 1/4» or «без опису». */
export function creatureSub(c: Creature, challenge: string): string {
  return [c.type, challenge && t.rowChallenge(challenge)].filter(Boolean).join(' · ') || t.noDescription;
}

/** «Нічого не знайдено». */
export function NothingFound({
  onReset,
  text = t.noneText,
  reset = t.noneReset,
}: {
  onReset: () => void;
  text?: string;
  reset?: string;
}) {
  return (
    <div className={styles.message}>
      <h2 className={styles.messageTitle}>{t.noneTitle}</h2>
      <p className={styles.messageText}>{text}</p>
      <Button variant="secondary" block onClick={onReset}>
        {reset}
      </Button>
    </div>
  );
}
