import { scenario, type TestBot } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  CANCELLED_BY_WORLD,
  FULL_RUN,
  NETHER,
  SEARCH_TIMEOUT_MS,
  SELF,
  countdown,
  hasArrived,
  hasText,
  pinDestination,
  positionOf,
  texts,
  WAITING_SPOT,
} from "./support.ts";

/** The plugin compares worlds once per countdown tick (one second), so the cancellation can take up to a second to show. */
const WORLD_CHECK_TIMEOUT_MS = 3_000;

/** Alice's place in the Nether: a floor block at (0, 69, 0) and nothing else in that column, so it is also her destination there. */
const NETHER_FLOOR_Y = 69;

/** The teleport follows the last tick by milliseconds; Bob arrives at the same moment, this is the margin. */
const ARRIVAL_MARGIN_MS = 1_500;

/** Alice entering the Nether announces an advancement to everybody; it is not the plugin's. */
const withoutAdvancements = (bot: TestBot) => texts(bot).filter((m) => !m.includes("advancement"));

export default scenario({
  id: "BT-008",
  title: "Changing world cancels the teleport",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const [alice, bob] = [env.bot("Alice"), env.bot("Bob")];
    await env.permission("Alice", SELF, "true");
    await env.permission("Bob", SELF, "true");
    await pinDestination(env);
    await pinDestination(env, NETHER);
    await env.forceload([-16, -16], [15, 15], { world: NETHER });
    await env.fill([-2, 0, -2], [2, 127, 2], "minecraft:air", { world: NETHER });
    await env.setBlock(0, NETHER_FLOOR_Y, 0, "minecraft:netherrack", { world: NETHER });
    await env.teleport("Alice", WAITING_SPOT.x, WAITING_SPOT.y, WAITING_SPOT.z);

    await t.step("Alice and Bob start /rtp; Alice is teleported to the Nether", async () => {
      await env.act(
        () => {
          alice.chat("/rtp");
          bob.chat("/rtp");
        },
        {
          until: () => hasText(alice, countdown(4)) && hasText(bob, countdown(4)),
          timeoutMs: SEARCH_TIMEOUT_MS,
        },
      );
      await env.teleport("Alice", 0, NETHER_FLOOR_Y + 1, 0, { world: NETHER });
      await env.waitUntil(() => hasText(alice, CANCELLED_BY_WORLD), WORLD_CHECK_TIMEOUT_MS);
      await env.waitUntil(() => hasArrived(bob), ARRIVAL_TIMEOUT_MS);
      t.check({
        key: "alice-cancelled",
        title:
          "Alice is told the teleport was cancelled due to world change; Bob, who stayed, arrives",
        observed: { alice: texts(alice), bob: texts(bob) },
        expect: {
          "Alice is told it was cancelled due to world change": hasText(alice, CANCELLED_BY_WORLD),
          "Bob is told the whole run": withoutAdvancements(bob).join("|") === FULL_RUN.join("|"),
        },
      });
      await t.checkAbsent({
        key: "alice-not-teleported",
        title: "Alice is not teleported after the cancellation and stays in the Nether",
        control: "alice-cancelled",
        window: {
          ms: ARRIVAL_MARGIN_MS,
          reason:
            "Bob, who started with her, has arrived; her teleport would follow within this margin",
        },
        observe: async () => ({ alice: texts(alice), at: await positionOf(env, "Alice") }),
        expect: (o) => ({
          "she received no arrival message": !o.alice.includes(FULL_RUN.at(-1) ?? ""),
          "she is in the Nether": o.at.world === NETHER,
        }),
      });
    });

    await t.step("Alice runs /rtp again in the Nether", async () => {
      await env.act(() => alice.chat("/rtp"), {
        until: () => hasArrived(alice),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      const at = await positionOf(env, "Alice");
      t.check({
        key: "restart-in-the-nether",
        title: "Alice's new /rtp runs at once and takes her to the Nether's column",
        observed: { alice: texts(alice), arrival: at },
        expect: {
          "she is told the whole run": texts(alice).join("|") === FULL_RUN.join("|"),
          "she arrives in the Nether, on the floor block":
            at.world === NETHER && at.x === 0.5 && at.y === NETHER_FLOOR_Y + 1 && at.z === 0.5,
        },
      });
    });
  },
});
