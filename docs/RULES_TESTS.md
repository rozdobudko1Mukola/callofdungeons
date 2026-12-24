# Поклик Підземелля: Firestore access rules — test cases

Test cases for the access rules (`firestore.rules`): ID / preconditions / steps / expected.
Status: all tests pass on the emulator; the current number is in the GitHub Actions run (job `rules`), not here.

UI names and glossary terms stay in Ukrainian in quotes («Стани», «Виснаження», «Отруєний»).

## Files (repository `callofdungeons`)

| File | What it is |
| --- | --- |
| `firestore.rules` | access rules |
| `tests/rules.test.js` | automated rules tests (Vitest + `@firebase/rules-unit-testing`); each test name starts with its test-case ID |
| `tests/batches.test.ts` | the app's own batches against the rules |
| `package.json`, `package-lock.json`, `vitest.config.js` | dependencies and test settings |
| `firebase.json` | emulator settings (Firestore port 8080) |
| `.github/workflows/app-tests.yml`, job `rules` | runs the tests in GitHub Actions on every PR with code and manually |

## How to run

- **Automatically:** GitHub Actions runs the tests on every pull request with code (docs-only PRs run nothing; a push to `main` does not run them), and manually («Run workflow»). Results are on the Actions tab and in the pull request.
- **Manually:** needs Node.js 20+ and Java 11+ (the Firestore emulator is written in Java). Run `npm install`, then `npm test`: it starts the Firestore emulator (project `demo-callofdungeons`, nothing goes to the real database), runs the tests and stops the emulator. The first run downloads the emulator (about 60 MB) from `storage.googleapis.com`.

## What the tests proved

- **Test control (16.12.2026):** with "allow everything for signed-in users" rules all the deny checks fail, so the tests do catch extra permissions.
- **R-MEM-05, R-CHR-12:** the master's query by `campaignId` passes although the rule reads the campaign via `get()`; no copy of `masterUid` is needed.
- **R-USR-03, R-CHR-05:** Cyrillic length is counted in characters: 40 letters pass, 41 fail. The UI must count the same way (`data/risks.md`, 16).
- The limit is 20 `get()`/`exists()` calls per batch. Character replacement (R-REP-01) fits. Two batches grow with the data and are denied above it: a card shown to more than 19 players (`data/risks.md`, 32) and a name change with more than 20 characters (34).

What the app must do to pass the rules (batches, order, limits): `data/code-rules.md`.

## Test cases

Shared preconditions for all cases. In the database:
- **alice** — master of campaign c1;
- **bob** — player in c1 with character ch_bob, also has a free ch_bob2;
- **carol** — has a free ch_carol;
- **dave** — master of campaign c2;
- **alice** has her own free ch_alice;
- **eve** — outsider.

Every character has a code, a public and a private sheet.

Each line below: ID / preconditions (beyond the shared ones) / steps / expected.

**Signed-out users and outsiders**
- R-ANON-01 / not signed in / read campaign, character, code, profile / all denied
- R-EXT-01 / eve / read c1, ch_bob, his sheet, membership, query c1 memberships / all denied

**Profile**
- R-USR-01 / bob / read and change own profile / success
- R-USR-02 / alice / read and change bob's profile / denied
- R-USR-03 / bob / name of 40 chars; 41; empty; with a leading or trailing space; spaces only / success only for 40
- R-USR-04 / bob has no profile / create with someone else's email; with own email / first denied, second success

**Campaigns**
- R-CMP-01 / carol / batch: campaign c9 + master membership / success
- R-CMP-02 / carol / campaign without membership / denied
- R-CMP-03 / carol / campaign with `masterUid: alice` / denied
- R-CMP-04 / alice / name of 1, 60, 61, empty, with a space / success only for 1 and 60
- R-CMP-05 / — / bob reads c1; carol reads c1 / success; denied
- R-CMP-06 / bob / change or delete c1 / denied
- R-CMP-07 / alice / feet and pounds; «миля»; other ability names; empty conditions / success only for ft/lb
- R-CMP-08 / — / dave deletes c1; alice deletes c1 / denied; success

