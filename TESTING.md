# Game Test Guidelines

## Scope

These tests verify that RandomTP works on a real Paper server with LuckPerms: the `/rtp` command, its permissions, where it sends a player, the 5-second countdown and what cancels it, the arrival effects, the 300-second cooldown and its bypass, and the English and Japanese messages.

A passing result means:

- Only a player with `randomtp.self` can use `/rtp`; the console is told the command is for players. Operators have `randomtp.self` and `randomtp.bypass-cooldown` by Bukkit's default for an undeclared permission.
- The destination is inside the border range of the player's world, on top of the highest block of the column (overworld) or on the lowest safe floor between y=32 and y=99 (Nether); a floor of magma, a campfire, a cactus, water, lava or a plant on top is never chosen, and the player is told when no safe location exists.
- The player is told 5, 4, 3, 2, 1, is not moved until the end, and then arrives with a message, a chime, a firework particle and Resistance IV.
- Moving a block, or changing world, cancels the teleport with a message; turning the head or another player's move does not.
- A second `/rtp` during the countdown is refused; a teleport that another plugin cancels reports "something prevented teleportation" and starts no cooldown.
- After a teleport a player without `randomtp.bypass-cooldown` waits 300 s (the message shows the seconds); the cooldown is per player and the bypass node (also granted later) lifts it.
- The messages are English for English clients and Japanese for Japanese clients.

Cases in which the plugin's behaviour is undecided are written with the behaviour considered correct and **skipped**: see "Undecided behaviour (skipped scenarios)". They are reported as `SKIPPED` and do not count.

The randomness is pinned instead of mocked: the plugin derives its range from the world border, so a border of size 2 gives the radius 1 and `Random.nextInt(1)` is always 0, i.e. the destination is always the column `(0, y, 0)`, which a scenario shapes with console `setblock`/`fill`. Larger borders are checked by properties of the destination (inside the range, standing on the top block).

## Core Behaviors

### CB-001: `/rtp` is for players

Description:
A sender that is not a player (the console) gets `randomtp.command.not-player` and nothing else happens.

Importance:
The command needs a player to teleport.

Related code:
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`

### CB-002: Permission `randomtp.self`

Description:
The command checks `randomtp.self` itself (the node is not declared in `plugin.yml`, so for Bukkit it defaults to operators). Without it the player gets `randomtp.no-permission` naming the node and nothing starts: no search, no countdown, no cooldown. The permission is checked before the cooldown and the countdown guard.

Importance:
Random teleportation is a privilege administrators hand out with their permission plugin.

Related code:
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`
- `src/main/resources/plugin.yml`

### CB-003: Destination in the overworld and other normal worlds

Description:
`LocationGenerator.generateSafeLocation` takes the radius `(int) borderSize >> 1`, `x` and `z` as `±nextInt(radius)`, loads the chunk and puts the player on the highest block of the column (`getHighestBlockYAt` + 1). The spot is safe when the floor is solid and not lava, water, cactus, campfire, fire, magma block, soul campfire, soul fire, sweet berry bush, wither rose or a portal, and the two blocks above the floor are air. After 30 unsafe attempts the player is told `randomtp.safe-location-not-found` and nothing else happens (no countdown, no cooldown, no guard left behind).

Importance:
A player must not be sent into lava, onto a cactus or into a wall.

Related code:
- `src/main/java/net/okocraft/randomtp/LocationGenerator.java`
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`

### CB-004: Destination in the Nether

Description:
In a Nether world the plugin scans y from 32 to 99 and takes the first y whose floor is safe (same rule as CB-003), so floors below 31 and above 98 are never used. The range comes from the border of the player's own world.

Importance:
The Nether has a lava sea below and a bedrock ceiling above; a spawn there is a death.

Related code:
- `src/main/java/net/okocraft/randomtp/LocationGenerator.java`

### CB-005: Countdown and arrival

Description:
After the search the player gets `randomtp.countdown` with 5, 4, 3, 2, 1 (one per second, the first at once), is not moved meanwhile, and after the last second is teleported to the destination. On arrival the player gets `randomtp.teleported`, the chime sound (`block.note_block.chime`) at the destination, one firework particle and Resistance level IV (amplifier 3, 100 ticks).

Importance:
The warning time and the arrival protection are what players see of the feature.

Related code:
- `src/main/java/net/okocraft/randomtp/CountdownTask.java`
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`

