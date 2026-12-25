import { ArrowRightLeft, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { FormScreen } from '../../components/FormScreen/FormScreen';
import { actions } from '../../data/actions';
import { track, type CodeError } from '../../data/analytics';
import type { CodeLookup } from '../../data/batches/players';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { CODE_LENGTH, codeFieldValue, normalizeCodeInput } from '../../domain/code';
import { uk } from '../../strings/uk';
import styles from './AddCharacterScreen.module.css';

const t = uk.addCharacter;

/** Where the screen was opened from: the add button there passes it. */
export type AddCharacterState = { from?: 'dashboard' | 'players' };

type Free = Extract<CodeLookup, { status: 'free' }>;
type Search =
  | { status: 'idle' }
  | { status: 'searching'; code: string }
  | { status: 'found'; code: string; lookup: Free }
  | { status: 'error'; code: string; error: string };

const lookupError: Record<Exclude<CodeLookup['status'], 'free'>, string> = {
  notFound: t.errNotFound,
  taken: t.errTaken,
  own: t.errOwn,
  alreadyHere: t.errAlreadyHere,
};

const codeError: Record<Exclude<CodeLookup['status'], 'free'>, CodeError> = {
  notFound: 'не знайдено',
  taken: 'вже в іншій кампанії',
  own: 'свій персонаж',
  alreadyHere: 'вже в цій кампанії',
};

/**
 * 30 «Додати персонажа» (spec розд. 16): the code is looked up by itself
 * after the 8th character; a short card to check with the player; «Додати в
 * кампанію» adds (3) or, if the player already has a character here, asks to
 * replace it (3a). Needs the network: it reads other people's data.
 */
export default function AddCharacterScreen() {
  const { campaignId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const session = useSession();
  const online = useOnline();
  const masterUid = session.status === 'signedIn' ? session.user.uid : '';
  const from = (location.state as AddCharacterState | null)?.from;
  const backTo = (from === 'dashboard' ? paths.dashboard : paths.players).replace(':campaignId', campaignId);

  const [value, setValue] = useState('');
  const [search, setSearch] = useState<Search>({ status: 'idle' });
  const [inputError, setInputError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [replace, setReplace] = useState<Free | null>(null);
  const adding = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const code = normalizeCodeInput(value);

  // The lookup starts by itself once the code is complete; a newer code wins.
  useEffect(() => {
    if (code.length !== CODE_LENGTH || !online || !masterUid) {
      setSearch({ status: 'idle' });
      return;
    }
    let current = true;
    setSearch({ status: 'searching', code });
    actions.lookupCode({ campaignId, masterUid, code }).then(
      (lookup) => {
        if (!current) return;
        if (lookup.status !== 'free') track('Код не підійшов', { помилка: codeError[lookup.status] });
        setSearch(
          lookup.status === 'free'
            ? { status: 'found', code, lookup }
            : { status: 'error', code, error: lookupError[lookup.status] },
        );
      },
      () => {
        if (!current) return;
        track('Код не підійшов', { помилка: 'не вдалося перевірити' });
        setSearch({ status: 'error', code, error: t.errLookup });
      },
    );
    return () => {
      current = false;
    };
  }, [code, online, campaignId, masterUid]);

  // The network dropped while adding: the button comes back with the network.
  useEffect(() => {
    if (!online && busy) {
      adding.current = false;
      setBusy(false);
    }
  }, [online, busy]);

  const add = (found: Free) => {
    if (adding.current) return;
    adding.current = true;
    setReplace(null);
    setBusy(true);
    setInputError(null);
    const replacing = found.replacing ? { characterId: found.replacing.characterId, characterCode: found.replacing.characterCode } : undefined;
    actions.addCharacter({ campaignId, code: found.code, replacing }).then(
      () => {
        track('Персонажа додано');
        navigate(backTo, { replace: true });
      },
      () => {
        adding.current = false;
        setBusy(false);
        track('Код не підійшов', { помилка: 'не вдалося додати' });
        setInputError(t.errAdd);
      },
    );
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    const fail = (message: string) => {
      track('Помилка у формі', { форма: 'Додати персонажа', поле: 'Код' });
      setInputError(message);
      inputRef.current?.focus();
    };
    if (code.length === 0) return fail(t.errEmpty);
    if (code.length < CODE_LENGTH) return fail(t.errShort);
    setInputError(null);
    if (search.status !== 'found') {
      if (search.status === 'error') inputRef.current?.focus();
      return;
    }
    if (search.lookup.replacing) setReplace(search.lookup);
    else add(search.lookup);
  }

  const error = inputError ?? (search.status === 'error' ? search.error : null);
  const found = search.status === 'found' ? search.lookup : null;

  return (
    <FormScreen
      title={t.title}
      closeTo={backTo}
      onSubmit={onSubmit}
      banner={
        !online && (
          <Banner kind="offline">
            <b>{t.offlineLead}</b> {t.offlineText}
          </Banner>
        )
      }
      footer={
        <>
          <Button type="submit" block disabled={busy || !online} aria-busy={busy || undefined}>
            {busy ? t.adding : t.submit}
          </Button>
          {!online && (
            <p className={styles.note}>
              <WifiOff aria-hidden="true" />
              {t.needsNetwork}
            </p>
          )}
        </>
      }
    >
      <Field
        ref={inputRef}
        label={t.code}
        required
        value={value}
        onValueChange={(v) => {
          setValue(codeFieldValue(v));
          setInputError(null);
        }}
        placeholder="XXXX-XXXX"
        hint={t.hint}
        error={error}
        inputClassName={styles.code}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={busy}
      />
      {search.status === 'searching' && (
        <div className={styles.found} role="status" aria-busy="true" aria-label={t.searching}>
          <span className={`${styles.skl} ${styles.sklName}`} />
          <span className={`${styles.skl} ${styles.sklLine}`} />
        </div>
      )}
      {found && <FoundCard lookup={found} />}
      {found && <p className={styles.hint}>{t.check}</p>}
      {replace && (
        <ReplaceSheet lookup={replace} onConfirm={() => add(replace)} onClose={() => setReplace(null)} online={online} />
      )}
    </FormScreen>
  );
}

function FoundCard({ lookup: { code } }: { lookup: Free }) {
  const classLine = uk.home.classLevel(code.preview.className, code.preview.level);
  return (
    <div className={styles.found} role="group" aria-label={t.foundLabel(code.preview.name, classLine, code.ownerDisplayName)}>
      <span className={styles.top} aria-hidden="true">
        <span className={styles.name}>{code.preview.name}</span>
        <span className={styles.tag}>{t.noCampaign}</span>
      </span>
      {classLine && (
        <span className={styles.meta} aria-hidden="true">
          {classLine}
        </span>
      )}
      <span className={styles.meta} aria-hidden="true">
        {t.player}
        <b className={styles.player}>{code.ownerDisplayName}</b>
      </span>
    </div>
  );
}

/** 3a: the player already has a character in this campaign. */
function ReplaceSheet({
  lookup,
  online,
  onConfirm,
  onClose,
}: {
  lookup: Free;
  online: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const player = lookup.code.ownerDisplayName;
  const old = lookup.replacing!.name;
  const next = lookup.code.preview.name;
  return (
    <BottomSheet title={t.replaceTitle(player)} onClose={onClose} closeButton={false} initialFocus={cancel}>
      <div className={styles.sheet}>
        <p className={styles.lead}>
          {t.replaceLeadBefore}
          <b className={styles.player}>{old}</b>
          {t.replaceLeadAfter}
        </p>
        <ul className={styles.points}>
          <li>
            <b className={styles.player}>{old}</b>
            {t.replaceStays(player)}
          </li>
          <li>{t.replaceStates(old)}</li>
          <li>
            <b className={styles.player}>{next}</b>
            {t.replacePlace(old)}
          </li>
        </ul>
        <div className={styles.buttons}>
          <Button ref={cancel} variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button onClick={onConfirm} disabled={!online}>
            <ArrowRightLeft aria-hidden="true" />
            {t.replace}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
