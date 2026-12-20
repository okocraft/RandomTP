import { scenario } from "@okocraft/paper-e2e";
import {
  ALREADY_TELEPORTING,
  ARRIVAL_TIMEOUT_MS,
  SEARCHING,
  SELF,
  TELEPORTED,
  count,
  countdown,
  hasArrived,
  pinDestination,
  texts,
} from "./support.ts";

export default scenario({
  id: "BT-015",
  title: "Two /rtp sent at once start one teleport",
  skip: "Owner: the one-at-a-time guard is set only after the asynchronous destination search (RandomTPPlugin.java:122,127, CountdownTask constructor), so two /rtp sent back to back both start a countdown and a teleport. Bug, or acceptable?",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await pinDestination(env);
    await env.permission("Alice", SELF, "true");
    await env.act(
      () => {
        alice.chat("/rtp");
        alice.chat("/rtp");
      },
      { until: () => hasArrived(alice), timeoutMs: ARRIVAL_TIMEOUT_MS },
    );
    await env.settle();
    t.check({
      key: "one-teleport",
      title:
        "Alice is told she is already teleporting, and gets one search, one countdown and one arrival",
      observed: { alice: texts(alice) },
      expect: {
        "she is told once that she is already teleporting": count(alice, ALREADY_TELEPORTING) === 1,
        "she gets one search": count(alice, SEARCHING) === 1,
        "she gets one countdown": count(alice, countdown(5)) === 1,
        "she arrives once": count(alice, TELEPORTED) === 1,
      },
    });
  },
});
