import { scenario } from "@okocraft/paper-e2e";
import { ARRIVAL_TIMEOUT_MS, SELF, hasArrived, positionOf, texts } from "./support.ts";

/** The border the destination must be inside: centerd away from the origin, size 20, so x and z in [990, 1010]. */
const CENTER = 1_000;
const BORDER_SIZE = 20;

export default scenario({
  id: "BT-014",
  title: "The destination is inside a border that is not centerd at the origin",
  skip: "Owner: LocationGenerator takes the range from the border size only (LocationGenerator.java:24-27) and ignores its center, so with the border centerd at (1000, 1000) the player is sent around the origin, outside the border. Bug, or are such borders unsupported?",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await env.permission("Alice", SELF, "true");
    await env.setWorldBorder({ size: BORDER_SIZE, center: [CENTER, CENTER] });
    // A spectator takes no border damage, so the position can be read where the plugin put her.
    env.spectate("Alice");
    await env.act(() => alice.chat("/rtp"), {
      until: () => hasArrived(alice),
      timeoutMs: ARRIVAL_TIMEOUT_MS,
    });
    const at = await positionOf(env, "Alice");
    t.check({
      key: "inside-the-border",
      title: "Alice arrives inside the world border",
      observed: { alice: texts(alice), arrival: at, center: CENTER, size: BORDER_SIZE },
      expect: {
        "she arrives inside the border on x": Math.abs(at.x - CENTER) <= BORDER_SIZE / 2,
        "she arrives inside the border on z": Math.abs(at.z - CENTER) <= BORDER_SIZE / 2,
      },
    });
  },
});
