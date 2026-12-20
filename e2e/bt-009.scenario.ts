import { scenario } from "@okocraft/paper-e2e";
import {
  ALREADY_TELEPORTING,
  ARRIVAL_TIMEOUT_MS,
  BYPASS,
  FULL_RUN,
  SEARCH_TIMEOUT_MS,
  SELF,
  count,
  countdown,
  hasArrived,
  hasText,
  pinDestination,
  texts,
  TELEPORTED,
} from "./support.ts";

export default scenario({
  id: "BT-009",
  title: "A second /rtp during the countdown is refused",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const [alice, bob] = [env.bot("Alice"), env.bot("Bob")];
    await pinDestination(env);
    await env.permission("Alice", SELF, "true");
    await env.permission("Alice", BYPASS, "true");
    await env.permission("Bob", SELF, "true");

    await t.step("Alice runs /rtp, and again while counting down; Bob runs /rtp", async () => {
      await env.act(() => alice.chat("/rtp"), {
        until: () => hasText(alice, countdown(4)),
        timeoutMs: SEARCH_TIMEOUT_MS,
      });
      alice.chat("/rtp");
      bob.chat("/rtp");
      await env.waitUntil(() => hasArrived(alice) && hasArrived(bob), ARRIVAL_TIMEOUT_MS);
      await env.settle();
      t.check({
        key: "second-command-refused",
        title: "Alice is told she is already teleporting, and gets one countdown and one arrival",
        observed: { alice: texts(alice) },
        expect: {
          "she is told once that she is already teleporting":
            count(alice, ALREADY_TELEPORTING) === 1,
          "she has one countdown":
            count(alice, countdown(5)) === 1 && count(alice, countdown(1)) === 1,
          "she arrives once": count(alice, TELEPORTED) === 1,
        },
      });
      t.check({
        key: "other-player-unaffected",
        title: "Bob, who ran /rtp meanwhile, is searched, counted down and teleported",
        observed: { bob: texts(bob) },
        expect: { "Bob is told the whole run": texts(bob).join("|") === FULL_RUN.join("|") },
      });
    });

    await t.step("Alice runs /rtp again after arriving", async () => {
      await env.act(() => alice.chat("/rtp"), {
        until: () => hasArrived(alice),
        timeoutMs: ARRIVAL_TIMEOUT_MS,
      });
      t.check({
        key: "guard-released",
        title: "Alice's /rtp after the arrival runs at once",
        observed: { alice: texts(alice) },
        expect: { "she is told the whole run": texts(alice).join("|") === FULL_RUN.join("|") },
      });
    });
  },
});
