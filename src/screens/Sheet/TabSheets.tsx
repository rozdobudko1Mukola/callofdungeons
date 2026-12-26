import { ArrowLeft, ArrowRight, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { RowMenu, RowMenuAction } from '../../components/RowMenu/RowMenu';
import { track } from '../../data/analytics';
import { normalizeTabTitle, TAB_LIMITS, type TabRemoval } from '../../domain/tabs';
import { uk } from '../../strings/uk';
import styles from './TabSheets.module.css';

// Own tabs of the sheet in «Збірка» (0.7, spec/tabs.md, design/screens-0.7 `Tab*`).

const t = uk.sheet;

type MenuProps = {
  title: string;
  /** The hidden part of the sheet is not on the device yet: nothing can be renamed, moved or deleted safely. */
  wait: boolean;
  /** 0-based place among the tabs without «Основна», and their count. */
  index: number;
  count: number;
  onMove: (dir: -1 | 1) => void;
  onRename: () => void;
  onDelete: () => void;
  onClose: () => void;
};

/** Menu ⋯ of the open tab: a sheet on the phone, next to the button on the tablet and desktop. */
export function TabMenu({ title, wait, index, count, onMove, onRename, onDelete, onClose }: MenuProps) {
  const left = useRef<HTMLButtonElement>(null);
  const right = useRef<HTMLButtonElement>(null);
  const pressed = useRef<-1 | 1 | null>(null);
  const first = index === 0;
  const last = index === count - 1;
  // The pressed button is off at the edge: the focus goes to the other one.
  useEffect(() => {
    if (pressed.current === -1 && first && !last) right.current?.focus();
    if (pressed.current === 1 && last && !first) left.current?.focus();
  }, [first, last]);
  const move = (dir: -1 | 1) => {
    pressed.current = dir;
    onMove(dir);
  };
  return (
    <RowMenu title={title} anchor={() => document.querySelector('[data-tab-menu] button')} onClose={onClose} below plain follow={index}>
      <RowMenuAction icon={<Pencil aria-hidden="true" />} disabled={wait} onClick={onRename}>
        {t.tabRename}
      </RowMenuAction>
      <RowMenuAction ref={left} icon={<ArrowLeft aria-hidden="true" />} disabled={wait || first} onClick={() => move(-1)}>
        {t.tabLeft}
      </RowMenuAction>
      <RowMenuAction ref={right} icon={<ArrowRight aria-hidden="true" />} disabled={wait || last} onClick={() => move(1)}>
        {t.tabRight}
      </RowMenuAction>
      <p className={styles.place} aria-live="polite">
        <span aria-hidden="true">{t.rowPlace(index + 1, count)}</span>
        <span className="visually-hidden">{t.tabPlace(title, index + 1, count)}</span>
      </p>
      <RowMenuAction icon={<Trash2 aria-hidden="true" />} danger disabled={wait} onClick={onDelete}>
        {t.tabDelete}
      </RowMenuAction>
      {wait && <p className={styles.wait}>{t.saveCopyWait}</p>}
    </RowMenu>
  );
}

/** «Нова вкладка» and «Перейменувати вкладку»: one field; without a name nothing is written. */
export function TabForm({ title: old, onSave, onClose }: { title?: string; onSave: (title: string) => void; onClose: () => void }) {
  const [name, setName] = useState(old ?? '');
  const [error, setError] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const saved = useRef(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = normalizeTabTitle(name);
    if (title === null) {
      setError(true);
      track('Помилка у формі', { форма: 'Вкладка', поле: 'Назва' });
      field.current?.focus();
      return;
    }
    // A double tap adds one tab.
    if (saved.current) return;
    saved.current = true;
    onSave(title);
  };
  return (
    <BottomSheet title={old === undefined ? t.newTab : t.renameTab} onClose={onClose}>
      <form className={styles.form} noValidate onSubmit={submit}>
        <Field
          ref={field}
          label={t.tabName}
          required
          value={name}
          maxChars={TAB_LIMITS.title}
          counterFrom={24}
          error={error ? t.errTabName : null}
          autoComplete="off"
          onValueChange={(v) => {
            setName(v);
            setError(false);
          }}
        />
        <Button type="submit" block>
          {old === undefined ? t.tabAdd : t.tabSave}
        </Button>
      </form>
    </BottomSheet>
  );
}

/** The warning before a tab with blocks is deleted; an empty tab goes without it. */
export function DeleteTabSheet({
  title,
  removal,
  onConfirm,
  onClose,
}: {
  title: string;
  removal: TabRemoval;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <BottomSheet title={t.deleteTabTitle(title)} onClose={onClose} closeButton={false} initialFocus={cancel}>
      <div className={styles.confirm}>
        {removal.blocks > 0 && <p>{t.deleteTabBlocks(removal.blocks)}</p>}
        {removal.system.length > 0 && <p>{t.deleteTabSystem}</p>}
        <div className={styles.buttons}>
          <Button ref={cancel} variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button variant="dangerSolid" onClick={onConfirm}>
            {t.confirmDelete}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