**Memberships**
- R-MEM-01 / bob / update `lastSeenAt`, name in own membership / success
- R-MEM-02 / bob / change role, character / denied
- R-MEM-03 / bob / delete own membership / denied
- R-MEM-04 / bob / read alice's membership; query c1 memberships / denied
- R-MEM-05 / — / alice queries c1 memberships; dave does the same / success; denied
- R-MEM-06 / bob / query memberships by own uid; by alice's uid / success; denied
- R-MEM-07 / bob / create a membership for himself in c2 as player or master / denied

**Codes**
- R-COD-01 / dave / read bob's code / success
- R-COD-02 / dave, bob / list codes; query by owner / denied
- R-COD-03 / alice / change the player name in bob's code / denied
- R-COD-04 / carol / write `campaignId` into own code / denied

**Characters**
- R-CHR-01 / carol / batch: character + code + public sheet / success
- R-CHR-02 / carol / same with `campaignId: c1` / denied
- R-CHR-03 / carol / without public sheet / denied
- R-CHR-04 / carol / code with O and 1; 7-char code / denied
- R-CHR-05 / carol / level 0, 21, 2.5, «5»; name 41 and empty; class 41; race 31; boundary 20/40/40/30 / success only for boundary values
- R-CHR-06 / bob / `campaignId: null` in ch_bob / denied
- R-CHR-07 / bob / write `unlinkReason`; clear it in ch_bob2 / denied
- R-CHR-08 / bob / rename without code; in a batch with code / denied; success
- R-CHR-09 / bob / batch: HP in summary + in sheet / success
- R-CHR-10 / bob / delete ch_bob (in a campaign) / denied
- R-CHR-11 / bob / batch: delete ch_bob2 with sheets and code / success
- R-CHR-12 / — / alice reads ch_bob and queries by c1; dave reads ch_bob; alice reads ch_carol / success; denied; denied
- R-CHR-13 / alice / change HP or name of ch_bob / denied

**Sheets**
- R-SHT-01 / alice / read ch_bob's public sheet / success
- R-SHT-02 / alice / read ch_bob's private sheet / denied
- R-SHT-03 / alice / change HP in ch_bob's sheet / denied
- R-SHT-04 / dave, eve / read ch_bob's public sheet / denied
- R-SHT-05 / bob / remove `hp` from `system` / denied
- R-SHT-06 / bob / write `system` into the private sheet / denied
- R-SHT-07 / bob / HP 5 with 2 failures; 2 failures at HP 0; HP 5 with zeros / denied; success; success
- R-SHT-08 / bob / 4 death-save successes / denied
- R-SHT-09 / bob / lock on HP (dynamic); on AC (static) / denied; success
- R-SHT-10 / bob / AC to dynamic / denied
- R-SHT-11 / bob / delete public sheet without the character / denied
- R-SHT-12 / bob / batch: block from private to public / success
- R-SHT-13 / bob / add conditions «Отруєний», «П'яний»; exhaustion 2; clear everything / success; success; success
- R-SHT-14 / bob / remove `conditions` from `system` / denied
- R-SHT-15 / bob / 20 condition names; 21 names / success; denied
- R-SHT-16 / bob / «Отруєний» twice / denied
- R-SHT-17 / bob / exhaustion 6; 7, −1, 2.5, «2» (string) / success; each denied
- R-SHT-18 / bob / `conditions` set to `static`; lock on `conditions` / denied; denied
- R-SHT-19 / bob / extra field `rounds` in conditions data / denied
- R-SHT-20 / alice / change conditions in ch_bob's sheet / denied

**Adding by code**
- R-ADD-01 / alice / batch: carol's membership + character + code / success
- R-ADD-02 / alice / add her own ch_alice / denied
- R-ADD-03 / dave / add ch_bob (he is in c1) to c2 / denied
- R-ADD-04 / alice / without membership / denied
- R-ADD-05 / alice / membership with role `master` / denied
- R-ADD-06 / alice / membership for eve instead of carol / denied
- R-ADD-07 / alice / without updating the code / denied
- R-ADD-08 / carol / adds herself to c1 / denied

