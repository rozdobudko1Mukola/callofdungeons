import { Check, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { saveTextFile } from '../../app/saveFile';
import { Button } from '../../components/Button/Button';
import { Toast } from '../../components/Toast/Toast';
import { useCampaignAppliedStates, useCombat } from '../../data/hooks';
import { useRoster } from '../../data/useRoster';
import { campaignBackupFileName, makeCampaignBackup } from '../../domain/campaignBackup';
import type { ConditionList } from '../../domain/campaignConditions';
import type { DistanceUnit, WeightUnit } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './CampaignSettingsScreen.module.css';

const t = uk.campaignBackup;
/** A toast without an action stays this long (DESIGN_SYSTEM Toast). */
const TOAST_MS = 3_000;

type Props = {
  campaignId: string;
  name: string;
  distanceUnit: DistanceUnit;
  weightUnit: WeightUnit;
  conditions: ConditionList;
};

/**
 * «Зберегти копію кампанії» (decision 131): a JSON file on the device from what
 * the device has (works offline from the cache). The roster and applied states
 * go in as a hint and for reference; a part not loaded yet is left empty.
 */
export function SaveCampaignCopy({ campaignId, name, distanceUnit, weightUnit, conditions }: Props) {
  const combat = useCombat(campaignId);
  const roster = useRoster(campaignId, 0);
  const applied = useCampaignAppliedStates(campaignId);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), TOAST_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  const save = () => {
    const rows = roster.kind === 'list' ? roster.rows : [];
    const names = new Map(rows.map((r) => [r.character.id, r.character.name]));
    const backup = makeCampaignBackup({
      name,
      distanceUnit,
      weightUnit,
      conditions,
      combat: combat.status === 'ready' ? combat.data : null,
      roster: rows.map((r) => ({
        name: r.character.name,
        player: r.member.displayName,
        className: r.character.className,
        level: r.character.level,
      })),
      appliedStates:
        applied.status === 'ready' ? applied.data.map((a) => ({ character: names.get(a.characterId) ?? '', state: a.state })) : [],
    });
    saveTextFile(campaignBackupFileName(name), JSON.stringify(backup, null, 2));
    setSaved(true);
  };

  return (
    <>
      <Button block variant="secondary" onClick={save}>
        <Download aria-hidden="true" />
        {t.save}
      </Button>
      <p className={styles.hint}>{t.saveHint}</p>
      {saved && <Toast icon={<Check aria-hidden="true" />}>{t.saved}</Toast>}
    </>
  );
}
