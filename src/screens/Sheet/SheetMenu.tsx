import { Check, Copy, Download, Skull, Trash2, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { formatCode } from '../../domain/code';
import { uk } from '../../strings/uk';
import styles from './SheetMenu.module.css';

const t = uk.sheet;

/** «Скопійовано» stays this long (spec розд. 18). */
export const COPIED_MS = 2000;

type MenuProps = {
  name: string;
  code: string;
  /** The character is in a campaign: deletion is grey (28A). */
  inCampaign: boolean;
  online: boolean;
  /** Both sheet parts are known on the device, so the copy is complete. */
  canSave: boolean;
  /** Own creatures are known (0.9): the copy has them all, the deletion leaves none. */
  creaturesKnown: boolean;
  /** A card the player has not seen (260). */
  newCard: boolean;
  onBestiary: () => void;
  onSave: () => void;
  onDelete: () => void;
  onClose: () => void;
};

/**
 * Sheet menu ≡ (схема 23; DESIGN_SYSTEM MenuSheet): character code with
 * «Копіювати», «Бестіарій» (0.9), «Зберегти копію», «Видалити персонажа». Works offline.
 */
export function SheetMenu({ name, code, inCampaign, online, canSave, creaturesKnown, newCard, onBestiary, onSave, onDelete, onClose }: MenuProps) {
  const b = uk.playerBestiary;
  return (
    <BottomSheet title={name} onClose={onClose} closeLabel={t.closeMenu}>
      <div className={styles.menu}>
        {!online && (
          <p className={styles.note}>
            <WifiOff aria-hidden="true" />
            {t.menuOffline}
          </p>
        )}
        <CodeBox code={code} />
        <p className={styles.hint}>{t.codeHint}</p>
        <div className={styles.rows}>
          <ActionRow
            icon={<Skull aria-hidden="true" />}
            title={b.title}
            sub={newCard ? b.menuNew : inCampaign ? b.menuCampaign : b.menuOwn}
            dot={newCard}
            onClick={onBestiary}
          />
          <ActionRow
            icon={<Download aria-hidden="true" />}
            title={t.saveCopy}
            sub={!canSave ? t.saveCopyWait : creaturesKnown ? t.saveCopySub : b.wait}
            disabled={!canSave || !creaturesKnown}
            onClick={onSave}
          />
          <ActionRow
            icon={<Trash2 aria-hidden="true" />}
            title={t.deleteCharacter}
            sub={inCampaign ? t.deleteInCampaign : creaturesKnown ? t.deleteCharacterSub : b.wait}
            danger
            disabled={inCampaign || !creaturesKnown}
            onClick={onDelete}
          />
        </div>
      </div>
    </BottomSheet>
  );
}

function CodeBox({ code }: { code: string }) {
  const shown = formatCode(code);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(shown);
      setState('copied');
      timer.current = setTimeout(() => setState('idle'), COPIED_MS);
    } catch {
      setState('failed');
    }
  };

  return (
    <>
      <div className={styles.codeBox}>
        <div className={styles.codeText}>
          <span className={styles.label}>{t.codeLabel}</span>
          <span className={styles.code}>{shown}</span>
        </div>
        <Button
          variant="secondary"
          className={state === 'copied' ? `${styles.copy} ${styles.copied}` : styles.copy}
          onClick={copy}
          aria-live="polite"
        >
          {state === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {state === 'copied' ? t.copied : t.copy}
        </Button>
      </div>
      {state === 'failed' && (
        <p className={styles.error} role="alert">
          {t.copyFailed}
        </p>
      )}
    </>
  );
}

type RowProps = {
  icon: React.ReactNode;
  title: string;
  sub: string;
  danger?: boolean;
  /** Grey, does nothing on tap; screen readers hear «недоступно» and why. */
  disabled?: boolean;
  /** Something new inside; the `sub` says it in words. */
  dot?: boolean;
  onClick: () => void;
};

/** ActionRow (DESIGN_SYSTEM розд. 6). */
function ActionRow({ icon, title, sub, danger, disabled, dot, onClick }: RowProps) {
  const cls = [styles.row, danger ? styles.danger : '', disabled ? styles.disabled : ''].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      className={cls}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
    >
      <span className={styles.rowIcon}>{icon}</span>
      <span className={styles.rowText}>
        <span>
          {title}
          {disabled && <span className="visually-hidden">, {t.unavailable}</span>}
        </span>
        <span className={styles.rowSub}>{sub}</span>
      </span>
      {dot && <span className={styles.dot} aria-hidden="true" />}
    </button>
  );
}

type DeleteProps = {
  name: string;
  busy: boolean;
  onSaveFirst: () => void;
  onConfirm: () => void;
  onClose: () => void;
};

/** Confirmation 28B: delete a character without a campaign. */
export function DeleteCharacterSheet({ name, busy, onSaveFirst, onConfirm, onClose }: DeleteProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <BottomSheet title={t.deleteTitle(name)} onClose={onClose} closeButton={false} initialFocus={cancel}>
      <div className={styles.menu}>
        <ul className={styles.points}>
          {t.deletePoints.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <Button variant="secondary" block onClick={onSaveFirst}>
          <Download aria-hidden="true" />
          {t.saveFirst}
        </Button>
        <div className={styles.buttons}>
          <Button ref={cancel} variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button variant="dangerSolid" onClick={onConfirm} disabled={busy}>
            {t.confirmDelete}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