**Replace, remove, delete campaign**
- R-REP-01 / alice / full replace batch ch_bob → ch_bob2 / success
- R-REP-02 / alice / replace without unlinking ch_bob / denied
- R-RMV-01 / alice / batch removing bob / success
- R-RMV-02 / alice / unlink without deleting the membership / denied
- R-RMV-03 / alice / reason «вигнали» / denied
- R-RMV-04 / dave / remove bob from c1 / denied
- R-RMV-05 / bob removed / alice returns ch_bob with the same code / success, `unlinkReason` empty
- R-RMV-06 / bob removed / bob deletes ch_bob with sheets and code / success
- R-DEL-01 / alice / remove bob with `campaignDeleted`, then the master membership and c1 / success

**Self-unlink from a deleted campaign (0.4.1, decision 187)**
- R-SUL-01 / c1 document deleted, bob and ch_bob still linked / bob: batch character + code + own membership / success
- R-SUL-02 / c1 exists / the same batch / denied
- R-SUL-03 / c1 deleted / eve: the same batch for ch_bob / denied
- R-SUL-04 / c1 deleted / only the character; only the code / both denied
- R-SUL-05 / c1 deleted / `unlinkReason: removed`; `campaignId: c2` instead of `null` / both denied
- R-SUL-06 / c1 deleted, bob's membership already gone / batch character + code / success
- R-SUL-07 / c1 exists / bob deletes own membership / denied (as R-MEM-03)
- R-SUL-08 / after R-SUL-01 / bob deletes ch_bob with sheets and code; dave adds ch_bob to c2 / both succeed

**Later versions**
- R-FUT-01 / alice / write a log entry / denied (the log is postponed, decision 197)

### Combat (0.2)

- R-CMB-01 / master / start combat (`combat/current`) / allowed
- R-CMB-02 / master / read, change a participant field, next turn / allowed
- R-CMB-03 / master / end combat (delete) / allowed
- R-CMB-04 / player of the campaign / read or write combat / denied
- R-CMB-05 / foreign user, master of another campaign / read combat / denied
- R-CMB-06 / master / write a combat document other than `current` / denied
- R-CMB-07 / master / round 0 or 1.5, `turn` not a string, participants not a map, extra key, no `out` / denied
- R-CMB-08 / master / delete the campaign with the combat in the same batch / allowed
- R-CMB-09 / — / combat in a new campaign created by another master; combat without a campaign / both denied

### Combat preparation (0.4, decision 149)

- R-CMB-10 / master / `phase: prep`, round 0, empty `turn` / allowed
- R-CMB-11 / master / `prep` with round 1 or with a turn; `active` with round 0; `phase: other`; `phase: true` / all denied
- R-CMB-12 / combat in `prep` / «Почати бій» as one write; back to `prep` / allowed; denied
- R-CMB-13 / combat without `phase` (0.3.x) / changes; to `prep` / allowed; denied
- R-CMB-14 / combat in `prep` / an old client writes the whole combat without `phase` / allowed
- R-CMB-15 / player of the campaign / read the preparation / denied

### Applied states (0.2)

- R-APS-01 / master / apply a state to a character of own campaign / allowed
- R-APS-02 / master / remove a state / allowed
- R-APS-03 / owner / read own states with a query on `ownerUid` and one by id; write or remove / read allowed, write and remove denied
- R-APS-04 / owner / read all states of the campaign without the filter / denied
- R-APS-05 / foreign user / read; master of another campaign / apply / denied
- R-APS-06 / master / apply to a character of another campaign or with a wrong `ownerUid` / denied
- R-APS-07 / master / state empty, longer than 30 or with an edge space, `appliedByUid` not self, rounds 0, note longer than 200, extra key / denied; state of 30 / allowed
- R-APS-08 / master / remove a player and his states in one batch / allowed
- R-APS-09 / a state of ch_carol left from an earlier stay in c1 / alice adds ch_carol again and deletes the state in the same batch / allowed

