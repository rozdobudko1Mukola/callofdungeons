import { Check, ChevronDown, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { uk } from '../../strings/uk';
import styles from './Spells.module.css';

const t = uk.recordForm;

/** What «Зберегти» met: written, the item or its block is deleted elsewhere, the limit is reached already. */
export type RecordSaved = 'saved' | 'gone' | 'blockGone' | 'full';

/**
 * The full screen over the sheet with the fields of a spell (0.7) or a weapon
 * (0.8), a 560 px column. ✕ and «Назад» ask when something is changed.
 */
export function RecordForm({
  title,
  dirty,
  onSubmit,
  onClose,
  onBack,
  texts,
  children,
}: {
  title: string;
  dirty: boolean;
  /** `null`: a field is not right, the form stays and shows it. */
  onSubmit: () => RecordSaved | null;
  onClose: () => void;
  /** «Назад» of the phone: while the form is open the sheet calls this instead of leaving. */
  onBack: RefObject<(() => void) | null>;
  texts: { limit: string; goneTitle: string; goneText: string; blockGoneText: string };
  children: ReactNode;
}) {
  const [ask, setAsk] = useState<'leave' | 'gone' | 'blockGone' | null>(null);
  const [full, setFull] = useState(false);
  const saved = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // The screen itself gets the focus, not a field (240).
  useEffect(() => heading.current?.focus(), []);

  const close = () => (dirty ? setAsk('leave') : onClose());
  useLayoutEffect(() => {
    onBack.current = close;
    return () => {
      onBack.current = null;
    };
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saved.current || ask) return; // a double tap saves once
    const result = onSubmit();
    if (result === 'gone' || result === 'blockGone') setAsk(result);
    else if (result === 'full') setFull(true);
    else if (result === 'saved') {
      saved.current = true;
      onClose();
    }
  };

  return (
    <>
      <form className={styles.screen} noValidate onSubmit={submit} aria-label={title}>
        <header className={styles.header}>
          <button type="button" className={styles.close} aria-label={t.close} onClick={close} data-icon>
            <X aria-hidden="true" />
          </button>
          <h1 ref={heading} tabIndex={-1} className={styles.title}>
            {title}
          </h1>
        </header>
        <div className={styles.scroll}>
          <div className={styles.fields}>
            {children}
          </div>
        </div>
        <div className={styles.footer}>
          {full && (
            <p className={styles.full} role="alert">
              {texts.limit}
            </p>
          )}
          <Button type="submit" block>
            {t.save}
          </Button>
        </div>
      </form>
      {ask === 'leave' && (
        <BottomSheet title={t.leaveTitle} onClose={() => setAsk(null)} closeButton={false}>
          <p className={styles.askText}>{t.leaveText}</p>
          <div className={styles.buttons}>
            <Button variant="secondary" block onClick={() => setAsk(null)}>
              {t.leaveStay}
            </Button>
            <Button block onClick={onClose}>
              {t.leaveGo}
            </Button>
          </div>
        </BottomSheet>
      )}
      {(ask === 'gone' || ask === 'blockGone') && (
        <BottomSheet title={ask === 'gone' ? texts.goneTitle : t.blockGoneTitle} onClose={onClose} modal>
          <p className={styles.askText}>{ask === 'gone' ? texts.goneText : texts.blockGoneText}</p>
          <Button block onClick={onClose}>
            {t.ok}
          </Button>
        </BottomSheet>
      )}
    </>
  );
}

/** A native list of choices; the first one is «Не вказано». */
export function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className={styles.selectField}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      <span className={styles.selectBox}>
        <select id={id} className={styles.select} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.notSet}</option>
          {children}
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
    </div>
  );
}

export function Toggles({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={styles.toggles}>
      <span id={id} className={styles.fieldLabel}>
        {label}
      </span>
      <div className={styles.toggleRow}>{children}</div>
    </div>
  );
}

/** On: accent border and ground, and a tick (not only the color). */
export function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" className={styles.toggle} aria-pressed={on} onClick={() => onChange(!on)}>
      {on && <Check aria-hidden="true" />}
      {children}
    </button>
  );
}
