import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  NOT_A_PLAYER,
  NO_PERMISSION,
  SEARCHING,
  SEARCH_TIMEOUT_MS,
  SELF,
  hasArrived,
  hasText,
  pinDestination,
  texts,
} from "./support.ts";

/** A refusal is sent by the command itself; this is the margin for its delivery after the control has arrived. */
const REFUSAL_DELIVERY_MS = 500;

export default scenario({
  id: "BT-001",
  title: "The console is refused, and a player needs randomtp.self",
  bots: ["Alice", "Bob", "Carol"],
  async run(env, t) {
    const [alice, bob, carol] = [env.bot("Alice"), env.bot("Bob"), env.bot("Carol")];
    await pinDestination(env);
    await env.permission("Bob", SELF, "false");
    await env.permission("Carol", SELF, "true");

    await t.step("The console runs rtp", async () => {
      const lines = await env.server.runUntil("rtp", /only be executed/, SEARCH_TIMEOUT_MS);
      t.check({
        key: "console-refused",
        title: "The console is told the command can only be executed by a player",
        observed: { consoleLines: lines },
        expect: { "the console is refused": lines.some((l) => l.includes(NOT_A_PLAYER)) },
      });
    });

    await t.step("Alice (no grant), Bob (denied) and Carol (granted) run /rtp", async () => {
      await env.act(
        () => {
          alice.chat("/rtp");
          bob.chat("/rtp");
          carol.chat("/rtp");
        },
        { until: () => hasArrived(carol), timeoutMs: ARRIVAL_TIMEOUT_MS },
      );
      t.check({
        key: "carol-arrives",
        title: "Carol, who has the permission, is searched, counted down and teleported",
        observed: { carol: texts(carol) },
        expect: {
          "Carol is told a destination is being searched": hasText(carol, SEARCHING),
          "Carol arrives": hasArrived(carol),
        },
      });
      t.check({
        key: "refusal-names-the-node",
        title: "Alice (default) and Bob (denied) are told they lack randomtp.self",
        observed: { alice: texts(alice), bob: texts(bob) },
        expect: {
          "Alice is refused with the node named": hasText(alice, NO_PERMISSION),
          "Bob is refused with the node named": hasText(bob, NO_PERMISSION),
        },
      });
      await t.checkAbsent({
        key: "refused-start-nothing",
        title: "Alice and Bob get no search, no countdown and no teleport",
        control: "carol-arrives",
        window: {
          ms: REFUSAL_DELIVERY_MS,
          reason: "the refusal is synchronous; a started search would answer within this margin",
        },
        observe: () => ({ alice: texts(alice), bob: texts(bob) }),
        expect: (o) => ({
          "Alice received only the refusal": o.alice.length === 1,
          "Bob received only the refusal": o.bob.length === 1,
        }),
      });
    });

    await t.step("Alice is granted the node; Carol's grant is removed; both run /rtp", async () => {
      await env.permission("Alice", SELF, "true");
      await env.permission("Carol", SELF, "unset");
      await env.act(
        () => {
          alice.chat("/rtp");
          carol.chat("/rtp");
        },
        { until: () => hasArrived(alice), timeoutMs: ARRIVAL_TIMEOUT_MS },
      );
      t.check({
        key: "grant-and-removal",
        title: "Alice is searched after the grant; Carol is refused after the removal",
        observed: { alice: texts(alice), carol: texts(carol) },
        expect: {
          "Alice is told a destination is being searched": hasText(alice, SEARCHING),
          "Alice arrives": hasArrived(alice),
          "Carol is refused for the permission, not for the cooldown she has":
            texts(carol).length === 1 && hasText(carol, NO_PERMISSION),
        },
      });
    });
  },
});
