import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  BYPASS,
  COOLDOWN_SECONDS,
  FULL_RUN,
  SELF,
  cooldownSeconds,
  hasArrived,
  pinDestination,
  texts,
} from "./support.ts";

/** The first arrival and the whole scenario take well under this: the remaining cooldown is within it of the full 300 s. */
const MAX_ELAPSED_S = 60;

/** A refusal is synchronous; this is the margin for its delivery after the others have arrived. */
const REFUSAL_DELIVERY_MS = 500;

const inRange = (seconds: number | null) =>
  seconds !== null && seconds > COOLDOWN_SECONDS - MAX_ELAPSED_S && seconds <= COOLDOWN_SECONDS;

export default scenario({
  id: "BT-010",
  title: "The cooldown is 300 s per player and the bypass node lifts it",
  bots: ["Alice", "Bob", "Cat", "Dan"],
  async run(env, t) {
    const [alice, bob, cat, dan] = [
      env.bot("Alice"),
      env.bot("Bob"),
      env.bot("Cat"),
      env.bot("Dan"),
    ];
    await pinDestination(env);
    for (const name of ["Alice", "Bob", "Cat", "Dan"]) {
      await env.permission(name, SELF, "true");
    }
    await env.permission("Bob", BYPASS, "true");

    await t.step("Alice, Bob and Cat run /rtp and arrive", async () => {
      await env.act(
        () => {
          alice.chat("/rtp");
          bob.chat("/rtp");
          cat.chat("/rtp");
        },
        {
          until: () => hasArrived(alice) && hasArrived(bob) && hasArrived(cat),
          timeoutMs: ARRIVAL_TIMEOUT_MS,
        },
      );
      t.check({
        key: "first-arrivals",
        title: "The three arrive",
        observed: { alice: texts(alice), bob: texts(bob), cat: texts(cat) },
        expect: {
          "all three are told the whole run": [alice, bob, cat].every(
            (b) => texts(b).join("|") === FULL_RUN.join("|"),
          ),
        },
      });
    });

    await t.step("Bob loses the bypass, Cat gets it; all four run /rtp", async () => {
      await env.permission("Bob", BYPASS, "unset");
      await env.permission("Cat", BYPASS, "true");
      await env.act(
        () => {
          alice.chat("/rtp");
          bob.chat("/rtp");
          cat.chat("/rtp");
          dan.chat("/rtp");
        },
        {
          until: () =>
            hasArrived(bob) &&
            hasArrived(cat) &&
            hasArrived(dan) &&
            cooldownSeconds(alice) !== null,
          timeoutMs: ARRIVAL_TIMEOUT_MS,
        },
      );
      t.check({
        key: "others-start",
        title:
          "Bob (no cooldown was started for him), Cat (granted the bypass later) and Dan (not teleported yet) run at once",
        observed: { bob: texts(bob), cat: texts(cat), dan: texts(dan) },
        expect: {
          "Bob, who had the bypass at his first arrival, is told the whole run":
            texts(bob).join("|") === FULL_RUN.join("|"),
          "Cat, who has the bypass now, is told the whole run":
            texts(cat).join("|") === FULL_RUN.join("|"),
          "Dan, who is not on cooldown, is told the whole run":
            texts(dan).join("|") === FULL_RUN.join("|"),
        },
      });
      t.check({
        key: "cooldown-message",
        title: "Alice is told she is on cooldown for about 300 s",
        observed: { alice: texts(alice), seconds: cooldownSeconds(alice) },
        expect: { "the remaining seconds are just under 300": inRange(cooldownSeconds(alice)) },
      });
      await t.checkAbsent({
        key: "cooldown-starts-nothing",
        title: "Alice's refused /rtp starts no search, countdown or teleport",
        control: "others-start",
        window: {
          ms: REFUSAL_DELIVERY_MS,
          reason: "the refusal is synchronous; a started search would answer within this margin",
        },
        observe: () => ({ alice: texts(alice) }),
        expect: (o) => ({ "Alice received only the cooldown message": o.alice.length === 1 }),
      });
    });

    await t.step("Cat loses the bypass again; Bob and Cat run /rtp", async () => {
      await env.permission("Cat", BYPASS, "unset");
      await env.act(
        () => {
          bob.chat("/rtp");
          cat.chat("/rtp");
        },
        { until: () => cooldownSeconds(bob) !== null && cooldownSeconds(cat) !== null },
      );
      t.check({
        key: "cooldown-after-losing-the-bypass",
        title:
          "Bob (cooldown started at his second arrival) and Cat (her first cooldown) are told they are on cooldown",
        observed: { bob: texts(bob), cat: texts(cat) },
        expect: {
          "Bob is on cooldown": inRange(cooldownSeconds(bob)),
          "Cat is on cooldown again": inRange(cooldownSeconds(cat)),
        },
      });
    });
  },
});
