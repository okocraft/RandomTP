import { scenario } from "@okocraft/paper-e2e";
import {
  ARRIVAL_TIMEOUT_MS,
  COOLDOWN,
  FULL_RUN,
  FULL_RUN_JA,
  JA,
  SEARCH_TIMEOUT_MS,
  SELF,
  WAITING_SPOT,
  cooldownSeconds,
  countdown,
  hasArrived,
  hasText,
  moveBy,
  pinDestination,
  texts,
} from "./support.ts";

export default scenario({
  id: "BT-012",
  title: "Messages come in the language of the client",
  bots: [
    { username: "Jun", locale: "ja_JP" },
    { username: "Yui", locale: "ja_JP" },
    { username: "Mia", locale: "ja_JP" },
    { username: "Kim", locale: "en_US" },
    { username: "Gus", locale: "en_GB" },
  ],
  async run(env, t) {
    const [jun, yui, mia, kim, gus] = [
      env.bot("Jun"),
      env.bot("Yui"),
      env.bot("Mia"),
      env.bot("Kim"),
      env.bot("Gus"),
    ];
    await pinDestination(env);
    for (const name of ["Jun", "Mia", "Kim", "Gus"]) {
      await env.permission(name, SELF, "true");
    }
    await env.teleport("Mia", WAITING_SPOT.x, WAITING_SPOT.y, WAITING_SPOT.z);

    await t.step("Everybody runs /rtp; Jun runs it again; Mia moves", async () => {
      await env.act(
        () => {
          for (const bot of [jun, yui, mia, kim, gus]) {
            bot.chat("/rtp");
          }
        },
        {
          until: () => hasText(jun, JA.countdown(4)) && hasText(mia, JA.countdown(4)),
          timeoutMs: SEARCH_TIMEOUT_MS,
        },
      );
      jun.chat("/rtp");
      await moveBy(env, mia, "Mia", { x: 1 });
      await env.waitUntil(
        () =>
          hasArrived(kim) &&
          hasArrived(gus) &&
          hasText(jun, JA.teleported) &&
          hasText(mia, JA.cancelledByMove),
        ARRIVAL_TIMEOUT_MS,
      );
      t.check({
        key: "japanese-run",
        title:
          "Jun, a Japanese client, is told the search, the countdown and the arrival in Japanese, and that her second /rtp was refused",
        observed: { jun: texts(jun) },
        expect: {
          "the run is in Japanese": FULL_RUN_JA.every((m) => texts(jun).includes(m)),
          "the refusal of the second command is in Japanese": hasText(jun, JA.alreadyTeleporting),
        },
      });
      t.check({
        key: "japanese-refusals",
        title: "Yui (no grant) and Mia (moved) are told so in Japanese",
        observed: { yui: texts(yui), mia: texts(mia) },
        expect: {
          "Yui is told she lacks the permission, with the node":
            texts(yui).join("|") === JA.noPermission,
          "Mia is told the teleport was cancelled due to movement": hasText(
            mia,
            JA.cancelledByMove,
          ),
        },
      });
      t.check({
        key: "english-runs",
        title: "Kim (en_US) and Gus (en_GB) are told the whole run in English",
        observed: { kim: texts(kim), gus: texts(gus) },
        expect: {
          "Kim is told the whole run in English": texts(kim).join("|") === FULL_RUN.join("|"),
          "Gus, whose language is English too, is told the whole run in English":
            texts(gus).join("|") === FULL_RUN.join("|"),
        },
      });
      t.check({
        key: "countdown-numbers",
        title: "The Japanese countdown carries the same numbers as the English one",
        observed: { jun: texts(jun), kim: texts(kim) },
        expect: {
          "5, 4, 3, 2, 1 in Japanese": [5, 4, 3, 2, 1].every((n) => hasText(jun, JA.countdown(n))),
          "5, 4, 3, 2, 1 in English": [5, 4, 3, 2, 1].every((n) => hasText(kim, countdown(n))),
        },
      });
    });

    await t.step("Jun and Kim run /rtp again", async () => {
      await env.act(
        () => {
          jun.chat("/rtp");
          kim.chat("/rtp");
        },
        {
          until: () => cooldownSeconds(jun, JA.cooldown) !== null && cooldownSeconds(kim) !== null,
        },
      );
      t.check({
        key: "cooldown-messages",
        title: "The cooldown message is Japanese for Jun and English for Kim, with the seconds",
        observed: { jun: texts(jun), kim: texts(kim) },
        expect: {
          "Jun is told in Japanese": cooldownSeconds(jun, JA.cooldown) !== null,
          "Kim is told in English": cooldownSeconds(kim, COOLDOWN) !== null,
        },
      });
    });
  },
});
