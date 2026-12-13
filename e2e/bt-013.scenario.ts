import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  FULL_RUN,
  SELF,
  hasArrived,
  pinDestination,
  texts,
} from "./support.ts";

export default scenario({
  id: "BT-013",
  title: "A client with another language gets English text",
  skip: "Owner: a client whose language the plugin does not translate (fr_FR here) receives the raw message keys (randomtp.countdown, ...) because no default locale is set on the TranslationStore (BuiltinTranslations.java:17-18). Bug, or are such clients out of scope?",
  bots: [{ username: "Lee", locale: "fr_FR" }],
  async run(env, t) {
    const lee = env.bot("Lee");
    await pinDestination(env);
    await env.permission("Lee", SELF, "true");
    await env.act(() => lee.chat("/rtp"), {
      until: () => hasArrived(lee) || texts(lee).includes("randomtp.teleported"),
      timeoutMs: ARRIVAL_TIMEOUT_MS,
    });
    t.check({
      key: "english-fallback",
      title:
        "Lee, a French client, is told the whole run in English (the plugin's default language)",
      observed: { lee: texts(lee) },
      expect: {
        "she is told the search, 5 to 1 and the arrival in English":
          texts(lee).join("|") === FULL_RUN.join("|"),
      },
    });
  },
});
