import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  FULL_RUN,
  SELF,
  VETOED_RUN,
  hasArrived,
  pinDestination,
  positionOf,
  resistanceOf,
  texts,
  WAITING_SPOT,
} from "./support.ts";

/** The event another plugin cancels, and the helper plugin's marker for a cancelled call. */
const TELEPORT_EVENT = "org.bukkit.event.player.PlayerTeleportEvent";
const CANCELLED = "E2E CANCELLED";

/** Several ticks (a tick is 50 ms) after the veto: the arrival effect would have been applied by then. */
const EFFECT_WINDOW_MS = 500;

export default scenario({
  id: "BT-011",
  title: "A teleport cancelled by another plugin ends with a message and no cooldown",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const [alice, bob] = [env.bot("Alice"), env.bot("Bob")];
    await pinDestination(env);
    await env.permission("Alice", SELF, "true");
    await env.permission("Bob", SELF, "true");
    await env.teleport("Alice", WAITING_SPOT.x, WAITING_SPOT.y, WAITING_SPOT.z);

    await t.step("Bob runs /rtp while nothing cancels", async () => {
      await env.act(() => bob.chat("/rtp"), {
        until: () => hasArrived(bob),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      const effect = await resistanceOf(env, "Bob");
      t.check({
        key: "bob-arrives",
        title: "Bob arrives and gets the arrival effect",
        observed: { bob: texts(bob), effect },
        expect: {
          "Bob is told the whole run": texts(bob).join("|") === FULL_RUN.join("|"),
          "Bob has Resistance": effect !== null,
        },
      });
    });

    await t.step("Another plugin cancels every teleport; Alice runs /rtp twice", async () => {
      await env.helper(`e2ecancel ${TELEPORT_EVENT}`);
      const mark = env.server.mark();
      const before = await positionOf(env, "Alice");
      await env.act(() => alice.chat("/rtp"), {
        until: () => texts(alice).includes(VETOED_RUN.at(-1) ?? ""),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      const first = texts(alice);
      t.check({
        key: "veto-reported",
        title: "Alice is told something prevented the teleportation, and nothing of an arrival",
        observed: {
          first,
          before,
          vetoedCalls: env.server.since(mark).filter((l) => l.includes(CANCELLED)).length,
        },
        expect: {
          "another plugin cancelled the teleport": env.server
            .since(mark)
            .some((l) => l.includes(CANCELLED)),
          "she is told the run and then that something prevented the teleportation":
            first.join("|") === VETOED_RUN.join("|"),
        },
      });
      await t.checkAbsent({
        key: "no-arrival-effect",
        title: "Alice gets no Resistance and is not moved by the cancelled teleport",
        control: "bob-arrives",
        window: {
          ms: EFFECT_WINDOW_MS,
          reason:
            "the plugin applies the effect on the player's scheduler right after a successful teleport; this is several ticks",
        },
        observe: async () => ({
          effect: await resistanceOf(env, "Alice"),
          after: await positionOf(env, "Alice"),
        }),
        expect: (o) => ({
          "she has no Resistance": o.effect === null,
          "she is where she was": o.after.x === before.x && o.after.z === before.z,
        }),
      });
      await env.act(() => alice.chat("/rtp"), {
        until: () => texts(alice).includes(VETOED_RUN.at(-1) ?? ""),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      const second = texts(alice);
      t.check({
        key: "no-cooldown-no-guard",
        title: "Alice's second /rtp runs at once: no cooldown and no countdown guard were left",
        observed: { second },
        expect: { "she is told the same run again": second.join("|") === VETOED_RUN.join("|") },
      });
    });
  },
});
