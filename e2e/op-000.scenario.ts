import { scenario } from "@okocraft/paper-e2e";

/** A failure after the enable line would be logged within this time. */
const LATE_ERROR_WINDOW_MS = 1_000;

export default scenario({
  id: "OP-000",
  title: "RandomTP enables",
  bots: ["Alice"],
  async run(env, t) {
    const logged = () => env.server.lines.filter((line) => line.includes("RandomTP"));
    t.check({
      key: "enabled",
      title: "RandomTP is enabled",
      observed: { randomTpLines: logged() },
      expect: {
        "the plugin was enabled once":
          logged().filter((l) => l.includes("Enabling RandomTP")).length === 1,
      },
    });
    await t.checkAbsent({
      key: "no-failure",
      title: "RandomTP logs no error and is not disabled again",
      control: "enabled",
      window: {
        ms: LATE_ERROR_WINDOW_MS,
        reason: "a failure would be logged within this window",
      },
      observe: () => ({ randomTpLines: logged() }),
      expect: ({ randomTpLines }) => ({
        "no RandomTP line is an error": randomTpLines.every(
          (line) => !/\b(ERROR|SEVERE)\b/.test(line),
        ),
        "RandomTP is not disabled": randomTpLines.every(
          (line) => !line.includes("Disabling RandomTP"),
        ),
      }),
    });
  },
});
