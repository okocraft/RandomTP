import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  BYPASS,
  SELF,
  hasArrived,
  isBlock,
  pinDestination,
  WAITING_SPOT,
  positionOf,
} from "./support.ts";

/** The border size and what the plugin derives from it: radius 3, so each coordinate is `±nextInt(3)`, within [-2, 2]. */
const BORDER_SIZE = 6;
const MAX_COORDINATE = 2;

/** Rounds of three simultaneous /rtp: nine destinations from a range of 25 columns. */
const ROUNDS = 3;

/** A column three blocks high, built on the flat world's surface (grass at y=-61). */
const PILLAR_BOTTOM_Y = -60;
const PILLAR_TOP_Y = -58;

const NAMES = ["Alice", "Bob", "Carol"];

export default scenario({
  id: "BT-003",
  title: "The destination is inside the border range and on top of the highest block",
  bots: NAMES,
  async run(env, t) {
    const [alice, bob, carol] = [env.bot("Alice"), env.bot("Bob"), env.bot("Carol")];
    for (const name of NAMES) {
      await env.permission(name, SELF, "true");
      await env.permission(name, BYPASS, "true");
    }
    await env.setWorldBorder({ size: BORDER_SIZE });

    await t.step("The three run /rtp together, three times", async () => {
      const arrivals: {
        name: string;
        x: number;
        y: number;
        z: number;
        floor: boolean;
        space: boolean;
      }[] = [];
      for (let round = 0; round < ROUNDS; round++) {
        await env.act(
          () => {
            alice.chat("/rtp");
            bob.chat("/rtp");
            carol.chat("/rtp");
          },
          {
            until: () => hasArrived(alice) && hasArrived(bob) && hasArrived(carol),
            timeoutMs: ARRIVAL_TIMEOUT_MS,
          },
        );
        for (const name of NAMES) {
          const at = await positionOf(env, name);
          arrivals.push({
            name,
            x: at.x,
            y: at.y,
            z: at.z,
            floor: await isBlock(env, at.x, at.y - 1, at.z, "minecraft:grass_block"),
            space:
              (await isBlock(env, at.x, at.y, at.z, "minecraft:air")) &&
              (await isBlock(env, at.x, at.y + 1, at.z, "minecraft:air")),
          });
        }
      }
      t.check({
        key: "inside-range",
        title: "All nine arrivals are on the border range of the world and on the surface",
        observed: { borderSize: BORDER_SIZE, arrivals },
        expect: {
          "all nine arrivals were read (three rounds of three)":
            arrivals.length === ROUNDS * NAMES.length,
          "every x and z is within the plugin's range for the border": arrivals.every(
            (a) =>
              Math.abs(Math.floor(a.x)) <= MAX_COORDINATE &&
              Math.abs(Math.floor(a.z)) <= MAX_COORDINATE,
          ),
          "every player stands on the grass with free space above": arrivals.every(
            (a) => a.y === -60 && a.floor && a.space,
          ),
        },
      });
    });

    await t.step("A stone pillar stands in the only column the plugin can choose", async () => {
      await pinDestination(env);
      for (const name of NAMES) {
        await env.teleport(name, WAITING_SPOT.x, WAITING_SPOT.y, WAITING_SPOT.z);
      }
      await env.fill([0, PILLAR_BOTTOM_Y, 0], [0, PILLAR_TOP_Y, 0], "minecraft:stone");
      await env.act(() => alice.chat("/rtp"), {
        until: () => hasArrived(alice),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      const at = await positionOf(env, "Alice");
      t.check({
        key: "on-top-of-the-highest-block",
        title: "Alice arrives on top of the pillar, not inside it",
        observed: { arrival: at, pillarTopY: PILLAR_TOP_Y },
        expect: {
          "she is in the pillar's column": at.x === 0.5 && at.z === 0.5,
          "she stands one block above the top of the pillar": at.y === PILLAR_TOP_Y + 1,
        },
      });
    });
  },
});