### Campaign conditions and card order (0.3)

- R-STL-01 / alice / change the list and descriptions in one write; rename; delete / allowed
- R-STL-02 / alice / more than 30 conditions / denied
- R-STL-03 / alice / description of 500 chars; 501; not a string (each of the 30 is checked) / allowed; denied; denied
- R-STL-04 / alice / description for a name not in the list / denied
- R-STL-05 / bob, outsider / change the list or descriptions / denied
- R-STL-06 / dave / create a campaign with or without descriptions; with more than 30 conditions / allowed; denied
- R-DO-06 / alice; bob; carol / change `settings.cardOrder` / allowed; denied; denied

### Campaign settings (0.3.1, decision 140)

- R-SET-01 / alice (master) / change `settings.cardOrder` to 3 uids / allowed
- R-SET-02 / alice / add an unknown key `settings.foo` / denied
- R-SET-03 / alice / `cardOrder` with 100 strings; 101 strings / allowed; denied
- R-SET-04 / alice / `cardOrder` with a number inside / denied (a nested list such as `[['bob']]` cannot be tested: Firestore does not store nested arrays and the SDK rejects the write before the rules)
- R-SET-05 / bob (player) / change `settings.cardOrder` / denied
- R-SET-06 / alice / campaign created with only known `settings` keys (also restore from file) / allowed; with an extra key / denied

### Master's bestiary (0.5, decisions 198, 199, 216)

- R-BST-01 / alice / create, read, query, change and delete own creature / allowed
- R-BST-02 / bob (player of c1) / read, query or write alice's bestiary / denied
- R-BST-03 / carol, signed out / the same / denied
- R-BST-04 / alice / no name; empty, spaces only, an edge space, 41 characters, a number; 40 characters; delete the name / success only for 40
- R-BST-05 / alice / extra key; `hpMax` and `ac` as a string, −1, 1000, 7.5, null; 0 and 999 / denied; 0 and 999 allowed
- R-BST-06 / alice / every text at its limit; one character more; a number, on update too / allowed; denied; denied
- R-BST-06a / alice / `abilities`: six strings up to 12 characters; 13 characters, a number inside, 1 or 7 items, not a list / allowed; denied
- R-BST-07 / alice / only the name and service fields; a service field of a wrong type or deleted / allowed; denied
- R-BST-08 / alice / `examplesAdded: true`; `false`, back to `false`, delete the field / allowed; denied
- R-BST-09 / alice; bob / `examplesAdded: "yes"`; bob writes it for alice; alice changes her name with and without the field / denied; denied; allowed

### Speed (0.5, decision 210)

- R-SPD-01 / bob, a sheet without speed / change HP / allowed
- R-SPD-02 / bob / add speed 7.5, 0, 999, null to the sheet and the summary / allowed
- R-SPD-03 / bob / «9», −1, 1000, true; no `value`; an extra key in `data` / denied, in the summary too
- R-SPD-04 / bob / an unknown key in `system`; speed instead of AC / denied
- R-SPD-05 / bob / a dynamic block with a lock; an unknown mode; change the mode of the existing one / denied
- R-SPD-06 / alice; eve / read and write bob's speed / alice only reads; eve nothing

### Proficiency bonus (0.10.4, decision 293)

- R-PRF-01 / bob, a sheet without the bonus / change HP / allowed
- R-PRF-02 / bob / add the bonus 0, 2, 99, null / allowed
- R-PRF-03 / bob / «2», −1, 100, 2.5, true; no `value`; an extra key in `data` / denied
- R-PRF-04 / bob / the bonus instead of AC; the bonus in `summary` / denied
- R-PRF-05 / bob / a dynamic block with a lock; an unknown mode; change the mode of the existing one / denied
- R-PRF-06 / alice; eve / read and write bob's bonus / alice only reads; eve nothing

### Session notes (0.6, decisions 226–228)

