import { EyeOff, Lock, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { Segmented } from '../../components/Segmented/Segmented';
import { BLOCK_TITLE_MAX, normalizeBlockTitle } from '../../domain/fields';
import type { BlockMode } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './BlockSettings.module.css';

const t = uk.sheet;

type RegularProps = {
  title: string;
  typeName: string;
  /** Absent: the type has one mode only («Закляття», «Зброя»), so there is no «Режим». */
  mode?: BlockMode;
  visible: boolean;
  onRename: (title: string) => void;
  onMode: (mode: BlockMode) => void;
  onVisible: (visible: boolean) => void;
  onDelete: () => void;
  /** Gets the title the block has now (a typed one included). */
  onClose: (title: string) => void;
};

/**
 * ⚙ of a regular block (схема 25, DESIGN_SYSTEM BlockSettingsSheet): title,
 * mode and visibility act at once, «Видалити блок» without confirmation. No
 * lock (decision 101). No ✕: «Готово» at the bottom closes it, for every
 * block (decision 170); the scrim, the gesture down and Esc close it too.
 * Changes act at once, so there is no «Скасувати» (104). Works offline.
 */
export function BlockSettingsSheet({ title, typeName, mode, visible, onRename, onMode, onVisible, onDelete, onClose }: RegularProps) {
  const [name, setName] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const editing = useRef(false);
  // The last title written: Enter and the blur after it write once.
  const saved = useRef(title);

  // A rename from another device shows unless the field is being edited.
  useEffect(() => {
    saved.current = title;
    if (!editing.current) setName(title);
  }, [title]);

  /** Saves a valid title; an empty one keeps the old title and shows the error. */
  const commit = (): boolean => {
    const next = normalizeBlockTitle(name);
    if (next === null) {
      setError(t.errBlockName);
      return false;
    }
    setError(null);
    setName(next);
    if (next !== saved.current) {
      saved.current = next;
      onRename(next);
    }
    return true;
  };

  // Esc closes without a blur: a valid typed title is still saved.
  const close = () => {
    const next = normalizeBlockTitle(name);
    if (editing.current && next !== null && next !== saved.current) {
      saved.current = next;
      onRename(next);
    }
    onClose(saved.current);
  };

  return (
    <BottomSheet title={title} onClose={close} closeButton={false}>
      <p className={styles.type}>{t.typeLine(typeName)}</p>
      <div className={styles.group}>
        <div className={styles.nameRow}>
          <Field
            ref={input}
            label={t.blockName.toUpperCase()}
            aria-label={t.blockName}
            value={name}
            maxChars={BLOCK_TITLE_MAX}
            error={error}
            autoComplete="off"
            enterKeyHint="done"
            onValueChange={(v) => {
              setName(v);
              if (error) setError(null);
            }}
            onFocus={() => (editing.current = true)}
            onBlur={() => {
              editing.current = false;
              commit();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && commit()) e.currentTarget.blur();
            }}
          />
        </div>
        {mode && (
          <div className={styles.row}>
            <div className={styles.rowText}>
              <span className={styles.rowLabel}>{t.blockMode}</span>
              <span className={styles.rowHint}>{mode === 'dynamic' ? t.modeHintDynamic : t.modeHintStatic}</span>
            </div>
            <Segmented
              label={t.blockMode}
              value={mode}
              onChange={onMode}
              options={[
                { value: 'static', label: t.modeStatic },
                { value: 'dynamic', label: t.modeDynamic },
              ]}
            />
          </div>
        )}
        <div className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowLabel}>{t.visibleToMaster}</span>
            {!visible && <span className={styles.rowHint}>{t.hiddenHint}</span>}
          </div>
          <Segmented
            label={t.visibleToMaster}
            value={visible ? 'yes' : 'no'}
            onChange={(v) => onVisible(v === 'yes')}
            options={[
              { value: 'yes', label: t.yes },
              { value: 'no', label: t.no },
            ]}
          />
        </div>
      </div>
      {!visible && (
        <p className={styles.info}>
          <EyeOff aria-hidden="true" />
          <span>{t.privateInfo}</span>
        </p>
      )}
      <Button variant="danger" block onClick={onDelete}>
        <Trash2 aria-hidden="true" />
        {t.deleteBlock}
      </Button>
      <Button block className={styles.done} onClick={close}>
        {t.done}
      </Button>
    </BottomSheet>
  );
}

type SystemProps = {
  title: string;
  typeName: string;
  mode: BlockMode;
  onClose: () => void;
};

/** ⚙ of a system block: title, mode and visibility shown as locked, no delete; «Готово» closes (170). */
export function SystemSettingsSheet({ title, typeName, mode, onClose }: SystemProps) {
  const rows: [string, string][] = [
    [t.blockName, title],
    [t.blockMode, t.modeWords[mode]],
    [t.visibleToMaster, t.always],
  ];
  return (
    <BottomSheet title={title} onClose={onClose} closeButton={false}>
      <p className={styles.type}>{t.typeLine(typeName)}</p>
      <dl className={styles.group}>
        {rows.map(([label, value]) => (
          <div key={label} className={styles.row}>
            <dt className={styles.rowLabel}>{label}</dt>
            <dd className={styles.lockedValue}>
              <span className={styles.value}>{value}</span>
              <span className={styles.lockedTag}>
                <Lock aria-hidden="true" />
                {t.locked}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className={styles.info}>
        <Lock aria-hidden="true" />
        <span>{t.systemInfo}</span>
      </p>
      <Button block className={styles.done} onClick={onClose}>
        {t.done}
      </Button>
    </BottomSheet>
  );
}