### CB-006: Movement cancels the teleport

Description:
During the countdown a `PlayerMoveEvent` of that player whose rounded x, y or z differs from the previous position cancels the teleport (`randomtp.cancelled-due-to-move`), without a cooldown. Turning the head does not move the rounded position. Other players' movement is ignored. The player can start a new `/rtp` at once.

Importance:
"Do not move" is the rule the player is given.

Related code:
- `src/main/java/net/okocraft/randomtp/CountdownTask.java`

### CB-007: World change cancels the teleport

Description:
At every tick of the countdown (once per second) the plugin compares the player's world with the destination's; a different world cancels with `randomtp.cancelled-due-to-change-world`, without a cooldown and without teleporting.

Importance:
The destination belongs to the old world.

Related code:
- `src/main/java/net/okocraft/randomtp/CountdownTask.java`

### CB-008: One teleport at a time

Description:
While a player counts down, `/rtp` is answered with `randomtp.already-teleporting`; the guard is a per-player set released after the teleport, a cancellation or a failure. Other players are independent.

Importance:
Two countdowns for one player would double messages and teleports.

Related code:
- `src/main/java/net/okocraft/randomtp/CountdownTask.java`
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`

### CB-009: Teleport refused by the server or another plugin

Description:
`teleportAsync` is called with the destination; when it does not succeed (for example another plugin cancels `PlayerTeleportEvent`) the player gets `randomtp.cannot-teleport`, no arrival effect and no cooldown.

Importance:
Another plugin's veto must not be turned into a cooldown or a success message.

Related code:
- `src/main/java/net/okocraft/randomtp/CountdownTask.java`

### CB-010: Cooldown and its bypass

Description:
After a successful arrival a player without `randomtp.bypass-cooldown` gets a 300 s cooldown; `/rtp` before it ends answers `randomtp.in-cooldown` with the remaining seconds and starts nothing. The cooldown is per player. The bypass node is evaluated when the command runs and at the arrival, so a player who has it neither waits nor starts a cooldown, and a player who is granted it later can use `/rtp` at once. Operators have the bypass node by default.

Importance:
Without a cooldown the command would be an exploit for travelling; players with the bypass node are staff.

Related code:
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`

### CB-011: Messages are translated

Description:
All messages are translatable components rendered by an Adventure `TranslationStore` with English and Japanese; English clients get English and Japanese clients get Japanese. Clients with another language are expected to get the English text.

Importance:
Players read the instructions in their own language.

Related code:
- `src/main/java/net/okocraft/randomtp/BuiltinTranslations.java`

### CB-012: World border handling

Description:
The range is taken from the size of the border of the player's world. A border that is not centered at the origin and a border smaller than 2 blocks are expected to work (the destination inside the border; a normal "not found" message, no exception).

Importance:
Players must not be sent outside the border of the world.

Related code:
- `src/main/java/net/okocraft/randomtp/LocationGenerator.java`

### CB-013: Plugin enables

Description:
The plugin enables without errors and registers its translation source.

Importance:
Nothing works otherwise.

Related code:
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`
- `src/main/resources/plugin.yml`

### CB-014: Destination is a block center and not inside a wall

Description:
The player is expected to arrive standing in the middle of the block `(x+0.5, y, z+0.5)`, in a spot where the whole 0.6-wide body fits. The plugin builds `new Location(world, x, y, z)` from integers, which is the corner of four blocks, and checks only the column `(x, z)`.

Importance:
A player in a wall suffocates.

Related code:
- `src/main/java/net/okocraft/randomtp/LocationGenerator.java`

## Platform Dependency Points

### DP-001: World, chunk and border API

Platform:
Paper | Bukkit API

Usage:
`World#getWorldBorder` (size, center), `World#getChunkAtAsync`, `ChunkSnapshot#getHighestBlockYAt` / `getBlockType`, `getMinHeight` / `getMaxHeight`.

Affected behaviors:
- CB-003
- CB-004
- CB-012

Regression risks:
- Height map or snapshot semantics change; border API changes.

Related code:
- `src/main/java/net/okocraft/randomtp/LocationGenerator.java`

