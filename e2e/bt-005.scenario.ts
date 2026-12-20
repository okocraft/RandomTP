import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  BYPASS,
  FULL_RUN,
  NETHER,
  NOT_FOUND_RUN,
  SELF,
  hasArrived,
  pinDestination,
  positionOf,
  searchOnce,
  texts,
} from "./support.ts";

/**
 * The plugin scans y from 32 up to (excluding) 100 in the Nether and takes the first y whose floor (y-1) is safe:
 * the floors that can be used are y=31 to y=98, and a floor at y gives a destination at y+1.
 */
const LOWEST_USABLE_FLOOR_Y = 31;
const HIGHEST_USABLE_FLOOR_Y = 98;
const FLOOR_JUST_BELOW_Y = 30;
const FLOOR_JUST_ABOVE_Y = 99;
const FLOOR_ABOVE_CEILING_LIMIT_Y = 105;
const FLOOR_IN_LAVA_SEA_Y = 20;

/** Two floors of one column, to see which one the plugin takes. */
const LOWER_FLOOR_Y = 40;
const UPPER_FLOOR_Y = 64;

/** Whether an arrival is in the Nether's pinned column. */
const inNether = (a: { at: { world: string; x: number; z: number } }) =>
  a.at.world === NETHER && a.at.x === 0.5 && a.at.z === 0.5;

/** A platform for Alice to stand on, away from the destination column (the Nether has no ground by itself here). */
const PLATFORM = { x: 7, y: 61, z: 7 } as const;

export default scenario({
  id: "BT-005",
  title: "In the Nether the lowest safe floor between y=32 and y=99 is used",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await env.permission("Alice", SELF, "true");
    await env.permission("Alice", BYPASS, "true");
    // The overworld border stays at its default (huge): a destination near (0, 0) can only come from the Nether's own border.
    await pinDestination(env, NETHER);
    await env.forceload([-16, -16], [15, 15], { world: NETHER });
    await env.fill([5, 60, 5], [9, 60, 9], "minecraft:stone", { world: NETHER });
    await env.teleport("Alice", PLATFORM.x, PLATFORM.y, PLATFORM.z, { world: NETHER });

    /** Clears the column (0, y, 0) of the Nether and its neighbours (natural terrain would be inside the player's body) and puts a floor block at each given height. */
    const floors = async (...floorsAt: [number, string][]) => {
      await env.fill([-2, 0, -2], [2, 127, 2], "minecraft:air", { world: NETHER });
      for (const [y, block] of floorsAt) {
        await env.setBlock(0, y, 0, block, { world: NETHER });
      }
    };
    const refused = async (y: number) => {
      await floors([y, "minecraft:netherrack"]);
      return (await searchOnce(env, alice)).join("|") === NOT_FOUND_RUN.join("|");
    };
    const arrival = async (...floorsAt: [number, string][]) => {
      await floors(...floorsAt);
      await env.act(() => alice.chat("/rtp"), {
        until: () => hasArrived(alice),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      return { told: texts(alice), at: await positionOf(env, "Alice") };
    };

    await t.step("The only floor is outside the scanned heights", async () => {
      const aboveTheCeilingLimit = await refused(FLOOR_ABOVE_CEILING_LIMIT_Y);
      const justAboveTheScan = await refused(FLOOR_JUST_ABOVE_Y);
      const justBelowTheScan = await refused(FLOOR_JUST_BELOW_Y);
      const inTheLavaSea = await refused(FLOOR_IN_LAVA_SEA_Y);
      t.check({
        key: "floors-outside-the-scan-refused",
        title:
          "Floors at y=105, 99, 30 and 20 are not used: Alice is told no safe location was found",
        observed: { aboveTheCeilingLimit, justAboveTheScan, justBelowTheScan, inTheLavaSea },
        expect: {
          "y=105 (above the ceiling limit) is refused": aboveTheCeilingLimit,
          "y=99 (the first floor above the scan) is refused": justAboveTheScan,
          "y=30 (the first floor below the scan) is refused": justBelowTheScan,
          "y=20 (in the lava sea) is refused": inTheLavaSea,
        },
      });
    });

    await t.step("The column has floors inside the scanned heights", async () => {
      const lowest = await arrival([LOWEST_USABLE_FLOOR_Y, "minecraft:netherrack"]);
      const highest = await arrival([HIGHEST_USABLE_FLOOR_Y, "minecraft:netherrack"]);
      const lowerFirst = await arrival(
        [LOWER_FLOOR_Y, "minecraft:netherrack"],
        [UPPER_FLOOR_Y, "minecraft:netherrack"],
      );
      const skipsUnsafe = await arrival(
        [LOWER_FLOOR_Y, "minecraft:magma_block"],
        [UPPER_FLOOR_Y, "minecraft:netherrack"],
      );
      t.check({
        key: "floors-inside-the-scan-used",
        title: "Alice arrives one block above the lowest safe floor between y=31 and y=98",
        observed: { lowest, highest, lowerFirst, skipsUnsafe },
        expect: {
          "a floor at y=31 gives y=32, in the Nether's column":
            inNether(lowest) && lowest.at.y === LOWEST_USABLE_FLOOR_Y + 1,
          "a floor at y=98 gives y=99":
            inNether(highest) && highest.at.y === HIGHEST_USABLE_FLOOR_Y + 1,
          "of two safe floors the lower one is used":
            inNether(lowerFirst) && lowerFirst.at.y === LOWER_FLOOR_Y + 1,
          "a magma block as the lower floor is skipped for the upper floor":
            inNether(skipsUnsafe) && skipsUnsafe.at.y === UPPER_FLOOR_Y + 1,
        },
      });
      t.check({
        key: "arrivals-are-complete-runs",
        title: "Alice's last /rtp was a whole run: search, countdown, arrival",
        observed: { told: texts(alice) },
        expect: {
          "Alice's last run was told in full": texts(alice).join("|") === FULL_RUN.join("|"),
        },
      });
    });
  },
});
