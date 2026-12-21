import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { CampaignNav, CampaignShell } from '../../app/CampaignShell';
import { paths } from '../../app/paths';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { canMove, moveUpdate, removeUpdate } from '../../domain/combat';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import { uk } from '../../strings/uk';
import { CardMenuSheet } from './CombatSheets';
import { NpcEditor } from './NpcEditor';
import { useCombatState } from './useCombatState';
import styles from './Combat.module.css';

const t = uk.combat;

/** Phone: the NPC screen (52, 54); «Назад» returns to the queue. */
export default function NpcScreen() {
  const { campaignId = '', npcId = '' } = useParams();
  const navigate = useNavigate();
  const state = useCombatState(campaignId, 0);
  const { campaign, combat, c, visible, write } = state;
  const [menu, setMenu] = useState(false);
  const toQueue = paths.combat.replace(':campaignId', campaignId);
  const back = () => navigate(toQueue);

  if (campaign.status === 'missing' && !campaign.fromCache) return <Navigate to={paths.campaigns} replace />;

  const entry = visible.find((e) => e.id === npcId);
  const shell = { campaignId, active: 'combat' as const };

  if (combat.kind === 'loading' || (combat.kind === 'doc' && !c)) {
    return (
      <CampaignShell {...shell} title={t.title} sub={null} back={{ to: toQueue, label: t.backToQueue }} busy>
        <Skeleton count={3} label={t.loadingLabel} />
      </CampaignShell>
    );
  }

  // Removed or the combat ended on another device (52–54).
  if (!c || !entry || entry.kind !== 'npc') {
    return (
      <CampaignShell {...shell} title={t.title} sub={null} back={{ to: toQueue, label: t.backToQueue }}>
        <div role="alert">
          <EmptyState title={t.goneTitle} text={t.goneText}>
            <Button block onClick={back}>
              <ArrowLeft aria-hidden="true" />
              {t.toCombat}
            </Button>
          </EmptyState>
        </div>
      </CampaignShell>
    );
  }

  const conditionList = campaign.status === 'ready' ? campaign.data.settings.conditions : DEFAULT_CONDITIONS;
  // Preparation: no ⋮ (194), no red dot on «Бій» (149).
  const prep = c.phase === 'prep';
  // «Прибрати з бою» (106): the trash in the header; the queue shows «Повернути» for 5 s.
  const remove = () => {
    const r = removeUpdate(c, visible, entry.id);
    setMenu(false);
    if (!r) return;
    write(r.update);
    navigate(toQueue, { state: { removed: r.removed } });
  };
  return (
    <div className={styles.npcScreen}>
      <NpcEditor
        entry={entry}
        conditionList={conditionList}
        write={write}
        back={back}
        onMenu={prep ? undefined : () => setMenu(true)}
        onRemove={remove}
      />
      <CampaignNav campaignId={campaignId} active="combat" running={!prep} />
      {menu && !prep && (
        <CardMenuSheet
          name={entry.name}
          player={false}
          canUp={canMove(visible, entry.id, -1)}
          canDown={canMove(visible, entry.id, 1)}
          onStates={() => undefined}
          onUp={() => write(moveUpdate(visible, entry.id, -1))}
          onDown={() => write(moveUpdate(visible, entry.id, 1))}
          canRemove={false}
          onRemove={remove}
          onClose={() => setMenu(false)}
        />
      )}
    </div>
  );
}