### DP-002: Teleport

Platform:
Paper | Bukkit API

Usage:
`Player#teleportAsync`, the entity scheduler of the player, `PlayerTeleportEvent` (cancellable by other plugins), potion effects, sounds and particles.

Affected behaviors:
- CB-005
- CB-009
- CB-010

Regression risks:
- Teleport result semantics; scheduler changes.

Related code:
- `src/main/java/net/okocraft/randomtp/CountdownTask.java`
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`

### DP-003: Player move event

Platform:
Paper | Bukkit API

Usage:
`PlayerMoveEvent` at HIGHEST priority, `Player#getWorld`.

Affected behaviors:
- CB-006
- CB-007

Regression risks:
- When the event fires (rotation-only moves, teleports).

Related code:
- `src/main/java/net/okocraft/randomtp/CountdownTask.java`

### DP-004: Adventure translation

Platform:
Paper | Adventure

Usage:
`GlobalTranslator`, `TranslationStore.messageFormat`, client locale selection.

Affected behaviors:
- CB-011

Regression risks:
- Locale matching and default-locale rules change.

Related code:
- `src/main/java/net/okocraft/randomtp/BuiltinTranslations.java`

### DP-005: Bukkit permission model

Platform:
Bukkit API | LuckPerms

Usage:
`CommandSender#hasPermission` for two undeclared nodes (default: operators).

Affected behaviors:
- CB-002
- CB-010

Regression risks:
- The default of an undeclared permission changes.

Related code:
- `src/main/java/net/okocraft/randomtp/RandomTPPlugin.java`

## Baseline Smoke Tests

The Baseline Smoke Tests are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-018`). They run on a real Paper server with bots: build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`), or start the `E2E` workflow. Differences from a manual test:

