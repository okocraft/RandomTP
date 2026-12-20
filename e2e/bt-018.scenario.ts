import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  SEARCH_TIMEOUT_MS,
  SELF,
  WAITING_SPOT,
  hasArrived,
  pinDestination,
  positionOf,
} from "./support.ts";

const FULL_HEALTH = 20;

/** Wall damage is dealt every tick; two seconds are forty ticks. */
const WALL_DAMAGE_MS = 2_000;

export default scenario({
  id: "BT-018",
  title: "The player arrives in the middle of a block and not inside a wall",
  skip: "Owner: the destination is the integer corner (x, y, z) of four blocks (LocationGenerator.java:39), not the block center, and only the column (x, z) is checked, so a solid block next to the corner is inside the player's 0.6-wide body: observed 19.8 health (Resistance IV hides most of it) after arriving. Bug, or intended?",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await pinDestination(env);
    await env.permission("Alice", SELF, "true");
    await env.teleport("Alice", WAITING_SPOT.x, WAITING_SPOT.y, WAITING_SPOT.z);
    // Stone beside the destination column (0, y, 0), at foot and head height, on the three sides of its corner.
    await env.fill([-1, -60, -1], [-1, -59, 0], "minecraft:stone");
    await env.fill([0, -60, -1], [0, -59, -1], "minecraft:stone");
    await env.act(() => alice.chat("/rtp"), {
      until: () => hasArrived(alice),
      timeoutMs: ARRIVAL_TIMEOUT_MS,
    });
    await t.pause(
      WALL_DAMAGE_MS,
      "suffocation damage is dealt every tick; let several dozen ticks pass",
    );
    const at = await positionOf(env, "Alice");
    const health = await env.server.runUntil(
      "minecraft:data get entity Alice Health",
      /entity data/,
      SEARCH_TIMEOUT_MS,
    );
    const value = Number(/data: ([\d.]+)f/.exec(health.join("\n"))?.[1]);
    t.check({
      key: "centered-and-unhurt",
      title: "Alice stands in the middle of the destination block and has taken no wall damage",
      observed: { arrival: at, health },
      expect: {
        "she stands in the middle of the block (x and z end in .5)":
          at.x % 1 === 0.5 && at.z % 1 === 0.5,
        "she has her full health": value === FULL_HEALTH,
      },
    });
  },
});
