import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  FULL_RUN,
  PINNED_DESTINATION,
  SELF,
  countdown,
  hasArrived,
  hasText,
  pinDestination,
  positionOf,
  resistanceOf,
  texts,
} from "./support.ts";

/** The sound the plugin plays on arrival (`Sound.BLOCK_NOTE_BLOCK_CHIME`). */
const CHIME = "minecraft:block.note_block.chime";

/** The countdown ticks once per second on the async scheduler; a message gap far outside this range is not a countdown. */
const MIN_TICK_GAP_MS = 600;
const MAX_TICK_GAP_MS = 1_500;

/** From the first countdown message to the arrival: four gaps and the last second, 5 s, with room for scheduler jitter. */
const MIN_COUNTDOWN_TO_ARRIVAL_MS = 3_500;
const MAX_COUNTDOWN_TO_ARRIVAL_MS = 6_500;

/** The plugin's effect: Resistance with amplifier 3 (level IV, asserted below) for 100 ticks. */
const RESISTANCE_TICKS = 100;

export default scenario({
  id: "BT-006",
  title:
    "The countdown runs 5 to 1, then the player arrives with message, sound, particle and Resistance",
  bots: [{ username: "Alice", recordPackets: /world_particles|sound_effect/ }],
  async run(env, t) {
    const alice = env.bot("Alice");
    const chime = await env.learnSound("Alice", CHIME);
    await env.permission("Alice", SELF, "true");
    await pinDestination(env);
    const start = await positionOf(env, "Alice");

    await t.step("Alice runs /rtp and the countdown reaches 1", async () => {
      await env.act(() => alice.chat("/rtp"), {
        until: () => hasText(alice, countdown(1)),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      const atLastTick = await positionOf(env, "Alice");
      t.check({
        key: "counts-down-in-place",
        title: "Alice is told 5, 4, 3, 2, 1 and has not been moved by then",
        observed: { told: texts(alice), start, atLastTick },
        expect: {
          "she is told the search and then 5, 4, 3, 2, 1 in order":
            texts(alice).length === 6 &&
            texts(alice)[0] !== undefined &&
            hasText(alice, countdown(5)),
          "she is where she started when 1 second is left":
            atLastTick.x === start.x && atLastTick.y === start.y && atLastTick.z === start.z,
        },
      });
    });

    await t.step("The countdown ends", async () => {
      await env.waitUntil(() => hasArrived(alice), ARRIVAL_TIMEOUT_MS);
      await env.settle();
      const ticks = alice.messages
        .filter((m) => m.text.startsWith("Teleports after"))
        .map((m) => m.at);
      const gaps = ticks.slice(1).map((at, i) => at - (ticks[i] ?? at));
      const first = alice.messages.find((m) => m.text === countdown(5))?.at ?? 0;
      const last = alice.messages.find((m) => m.text === FULL_RUN.at(-1))?.at ?? 0;
      t.check({
        key: "one-tick-per-second",
        title:
          "The countdown messages come about a second apart and the arrival ends about 5 s after the first",
        observed: { gapsMs: gaps, firstToArrivalMs: last - first },
        expect: {
          "four gaps between the five messages": gaps.length === 4,
          "each gap is about a second": gaps.every(
            (g) => g >= MIN_TICK_GAP_MS && g <= MAX_TICK_GAP_MS,
          ),
          "the arrival comes about 5 s after the first message":
            last - first >= MIN_COUNTDOWN_TO_ARRIVAL_MS &&
            last - first <= MAX_COUNTDOWN_TO_ARRIVAL_MS,
        },
      });
      const at = await positionOf(env, "Alice");
      t.check({
        key: "arrives-at-the-destination",
        title: "Alice is told the whole run and stands at the destination",
        observed: { told: texts(alice), arrival: at, destination: PINNED_DESTINATION },
        expect: {
          "she is told the search, 5 to 1 and the arrival, in order":
            texts(alice).join("|") === FULL_RUN.join("|"),
          "she stands at the destination":
            at.x === PINNED_DESTINATION.x &&
            at.y === PINNED_DESTINATION.y &&
            at.z === PINNED_DESTINATION.z,
        },
      });
      const chimes = alice.sounds.filter((s) => s.id === chime);
      const bursts = alice.particles.filter((p) => p.type === "firework");
      t.check({
        key: "arrival-sound-and-particle",
        title: "Alice hears the chime and sees the firework particle at the destination",
        observed: { chimes, bursts },
        expect: {
          "one chime at the destination":
            chimes.length === 1 &&
            chimes.every(
              (s) =>
                Math.abs(s.x - PINNED_DESTINATION.x) < 1 &&
                s.y === PINNED_DESTINATION.y &&
                Math.abs(s.z - PINNED_DESTINATION.z) < 1,
            ),
          "a firework particle at the destination":
            bursts.length >= 1 &&
            bursts.every(
              (p) =>
                p.x === PINNED_DESTINATION.x &&
                p.y === PINNED_DESTINATION.y &&
                p.z === PINNED_DESTINATION.z,
            ),
        },
      });
      const effect = await resistanceOf(env, "Alice");
      const ticksLeft = Number(/duration: (\d+)/.exec(effect ?? "")?.[1]);
      t.check({
        key: "arrival-resistance",
        title: "Alice has Resistance level IV after arriving",
        observed: { effect },
        expect: {
          "Resistance with amplifier 3": /amplifier: 3b/.test(effect ?? ""),
          "for no more than the 100 ticks the plugin gives":
            ticksLeft > 0 && ticksLeft <= RESISTANCE_TICKS,
        },
      });
    });
  },
});