- Players are non-operators and get their permissions from LuckPerms; the only operator is Olga in `BT-002`, as the subject of the "operators" case.
- The test world is superflat (grass at y=-61, so a player stands at y=-60). The overworld border is set to size 2 (`worldborder set 2`) wherever a deterministic destination is needed: the plugin then always chooses the column `(0, y, 0)`, which the scenario shapes with `setblock`.
- A bot moves by a `position` packet written straight to the protocol (the harness drops the bots' own movement packets); see `moveBy` in `e2e/support.ts` (a harness gap: a `bot.moveBy` is needed). Bots wait outside the size-2 border, so its damage is switched off.
- `BT-013` to `BT-018` are skipped scenarios.
- `/rtp` needs about 5 s after the search (5, 4, 3, 2, 1, then the teleport); every scenario that repeats it gives the bot `randomtp.bypass-cooldown` unless the cooldown is the subject.
- "Another plugin cancels the teleport" is the helper plugin's `e2ecancel`.

### OP-000: RandomTP enables

Purpose:
Verify that the plugin enables on the current Paper runtime with LuckPerms.

Pass criteria:
- The server log shows RandomTP enabled once.
- No error mentions the plugin and it is not disabled again.

Covers:
- CB-013

### BT-001: The console is refused, and a player needs `randomtp.self`

Purpose:
Verify the command's sender and permission rules through real LuckPerms states: default, granted, denied, unset again.

Setup:
1. Border size 2. Bots Alice (no grant), Bob (`randomtp.self` false), Carol (true), all non-operators.

Operation:
1. The console runs `rtp`.
2. Alice, Bob and Carol run `/rtp`; Carol's countdown runs to its end.
3. Alice is granted the node and runs `/rtp`; Carol's grant is removed and she runs `/rtp`.

Pass criteria:
- The console is told the command can only be executed by the player.
- Alice (default) and Bob (denied) are told they do not have `randomtp.self` (the node is named); they get no search, no countdown and no teleport while Carol (granted) is searched, counted down and teleported.
- After the grant Alice's `/rtp` starts the search; after the removal Carol is told she lacks the permission (not the cooldown she has).

Covers:
- CB-001
- CB-002
- DP-005

### BT-002: Operators can use `/rtp` and never wait

Purpose:
Record the platform default the plugin relies on: undeclared permissions default to operators, for `randomtp.self` and for `randomtp.bypass-cooldown`.

Setup:
1. Border size 2. Olga is an operator without any grant; Dan is a non-operator with only `randomtp.self`.

Operation:
1. Olga and Dan run `/rtp` and arrive.
2. Both run `/rtp` again at once.

Pass criteria:
- Olga's two `/rtp` both start and she arrives each time.
- Dan, with the same grants but no operator status, is told he is on cooldown on the second.

Notes:
This documents the platform default of an undeclared permission, not a rule the plugin states.

Covers:
- CB-002
- CB-010
- DP-005

### BT-003: The destination is inside the border range and on top of the highest block

Purpose:
Verify the properties of the random destination with a border of known size, and the "highest block plus one" rule with a built pillar.

Setup:
1. Border size 6 (radius 3, so each coordinate is in [-2, 2]). Bots Alice, Bob, Carol with `randomtp.self` and `randomtp.bypass-cooldown`.

Operation:
1. The three run `/rtp` together, three times, and are read on arrival.
2. Border size 2; a stone pillar is built three blocks high in the column `(0, y, 0)`; Alice runs `/rtp`.

Pass criteria:
- All nine arrivals are at y=-60 with x and z in [-2, 2], on the grass floor with two air blocks above.
- With the pillar Alice arrives at (0, -57, 0), one block above the top of the pillar.

Covers:
- CB-003
- DP-001

### BT-004: Unsafe floors are never chosen

Purpose:
Verify the safety rule with each kind of unsafe floor at the only column the plugin can choose, and that a refusal leaves nothing behind.

Setup:
1. Border size 2; the column `(0, y, 0)` is loaded. Alice (`randomtp.self` only, so a cooldown wrongly started by a refusal would show).

Operation:
1. In turn, the floor block of the column is water, lava, grass with a short-grass plant on top, a magma block, a campfire, a soul campfire, and a cactus (on sand, with the four side blocks air); Alice runs `/rtp` for each.
2. The column is restored to grass and Alice runs `/rtp` again.

Pass criteria:
- For each unsafe floor (which is still in place) Alice receives exactly the search message and "No safe location found".
- After the restoration Alice is searched, counted down and teleported to the column: the refusals left no cooldown and no guard, and the restored grass is accepted (the control for the refusals).

Notes:
Water, lava and a plant are rejected because the floor is not solid; magma, campfires and the cactus are solid blocks that the plugin's list of bad blocks names.

Covers:
- CB-003
- DP-001

### BT-005: In the Nether the lowest safe floor between y=32 and y=99 is used

Purpose:
Verify the Nether rule, its boundaries and that the border of the player's own world is used.

Setup:
1. Overworld border untouched (huge); Nether border size 2; the Nether column `(0, y, 0)` loaded and cleared of blocks. Alice (`randomtp.self`, bypass) stands on a platform away from the column.

Operation:
1. With a single floor at y=105, 99, 30 and 20, Alice runs `/rtp`.
2. With a single floor at y=31, with one at y=98, with floors at 40 and 64, and with a magma block at 40 and a floor at 64, she runs `/rtp`.

Pass criteria:
- The four floors outside the scanned heights give "No safe location found".
- She arrives at y=32, y=99, y=41 (the lower of two safe floors) and y=65 (the unsafe lower floor skipped), in the Nether column. The Nether's own border was used (the overworld's would send her far away).

Covers:
- CB-004
- DP-001

### BT-006: The countdown runs 5 to 1, then the player arrives with message, sound, particle and Resistance

Purpose:
Verify the countdown and everything the player gets on arrival.

Setup:
1. Border size 2. Alice (`randomtp.self`), recording sound and particle packets.

Operation:
1. Alice runs `/rtp`; her position is read when the countdown reaches 1 and after the arrival.

Pass criteria:
- She receives the search message, then 5, 4, 3, 2, 1 about one second apart (the arrival about 5 s after the first), then the arrival message.
- She is still at the starting spot when 1 second is left and then stands at (0, -60, 0).
- On arrival she hears one chime at the destination, receives a firework particle there and has Resistance with amplifier 3, no more than 100 ticks left.

Covers:
- CB-005
- DP-002

### BT-007: Moving a block cancels the teleport; turning the head, a step inside one block or another player's move does not

Purpose:
Verify the cancellation rule and its boundaries.

Setup:
1. Border size 2. Alice, Bob, Carol, Dave (`randomtp.self`) wait at block centers away from the column.

