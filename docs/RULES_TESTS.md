# Поклик Підземелля: Firestore access rules 0.1 — test cases

Test cases for the access rules (`firestore.rules`): ID / preconditions / steps / expected.
Status: all tests pass on the emulator; the current number is in the GitHub Actions run (job `rules`), not here. Rules: v4 plus combat preparation (`phase`, PR #112).

UI names and glossary terms stay in Ukrainian in quotes («Стани», «Виснаження», «Отруєний»).

## Files (repository `callofdungeons`)

| File | What it is |
| --- | --- |
| `firestore.rules` | access rules (same text as `firestore.rules`) |
| `tests/rules.test.js` | automated rules tests (Vitest + `@firebase/rules-unit-testing`); each test name starts with its test-case ID |
| `tests/batches.test.ts` | the app's own batches against the rules |
| `package.json`, `package-lock.json`, `vitest.config.js` | dependencies and test settings |
| `firebase.json` | emulator settings (Firestore port 8080) |
| `.github/workflows/app-tests.yml`, job `rules` | runs the tests in GitHub Actions on every PR and push to `main` |

## How to run

- **Automatically:** GitHub Actions runs the tests when rules, tests or dependencies change (push to `main` and pull requests), and manually («Run workflow»). Results are on the Actions tab and in the pull request.
- **Manually:** needs Node.js 20+ and Java 11+ (the Firestore emulator is written in Java). Run `npm install`, then `npm test`: it starts the emulator (project `demo-callofdungeons`, nothing goes to the real database), runs the tests and stops the emulator. The first run downloads the emulator (about 60 MB) from `storage.googleapis.com`.

## Run results (16.12.2026)

- **All tests pass** (68 of 68 for `firestore.rules`, then 76 of 76 for `firestore.rules`), locally in Claude's environment and in GitHub Actions. 18.12.2026 (rules v3, 0.2 combat, PR #61): rules and batch tests 128 of 128.
- **Test control:** with "allow everything for signed-in users" rules, 52 tests fail (all the deny checks) and 16 allow checks pass. So the tests do catch extra permissions.
- **R-MEM-05, R-CHR-12:** the master's query by `campaignId` passes even though the rule reads the campaign via `get()`. A copy of `masterUid` in memberships and characters is not needed (spec question 27 closed).
- **R-USR-03, R-CHR-05:** Cyrillic string length is counted in characters: 40 letters pass, 41 fail. The UI must count the same way (risk 16 in `DATA_MODEL`).
- No scenario exceeded the limit of 20 `get()`/`exists()` calls per batch; the largest batch is character replacement (R-REP-01).

## What developers must know (for CLAUDE.md)

1. **System blocks** live in `sheet/public.system`: `hp`, `ac`, `passivePerception`, `initiativeBonus`, `conditions` (block «Стани»: `data` = {`items`: [names], `exhaustion`: 0–6}, always `dynamic`, never locked). The position in a tab is stored in the block itself (`tabId`, `order`). Regular blocks stay in `tabs.{tabId}.blocks`.
2. **Lock:** the app does not use it since 0.3 (decision 101); the rules still reject a lock on a dynamic system block.
3. **Units in settings:** `distanceUnit` is `m` or `ft`, `weightUnit` is `kg` or `lb`.
4. **Character code:** 8 characters from `A–H J K M N P–Z 2–9`, no O, 0, I, 1, L.
5. **A character document always has `campaignId` and `unlinkReason`** (may be `null`). Without them the master's campaign query fails.
6. **Batches the rules require:**
   - create campaign: campaign + master membership;
   - create or restore character: character + code + public sheet (private if needed);
   - rename character, change class or level: character + `preview` in the code;
   - add character: membership + character `campaignId` + code `campaignId`;
   - replace character: unlink the old one (character + code) + membership + link the new one (character + code);
   - remove player: delete membership + unlink character + code;
   - delete character: both sheets + character + code.
7. **Deleting a campaign, order:** first each player as a separate «remove» batch with `unlinkReason: campaignDeleted`, then the master membership and the campaign itself.
8. **Combat and applied states** are open from 0.2 (rules v3): combat — campaign master only; applied states — master writes, owner reads own with a query on `ownerUid`. **Notes, log and bestiary** stay closed. The player's own states live in the sheet (`system.conditions`).
9. **Own condition names** are not checked one by one by the rules (they cannot iterate a list): length 1–30, string type, case-insensitive duplicates and the ban on a custom «Виснаження» are enforced by the app and its tests. Each is opened with its own version.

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

**Self-unlink from a deleted campaign (0.4.1, decision 187; planned, `tasks/0.4.1-self-unlink.md`)**
- R-SUL-01 / c1 document deleted, bob and ch_bob still linked / bob: batch character + code + own membership / success
- R-SUL-02 / c1 exists / the same batch / denied
- R-SUL-03 / c1 deleted / eve: the same batch for ch_bob / denied
- R-SUL-04 / c1 deleted / only the character; only the code / both denied
- R-SUL-05 / c1 deleted / `unlinkReason: removed`; `campaignId: c2` instead of `null` / both denied
- R-SUL-06 / c1 deleted, bob's membership already gone / batch character + code / success
- R-SUL-07 / c1 exists / bob deletes own membership / denied (as R-MEM-03)
- R-SUL-08 / after R-SUL-01 / bob deletes ch_bob with sheets and code; dave adds ch_bob to c2 / both succeed

**Later versions**
- R-FUT-01 / alice / write a note, log entry, bestiary creature / all denied (0.2: combat and applied states moved to R-CMB, R-APS)

### Combat (0.2)

- R-CMB-01 / master / start combat (`combat/current`) / allowed
- R-CMB-02 / master / read, change a participant field, next turn / allowed
- R-CMB-03 / master / end combat (delete) / allowed
- R-CMB-04 / player of the campaign / read or write combat / denied
- R-CMB-05 / foreign user, master of another campaign / read combat / denied
- R-CMB-06 / master / write a combat document other than `current` / denied
- R-CMB-07 / master / round 0 or 1.5, `turn` not a string, participants not a map, extra key, no `out` / denied
- R-CMB-08 / master / delete the campaign with the combat in the same batch / allowed

### Applied states (0.2)

- R-APS-01 / master / apply a state to a character of own campaign / allowed
- R-APS-02 / master / remove a state / allowed
- R-APS-03 / owner / read own states with a query on `ownerUid` and one by id; write or remove / read allowed, write and remove denied
- R-APS-04 / owner / read all states of the campaign without the filter / denied
- R-APS-05 / foreign user / read; master of another campaign / apply / denied
- R-APS-06 / master / apply to a character of another campaign or with a wrong `ownerUid` / denied
- R-APS-07 / master / state empty, longer than 30 or with an edge space, `appliedByUid` not self, rounds 0, note longer than 200, extra key / denied; state of 30 / allowed
- R-APS-08 / master / remove a player and his states in one batch / allowed

### Campaign settings (0.3.1, decision 140)

- R-SET-01 / alice (master) / change `settings.cardOrder` to 3 uids / allowed
- R-SET-02 / alice / add an unknown key `settings.foo` / denied
- R-SET-03 / alice / `cardOrder` with 100 strings; 101 strings / allowed; denied
- R-SET-04 / alice / `cardOrder` with a number inside / denied (a nested list such as `[['bob']]` cannot be tested: Firestore does not store nested arrays and the SDK rejects the write before the rules)
- R-SET-05 / bob (player) / change `settings.cardOrder` / denied
- R-SET-06 / alice / campaign created with only known `settings` keys (also restore from file) / allowed; with an extra key / denied

## Edge cases outside the rules (app tests)

- Offline: a character or campaign created offline and rejected by the server on sync (risks 13, 15).
- Interrupted operation: the app closed in the middle of deleting a campaign. Players not yet removed remain; a repeated delete must finish them.
- The master removed and immediately returned a player while the player was offline: after sync the «Вас прибрано» notice does not appear.
- The unlink notice is not shown on a new device (decision 16.12).
- «Стани» block: a custom condition of 31 chars, of spaces only, «отруєний» next to «Отруєний», and a custom «Виснаження» are not written (app); the 21st condition is not added, offline too; a condition added offline reaches the master after sync.
- A character created before rules v2 (without `conditions`): any change to its public sheet is denied. Delete or complete test characters during the transfer.

## Test code

The v3 appendix (a `git diff` adding `conditions` to the test sheet and tests R-SHT-13–20) has been applied: the code is in `tests/rules.test.js` in the repository.
