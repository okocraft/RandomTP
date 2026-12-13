import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  FULL_RUN,
  SEARCHING,
  SELF,
  cooldownSeconds,
  hasArrived,
  hasText,
  pinDestination,
  texts,
} from "./support.ts";

/** A refusal is synchronous; this is the margin for its delivery after the control has been refused. */
const REFUSAL_DELIVERY_MS = 500;

export default scenario({
  id: "BT-002",
  title: "Operators can use /rtp and never wait",
  bots: ["Olga", "Dan"],
  // Olga is the subject of the test: Bukkit's default for an undeclared permission is "operators".
  setupCommands: ["minecraft:op Olga"],
  async run(env, t) {
    const [olga, dan] = [env.bot("Olga"), env.bot("Dan")];
    await pinDestination(env);
    await env.permission("Dan", SELF, "true");

    await t.step("Olga (operator, no grant) and Dan (granted) run /rtp", async () => {
      await env.act(
        () => {
          olga.chat("/rtp");
          dan.chat("/rtp");
        },
        { until: () => hasArrived(olga) && hasArrived(dan), timeoutMs: ARRIVAL_TIMEOUT_MS },
      );
      t.check({
        key: "operator-arrives",
        title: "Olga is teleported although nothing was granted to her",
        observed: { olga: texts(olga), dan: texts(dan) },
        expect: {
          "Olga is told a destination is being searched": hasText(olga, SEARCHING),
          "Olga arrives": hasArrived(olga),
          "Dan arrives": hasArrived(dan),
        },
      });
    });

    await t.step("Both run /rtp again at once", async () => {
      await env.act(
        () => {
          olga.chat("/rtp");
          dan.chat("/rtp");
        },
        {
          until: () => hasArrived(olga) && cooldownSeconds(dan) !== null,
          timeoutMs: ARRIVAL_TIMEOUT_MS,
        },
      );
      t.check({
        key: "non-operator-waits",
        title: "Dan, with the same grant but no operator status, is told he is on cooldown",
        observed: { dan: texts(dan), seconds: cooldownSeconds(dan) },
        expect: { "Dan is told the remaining seconds": cooldownSeconds(dan) !== null },
      });
      t.check({
        key: "operator-arrives-again",
        title: "Olga's second /rtp is searched, counted down and teleported at once",
        observed: { olga: texts(olga) },
        expect: {
          "Olga is told the whole run, in order": texts(olga).join("|") === FULL_RUN.join("|"),
        },
      });
      await t.checkAbsent({
        key: "operator-never-waits",
        title: "Olga is never told about a cooldown",
        control: "non-operator-waits",
        window: {
          ms: REFUSAL_DELIVERY_MS,
          reason:
            "a cooldown refusal is synchronous; it would have been delivered within this margin",
        },
        observe: () => ({ olga: texts(olga), dan: texts(dan) }),
        expect: (o) => ({
          "Olga received no cooldown message": !o.olga.some((m) => /cool down/.test(m)),
          "nothing started for Dan": o.dan.length === 1,
        }),
      });
    });
  },
});