Operation:
1. Alice, Bob and Carol start `/rtp`. During the countdown Alice moves one block, Bob turns his head, Carol steps 0.3 block.
2. Another plugin cancels every `PlayerMoveEvent`. Alice runs `/rtp` again and Dave starts `/rtp` and moves one block.

Pass criteria:
- Alice is told the teleport was cancelled due to movement, stays one block further and is not teleported when the countdown would have ended.
- Bob and Carol are teleported.
- Alice's new `/rtp` runs at once (no cooldown).
- Dave, whose move another plugin cancelled, is teleported (the plugin ignores cancelled moves).

Covers:
- CB-006
- DP-003

### BT-008: Changing world cancels the teleport

Purpose:
Verify the world-change rule.

Setup:
1. Border size 2 in both worlds; the Nether column holds one floor block. Alice and Bob (`randomtp.self`).

Operation:
1. Alice and Bob start `/rtp`; Alice is teleported to the Nether during the countdown.
2. Alice runs `/rtp` again in the Nether.

Pass criteria:
- Alice is told the teleport was cancelled due to world change (within about a second: the plugin compares once per tick of the countdown), stays in the Nether and never gets the arrival message.
- Bob is teleported.
- Alice's second `/rtp` runs at once and takes her to the Nether column.

Covers:
- CB-007
- DP-003

### BT-009: A second `/rtp` during the countdown is refused

Purpose:
Verify the one-teleport-at-a-time guard and its release.

Setup:
1. Border size 2. Alice (`randomtp.self` and `randomtp.bypass-cooldown`) and Bob (`randomtp.self`).

Operation:
1. Alice runs `/rtp`; once the countdown shows 4 she runs it again, and Bob also runs `/rtp`.
2. After Alice arrives she runs `/rtp` again.

Pass criteria:
- Alice is told once that she is already teleporting, and gets one countdown and one arrival.
- Bob is not refused and is teleported.
- After her arrival Alice's `/rtp` runs at once.

Covers:
- CB-008

### BT-010: The cooldown is 300 s per player and the bypass node lifts it

Purpose:
Verify the cooldown and its bypass, command-time and arrival-time, through LuckPerms.

Setup:
1. Border size 2. Alice, Bob, Cat and Dan (`randomtp.self`); Bob also has the bypass node.

Operation:
1. Alice, Bob and Cat run `/rtp` and arrive.
2. Bob's bypass is removed, Cat is granted it; all four run `/rtp`.
3. Cat's bypass is removed; Bob and Cat run `/rtp`.

Pass criteria:
- Alice is told she is on cooldown for just under 300 s and nothing starts for her.
- Bob (no cooldown was started at his first arrival), Cat (granted later) and Dan (never teleported) are teleported.
- Afterwards Bob (cooldown started at his second arrival) and Cat (her first cooldown) are on cooldown again.

Covers:
- CB-010
- DP-005

### BT-011: A teleport cancelled by another plugin ends with a message and no cooldown

Purpose:
Verify the failure path.

Setup:
1. Border size 2. Alice and Bob (`randomtp.self`); no bypass.

Operation:
1. Bob runs `/rtp` and arrives (control).
2. Another plugin cancels every `PlayerTeleportEvent`.
3. Alice runs `/rtp` and counts down; then runs it again.

Pass criteria:
- Bob arrives and has Resistance.
- Alice is told "Something prevented teleportation" after the countdown, gets no Resistance and stays put.
- Alice's second `/rtp` runs at once: no cooldown and no guard were left.

Covers:
- CB-009
- DP-002

### BT-012: Messages come in the language of the client

Purpose:
Verify the English and Japanese texts and the language fallback of an English variant.

Setup:
1. Border size 2. Jun, Mia (`ja_JP`, granted), Yui (`ja_JP`, not granted), Kim (`en_US`, granted), Gus (`en_GB`, granted).

Operation:
1. All run `/rtp`; Jun runs it again during the countdown; Mia moves a block.
2. Jun and Kim run `/rtp` again after arriving.

Pass criteria:
- Jun is told the search, the countdown and the arrival in Japanese, and that she is already teleporting; Yui's refusal naming the node and Mia's cancellation are Japanese.
- Kim and Gus are told the whole run in English.
- The cooldown message is Japanese for Jun and English for Kim, with the seconds.

