import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  FULL_RUN,
  NOT_FOUND_RUN,
  PINNED_DESTINATION,
  SELF,
  hasArrived,
  isBlock,
  pinDestination,
  positionOf,
  searchOnce,
  texts,
} from "./support.ts";

/** The flat world's grass surface; the column the plugin is pinned to is (0, y, 0). */
const FLOOR_Y = -61;

export default scenario({
  id: "BT-004",
  title: "Unsafe floors are never chosen",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    // Alice has no bypass: a cooldown wrongly started by a refusal would show in the last step.
    await env.permission("Alice", SELF, "true");
    await pinDestination(env);
    const start = await positionOf(env, "Alice");

    const floorIs = (block: string) => isBlock(env, 0, FLOOR_Y, 0, block);

    await t.step("The floor of the column is water, lava, and grass under a plant", async () => {
      await env.setBlock(0, FLOOR_Y, 0, "minecraft:water");
      const water = {
        told: await searchOnce(env, alice),
        inPlace: await floorIs("minecraft:water"),
      };
      await env.setBlock(0, FLOOR_Y, 0, "minecraft:lava");
      const lava = { told: await searchOnce(env, alice), inPlace: await floorIs("minecraft:lava") };
      await env.setBlock(0, FLOOR_Y, 0, "minecraft:grass_block");
      await env.setBlock(0, FLOOR_Y + 1, 0, "minecraft:short_grass");
      const plant = {
        told: await searchOnce(env, alice),
        inPlace: await isBlock(env, 0, FLOOR_Y + 1, 0, "minecraft:short_grass"),
      };
      t.check({
        key: "non-solid-floors-refused",
        title: "Water, lava and a plant on top of the column are refused with 'no safe location'",
        observed: { water, lava, plant },
        expect: {
          "the floors were in place during the attempts":
            water.inPlace && lava.inPlace && plant.inPlace,
          "water: Alice is told no safe location was found and nothing else":
            water.told.join("|") === NOT_FOUND_RUN.join("|"),
          "lava: Alice is told no safe location was found and nothing else":
            lava.told.join("|") === NOT_FOUND_RUN.join("|"),
          "plant: Alice is told no safe location was found and nothing else":
            plant.told.join("|") === NOT_FOUND_RUN.join("|"),
        },
      });
    });

    await t.step(
      "The floor is a magma block, a campfire, a soul campfire and a cactus",
      async () => {
        await env.setBlock(0, FLOOR_Y + 1, 0, "minecraft:air");
        await env.setBlock(0, FLOOR_Y, 0, "minecraft:magma_block");
        const magma = {
          told: await searchOnce(env, alice),
          inPlace: await floorIs("minecraft:magma_block"),
        };
        await env.setBlock(0, FLOOR_Y, 0, "minecraft:campfire");
        const campfire = {
          told: await searchOnce(env, alice),
          inPlace: await floorIs("minecraft:campfire"),
        };
        await env.setBlock(0, FLOOR_Y, 0, "minecraft:soul_campfire");
        const soulCampfire = {
          told: await searchOnce(env, alice),
          inPlace: await floorIs("minecraft:soul_campfire"),
        };
        // A cactus survives only on sand and with air around it.
        await env.fill([-1, FLOOR_Y, -1], [1, FLOOR_Y, 1], "minecraft:air");
        await env.setBlock(0, FLOOR_Y - 1, 0, "minecraft:sand");
        await env.setBlock(0, FLOOR_Y, 0, "minecraft:cactus");
        const cactus = {
          told: await searchOnce(env, alice),
          inPlace: await floorIs("minecraft:cactus"),
        };
        t.check({
          key: "harmful-solid-floors-refused",
          title:
            "A magma block, a campfire, a soul campfire and a cactus are refused with 'no safe location'",
          observed: { magma, campfire, soulCampfire, cactus },
          expect: {
            "the floors were in place during the attempts":
              magma.inPlace && campfire.inPlace && soulCampfire.inPlace && cactus.inPlace,
            "magma block: told no safe location": magma.told.join("|") === NOT_FOUND_RUN.join("|"),
            "campfire and soul campfire: told no safe location":
              campfire.told.join("|") === NOT_FOUND_RUN.join("|") &&
              soulCampfire.told.join("|") === NOT_FOUND_RUN.join("|"),
            "cactus: told no safe location": cactus.told.join("|") === NOT_FOUND_RUN.join("|"),
          },
        });
      },
    );

    await t.step("The column is plain grass again and Alice runs /rtp", async () => {
      await env.fill([-1, FLOOR_Y, -1], [1, FLOOR_Y, 1], "minecraft:grass_block");
      await env.setBlock(0, FLOOR_Y - 1, 0, "minecraft:dirt");
      await env.act(() => alice.chat("/rtp"), {
        until: () => hasArrived(alice),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      const end = await positionOf(env, "Alice");
      t.check({
        key: "arrives-after-refusals",
        title: "Alice is then teleported, with no cooldown or guard left behind by the refusals",
        observed: { alice: texts(alice), start, end },
        expect: {
          "she is told the whole run and nothing about a cooldown or a running teleport":
            texts(alice).join("|") === FULL_RUN.join("|"),
          "she stood at her starting place until now":
            start.x !== PINNED_DESTINATION.x || start.z !== PINNED_DESTINATION.z,
          "she arrives in the column":
            end.x === PINNED_DESTINATION.x &&
            end.y === PINNED_DESTINATION.y &&
            end.z === PINNED_DESTINATION.z,
        },
      });
    });
  },
});
