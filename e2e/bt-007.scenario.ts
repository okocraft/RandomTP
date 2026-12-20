import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  CANCELLED_BY_MOVE,
  FULL_RUN,
  SEARCH_TIMEOUT_MS,
  SELF,
  countdown,
  hasArrived,
  hasText,
  moveBy,
  pinDestination,
  positionOf,
  texts,
} from "./support.ts";

/** The event another plugin cancels, and the helper plugin's marker for a cancelled call. */
const MOVE_EVENT = "org.bukkit.event.player.PlayerMoveEvent";
const CANCELLED = "E2E CANCELLED";

/** Where each bot waits: block centers (x.5), so a 0.3 block step stays in one rounded cell. */
const SPOTS = {
  Alice: { x: 10, z: 10 },
  Bob: { x: 12, z: 10 },
  Carol: { x: 14, z: 10 },
  Dave: { x: 16, z: 10 },
} as const;

/** A step that changes no rounded coordinate, and one that changes one. */
const SUB_BLOCK_STEP = 0.3;

/** The teleport follows the last tick by milliseconds; the control arrives at the same moment, this is the margin. */
const ARRIVAL_MARGIN_MS = 1_500;

export default scenario({
  id: "BT-007",
  title: "Moving a block cancels the teleport; turning the head or another player's move does not",
  bots: ["Alice", "Bob", "Carol", "Dave"],
  async run(env, t) {
    const [alice, bob, carol, dave] = [
      env.bot("Alice"),
      env.bot("Bob"),
      env.bot("Carol"),
      env.bot("Dave"),
    ];
    await pinDestination(env);
    await env.listen(MOVE_EVENT);
    for (const [name, spot] of Object.entries(SPOTS)) {
      await env.permission(name, SELF, "true");
      await env.teleport(name, spot.x, -60, spot.z);
    }

    await t.step(
      "All start /rtp; Alice moves a block, Bob turns his head, Carol steps 0.3",
      async () => {
        await env.act(
          () => {
            alice.chat("/rtp");
            bob.chat("/rtp");
            carol.chat("/rtp");
          },
          {
            until: () => [alice, bob, carol].every((bot) => hasText(bot, countdown(4))),
            timeoutMs: SEARCH_TIMEOUT_MS,
          },
        );
        const moveMark = env.server.mark();
        const aliceBefore = await moveBy(env, alice, "Alice", { x: 1 });
        await bob.lookAt(0, -60, 0);
        await moveBy(env, carol, "Carol", { x: SUB_BLOCK_STEP });
        await env.waitUntil(
          () => hasText(alice, CANCELLED_BY_MOVE) && hasArrived(bob) && hasArrived(carol),
          ARRIVAL_TIMEOUT_MS,
        );
        const aliceAfter = await positionOf(env, "Alice");
        const moved = (name: string) =>
          env.events(moveMark, "PlayerMoveEvent").filter((e) => e.player === name).length;
        t.check({
          key: "bob-and-carol-arrive",
          title:
            "Bob (turned his head) and Carol (stepped inside one block) are teleported although Alice moved",
          observed: {
            bob: texts(bob),
            carol: texts(carol),
            moveEvents: { Bob: moved("Bob"), Carol: moved("Carol") },
          },
          expect: {
            "the server saw move events of both, so they did turn or step and were not cancelled for it":
              moved("Bob") > 0 && moved("Carol") > 0,
            "Bob is told the whole run": texts(bob).join("|") === FULL_RUN.join("|"),
            "Carol is told the whole run": texts(carol).join("|") === FULL_RUN.join("|"),
          },
        });
        t.check({
          key: "alice-cancelled",
          title:
            "Alice is told the teleport was cancelled due to movement, and stays where she moved",
          observed: { alice: texts(alice), aliceBefore, aliceAfter },
          expect: {
            "she is told it was cancelled due to movement": hasText(alice, CANCELLED_BY_MOVE),
            "the server has her one block further":
              aliceAfter.x === aliceBefore.x + 1 && aliceAfter.z === aliceBefore.z,
          },
        });
        await t.checkAbsent({
          key: "alice-not-teleported",
          title: "Alice is not teleported when her countdown would have ended",
          control: "bob-and-carol-arrive",
          window: {
            ms: ARRIVAL_MARGIN_MS,
            reason:
              "Bob and Carol, who started with her, have arrived; her teleport would follow within this margin",
          },
          observe: async () => ({ alice: texts(alice), at: await positionOf(env, "Alice") }),
          expect: (o) => ({
            "she received no arrival message": !o.alice.includes(FULL_RUN.at(-1) ?? ""),
            "she is still where she moved": o.at.x === aliceAfter.x && o.at.z === aliceAfter.z,
          }),
        });
      },
    );

    await t.step(
      "Another plugin cancels every move; Alice starts again and Dave moves a block",
      async () => {
        await env.helper(`e2ecancel ${MOVE_EVENT}`);
        const mark = env.server.mark();
        await env.act(
          () => {
            alice.chat("/rtp");
            dave.chat("/rtp");
          },
          { until: () => hasText(dave, countdown(4)), timeoutMs: SEARCH_TIMEOUT_MS },
        );
        await moveBy(env, dave, "Dave", { x: 1 });
        await env.waitUntil(() => hasArrived(alice) && hasArrived(dave), ARRIVAL_TIMEOUT_MS);
        const cancelledMoves = env.server.since(mark).filter((l) => l.includes(CANCELLED)).length;
        t.check({
          key: "restart-and-ignored-cancelled-move",
          title:
            "Alice's new /rtp runs at once; Dave's move cancelled by another plugin does not cancel his teleport",
          observed: { alice: texts(alice), dave: texts(dave), cancelledMoves },
          expect: {
            "Alice, restarting after the cancellation, is told the whole run":
              texts(alice).join("|") === FULL_RUN.join("|"),
            "another plugin cancelled Dave's move": cancelledMoves > 0,
            "Dave is told the whole run": texts(dave).join("|") === FULL_RUN.join("|"),
          },
        });
      },
    );
  },
});