Notes:
Seven of the twelve message keys are checked in Japanese (search, countdown, arrival, already teleporting, no permission, movement cancellation, cooldown).

Covers:
- CB-011
- DP-004

### BT-013: A client with another language gets English text

Purpose:
Verify the fallback for languages that are not translated.

Setup:
1. Border size 2. Lee (`fr_FR`, granted).

Operation:
1. Lee runs `/rtp`.

Pass criteria:
- Lee receives the English texts, not message keys.

Notes:
Skipped: see "Undecided behaviour".

Covers:
- CB-011
- DP-004

### BT-014: The destination is inside a border that is not centered at the origin

Purpose:
Verify that the border's center is respected.

Setup:
1. Border centered at (1000, 1000) with size 20. Alice (`randomtp.self`, spectator so the border cannot hurt her).

Operation:
1. Alice runs `/rtp`.

Pass criteria:
- She arrives inside the border: x and z within 10 of 1000.

Notes:
Skipped: see "Undecided behaviour".

Covers:
- CB-012
- DP-001

### BT-015: Two `/rtp` sent at once start one teleport

Purpose:
Verify the guard against a second command that arrives before the countdown exists.

Setup:
1. Border size 2. Alice (`randomtp.self`).

Operation:
1. Alice sends `/rtp` twice in the same moment.

Pass criteria:
- Alice is told once that she is already teleporting, and gets one search, one countdown and one arrival.

Notes:
Skipped: see "Undecided behaviour". A race: the second command must arrive before the asynchronous search has finished.

Covers:
- CB-008

### BT-016: A cancelled countdown does not release the guard of the next one

Purpose:
Verify that restarting at once after a cancellation keeps the guard.

Setup:
1. Border size 2. Alice (`randomtp.self`).

Operation:
1. Alice starts `/rtp`, moves a block (cancelled) and starts `/rtp` at once.
2. 1.2 s later she sends `/rtp` again.

Pass criteria:
- The third command gets "You are already teleporting." and only one new countdown runs.

Notes:
Skipped: see "Undecided behaviour".

Covers:
- CB-006
- CB-008

### BT-017: A border smaller than two blocks gives a normal answer

Purpose:
Verify the smallest borders do not fail with an exception.

Setup:
1. Border size 1. Alice (`randomtp.self`).

Operation:
1. Alice runs `/rtp`.

Pass criteria:
- Alice is told no safe location was found, or the countdown starts; she is not left after "Searching...".

Notes:
Skipped: see "Undecided behaviour".

Covers:
- CB-012

### BT-018: The player arrives in the middle of a block and not inside a wall

Purpose:
Verify the arrival position.

Setup:
1. Border size 2; stone stands beside the destination column on the three sides of its corner, at foot and head height. Alice (`randomtp.self`).

Operation:
1. Alice runs `/rtp`, arrives, and her position and health are read two seconds later.

Pass criteria:
- She stands at the center of the block (x and z end in .5).
- She has her full health (no suffocation damage).

Notes:
Skipped: see "Undecided behaviour".

Covers:
- CB-014

## Undecided behaviour (skipped scenarios)

These scenarios (BT-013 to BT-018) are written with the behaviour considered correct and skipped (`skip` in the scenario): they are reported as SKIPPED, are not counted, and run with `paper-e2e run --only <id>` or `--include-skipped`. Each fails today, as described. The owner decides: fix the plugin, change the expectation, or delete the scenario and its plan item.

### BT-013: A client with another language gets English text

- Expected: a client whose language is not translated (here `fr_FR`) reads the English text.
- Observed: it receives the raw keys (`randomtp.generating-random-location`, `randomtp.countdown` x5, `randomtp.teleported`). Run evidence: BT-013 with `--include-skipped`, `lee=["randomtp.generating-random-location","randomtp.countdown",...]`. Cause: `BuiltinTranslations.java:17-18` registers only `Locale.ENGLISH` and `Locale.JAPAN` and sets no default locale on the `TranslationStore`.
- Why undecided: players with any other client language (de, fr, zh, ko, ...) cannot read any message.
- Suggested fix: `registry.defaultLocale(Locale.ENGLISH)` (verified on a scratch copy: BT-013 passes). Decision question: is English the intended default? Then un-skip.

