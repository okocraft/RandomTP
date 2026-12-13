import { scenario } from "@okocraft/paper-e2e";
import { NO_SAFE_LOCATION, SEARCH_TIMEOUT_MS, SELF, countdown, hasText, texts } from "./support.ts";

/** The smallest border the game accepts: its radius for the plugin is `(int) 1 >> 1`, i.e. 0. */
const TINY_BORDER_SIZE = 1;

export default scenario({
  id: "BT-017",
  title: "A border smaller than two blocks gives a normal answer",
  skip: "Owner: with a border smaller than 2 blocks Random#nextInt(0) throws IllegalArgumentException in the async task (LocationGenerator.java:24-27): the player is told 'Searching...' and then nothing, and the server logs an error. Expected: a normal answer. Bug, or is such a border out of scope?",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await env.permission("Alice", SELF, "true");
    await env.setWorldBorder({ size: TINY_BORDER_SIZE });
    await env.act(() => alice.chat("/rtp"), {
      until: () => hasText(alice, NO_SAFE_LOCATION) || hasText(alice, countdown(5)),
      timeoutMs: SEARCH_TIMEOUT_MS,
    });
    t.check({
      key: "answered",
      title:
        "Alice is told no safe location was found, or the countdown starts: she is not left without an answer",
      observed: { alice: texts(alice) },
      expect: {
        "she got an answer to the search":
          hasText(alice, NO_SAFE_LOCATION) || hasText(alice, countdown(5)),
      },
    });
  },
});
