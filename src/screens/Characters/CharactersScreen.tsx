import { ScreenStub } from '../../components/ScreenStub/ScreenStub';
import { SyncFailures } from '../../components/SyncFailures/SyncFailures';
import { uk } from '../../strings/uk';

export default function CharactersScreen() {
  return (
    <ScreenStub title={uk.screens.characters} scheme="17">
      <SyncFailures kind="character" />
    </ScreenStub>
  );
}