### BT-014: The destination is inside a border that is not centered at the origin

- Expected: the player arrives inside the world border.
- Observed: border size 20 centered at (1000, 1000): arrival at (-3, -60, 9), 1000 blocks outside it (an earlier exploration run killed a non-spectator bot by border damage). `LocationGenerator.java:24-27` uses only `getSize()`.
- Suggested fix: add `getCenter()` to the picked x and z (verified on a scratch copy: BT-014 passes). Question: are non-origin borders supported?

### BT-015: Two `/rtp` sent at once start one teleport

- Expected: the second command is answered "You are already teleporting."
- Observed: two searches, two countdowns (doubled messages) and two "Random teleported!". The guard is added in the `CountdownTask` constructor, after the async search (`RandomTPPlugin.java:122,127`). A race: only hit when the second command arrives before the search ends (always, in this flat world).
- Suggested fix: mark the player as teleporting in `onCommand`, before scheduling the search, and clear it when the search fails.

### BT-016: A cancelled countdown does not release the guard of the next one

- Expected: after a move cancellation and an immediate restart, a further `/rtp` is refused.
- Observed: the cancelled task's pending tick still runs `PLAYERS.remove(uuid)` (`CountdownTask.java:51`), removing the new countdown's guard; the third `/rtp` 1.2 s later starts a second, interleaved countdown (two arrivals possible).
- Suggested fix: in the `cancelled` branch of `run()` do not touch the guard (`finishTask()` already removed it when the move cancelled), or key the guard by task instance.

### BT-017: A border smaller than two blocks gives a normal answer

- Expected: a normal answer (no safe location, or a teleport), no exception.
- Observed: `Random#nextInt(0)` throws `IllegalArgumentException: bound must be positive` in the async task (`LocationGenerator.java:24-27`); the player gets "Searching..." and nothing more. Low severity (border size 1).
- Suggested fix: `Math.max(1, radius)` (verified on a scratch copy: BT-017 passes). Question: is a border below 2 blocks worth handling?

### BT-018: The player arrives in the middle of a block and not inside a wall

- Expected: arrival at `(x + 0.5, y, z + 0.5)`, a place where the 0.6-wide body fits.
- Observed: arrival at the integer corner `(0, -60, 0)`; with stone beside the corner the player's health is 19.8 after 2 s (suffocation damage, softened by the Resistance IV the plugin gives). `LocationGenerator.java:39` builds `new Location(world, x, y, z)` and `isLocationSafe` checks only the column `(x, z)`. The rotation is also reset to 0/0.
- Suggested fix: `new Location(world, x + 0.5, y, z + 0.5)` (verified on a scratch copy: BT-018 passes; optionally check the neighbouring columns too). Question: is the corner intended?

## Not automated

- Cooldown expiry and the cleanup of the cooldown map: the cooldown is 300 s.
- The End and real terrain (oceans, caves, trees, snow, biomes): the E2E world is flat and the choice is random; the rules are shown on the pinned column instead.
- Folia thread safety: the helper plugin is Paper-only; the plugin reads player state from the async scheduler.
- Rendering of the sound and particle on a real client.
- Quit, death or a same-world teleport during the countdown: no handler exists. Exploration showed that death does not cancel (the respawned player is teleported), a quit and rejoin leaves "already teleporting" until the old countdown ends, and the old player handle ends the teleport without a cooldown; these are consequences of the missing handlers, not asserted.
- A second `/rtp` in the short window between the last countdown tick and the arrival (not deterministic).
- Fence, wall and glass-pane floors (passable by `isSolid`): same family as BT-018.
- Disabling the plugin during a countdown.

## Known limitations / accepted

- Operators have `randomtp.self` and `randomtp.bypass-cooldown` through Bukkit's default for undeclared permissions. They never wait. `BT-002` records it.
- Plants, snow layers and other non-solid blocks on top of a column make an attempt unsafe; in real terrain this is why there are 30 attempts.

## Maintenance Rules

Update this file when:

- A Core Behavior is added, removed, or changed.
- A skipped scenario is decided: remove its skip, change its expectation, or delete the scenario and its plan item.
- A new regression is discovered, or a baseline test proves unstable or redundant.
