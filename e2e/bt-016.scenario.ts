import { scenario } from "@okocraft/paper-e2e";
import {
  ALREADY_TELEPORTING,
  ARRIVAL_TIMEOUT_MS,
  CANCELLED_BY_MOVE,
  SEARCHING,
  SEARCH_TIMEOUT_MS,
  SELF,
  WAITING_SPOT,
  count,
  countdown,
  hasArrived,
  hasText,
  moveBy,
  pinDestination,
  texts,
} from "./support.ts";

/** The cancelled task's pending tick runs within a second of the cancellation; this is past it, while the new countdown (5 s) still runs. */
const STALE_TICK_MS = 1_200;

export default scenario({
  id: "BT-016",
  title: "A cancelled countdown does not release the guard of the next one",
  skip: "Owner: after a cancelled countdown the old task's pending tick still runs and removes the player's guard (CountdownTask.java:51), which belongs to the new countdown when the player restarted at once, so a third /rtp starts a second countdown instead of 'already teleporting'. Bug, or acceptable?",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await pinDestination(env);
    await env.permission("Alice", SELF, "true");
    await env.teleport("Alice", WAITING_SPOT.x, WAITING_SPOT.y, WAITING_SPOT.z);
    await env.act(() => alice.chat("/rtp"), {
      until: () => hasText(alice, countdown(4)),
      timeoutMs: SEARCH_TIMEOUT_MS,
    });
    await moveBy(env, alice, "Alice", { x: 1 });
    await env.waitUntil(() => hasText(alice, CANCELLED_BY_MOVE), SEARCH_TIMEOUT_MS);
    alice.chat("/rtp");
    await env.waitUntil(() => count(alice, SEARCHING) === 2, SEARCH_TIMEOUT_MS);
    await t.pause(
      STALE_TICK_MS,
      "let the cancelled task's pending tick run while the new countdown is still counting",
    );
    alice.chat("/rtp");
    await env.waitUntil(() => hasArrived(alice), ARRIVAL_TIMEOUT_MS);
    await env.settle();
    t.check({
      key: "guard-kept",
      title:
        "Alice's third /rtp is refused as 'already teleporting' and only one new countdown runs",
      observed: { alice: texts(alice) },
      expect: {
        "the third command is refused once": count(alice, ALREADY_TELEPORTING) === 1,
        "two countdowns ran in all: the cancelled one and the new one":
          count(alice, countdown(5)) === 2,
      },
    });
  },
});