- R-NOT-01 / alice (master) / create, read, query, change and delete a note of c1 / allowed
- R-NOT-02 / bob (player of c1) / read by id, query, write / denied
- R-NOT-03 / dave (master of c2), eve, signed out / the same / denied
- R-NOT-04 / alice / name 0, 60, 61, with an edge space; text 0, 10 000, 10 001, with line breaks / allowed for 0 and 60; allowed for 0, 10 000 and line breaks; the rest denied
- R-NOT-05 / alice / extra key; no `text`; `pinned: "так"`; `updatedAt` not a timestamp; changed `createdAt` / denied
- R-NOT-06 / carol / one batch: new campaign, membership, combat and 200 notes / allowed; the same notes in a campaign of another master / denied
- R-NOT-07 / alice / delete c1 with 200 notes, combat and membership in one batch / allowed
- R-NOT-08 / c1 deleted, a note is left / alice, bob read it / denied

### Stricter rules (0.6, decision 229)

- R-HRD-01 / alice / 30 conditions of 30 characters, one with a comma; empty list / allowed
- R-HRD-02 / alice / a number among the conditions; one condition of 5 000 characters / denied
- R-HRD-03 / carol / create a campaign with an ability name of 5 000 characters; with a number / denied
- R-HRD-04 / alice / `combat.out` with 100 keys; 101 / allowed; denied
- R-HRD-05 / bob / `summary` with and without `speed`; with an extra key / allowed; denied
- R-HRD-06 / each document type / `schemaVersion: "1"`; each date field from the task as a string / denied; the field absent / allowed
- R-HRD-07 / alice / delete bob's membership only / denied; with ch_bob and its code unlinked / allowed
- R-HRD-08 / membership whose character is already free, in another campaign or does not exist / alice deletes it / allowed
- R-HRD-09 / bob / delete ch_bob2 without its code; the code without the character / denied; together with the sheets / allowed
- R-HRD-10 / a character without a code; a code without a character / the owner deletes it / allowed
- R-HRD-11 / the campaign is deleted / R-SUL-01–08 / as before
- R-HRD-12 / eve / every delete above / denied

### Player's bestiary (0.9, decisions 250–252, 259)

- R-SHC-01 / alice, bob's character in c1 / show, update, read, hide a card / allowed
- R-SHC-02 / cards shown to bob and to another player / bob reads his own; asks for the other one directly / allowed; denied
- R-SHC-03 / bob / write or delete a shown card / denied
- R-SHC-04 / a stranger, the master of another campaign, signed out / read or write a card / denied
- R-SHC-05 / alice / a card with the master's `notes`, on create and update / denied
- R-SHC-06 / alice / a character outside the campaign, a wrong `ownerUid`, a wrong document id / denied
- R-SHC-07 / alice / extra fields, fields over the limits, on create and update / denied
- R-SHC-08 / shown card / remove the player and the cards in one batch / allowed
- R-SHC-09 / one of the players is already removed / show to all in one batch / the whole batch is denied
- R-PBS-01 / bob, character in a campaign and without one / create, read, change, delete an own creature / allowed
- R-PBS-02 / the master, a stranger, signed out / read or write it / denied
- R-PBS-03 / bob / extra fields, `notes`, fields over the limits / denied
- R-PBS-04 / bob / a new character with 50 longest creatures in one batch / allowed
- R-PBS-05 / bob / a creature of a character that does not exist / denied
- R-PBS-06 / character without a campaign / delete it with its creatures in one batch / allowed

## Edge cases outside the rules (app tests)

- Offline: a character or campaign created offline and rejected by the server on sync (risks 13, 15).
- Interrupted operation: the app closed in the middle of deleting a campaign. Players not yet removed remain; a repeated delete must finish them.
- The master removed and immediately returned a player while the player was offline: after sync the «Вас прибрано» notice does not appear.
- The unlink notice is not shown on a new device (decision 16.12).
- «Стани» block: a custom condition of 31 chars, of spaces only, «отруєний» next to «Отруєний», and a custom «Виснаження» are not written (app); the 21st condition is not added, offline too; a condition added offline reaches the master after sync.
