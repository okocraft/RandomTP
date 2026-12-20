import type { E2eEnv, TestBot } from "@okocraft/paper-e2e";

/** The permission nodes of the plugin (README). */
export const SELF = "randomtp.self";
export const BYPASS = "randomtp.bypass-cooldown";

/** The plugin's English texts (`BuiltinTranslations`), as an English client receives them. */
export const SEARCHING = "Searching for a teleport destination, please wait a moment...";
export const TELEPORTED = "Random teleported!";
export const NO_SAFE_LOCATION = "No safe location found. Please try again.";
export const CANNOT_TELEPORT = "Something prevented teleportation. Please try again.";
export const ALREADY_TELEPORTING = "You are already teleporting.";
export const NO_PERMISSION = `You don't have the permission: ${SELF}`;
export const CANCELLED_BY_MOVE = "Random teleportation was cancelled due to movement.";
export const CANCELLED_BY_WORLD = "Random teleportation was cancelled due to world change.";
export const NOT_A_PLAYER = "This command can only be executed by the player.";
export const COOLDOWN = /^Random teleportation is on cool down for (\d+)s\.$/;

/** The countdown message for a number of seconds left. */
export function countdown(seconds: number): string {
  return `Teleports after ${seconds}s... Please do not move.`;
}

/** The countdown the plugin starts from (`new CountdownTask(player, location, 5)`). */
export const COUNTDOWN_SECONDS = [5, 4, 3, 2, 1] as const;

/** Everything a player is told by a `/rtp` that ends in an arrival, in order. */
export const FULL_RUN: readonly string[] = [
  SEARCHING,
  ...COUNTDOWN_SECONDS.map(countdown),
  TELEPORTED,
];

/** The same, for a `/rtp` that the other plugin's veto ends. */
export const VETOED_RUN: readonly string[] = [
  SEARCHING,
  ...COUNTDOWN_SECONDS.map(countdown),
  CANNOT_TELEPORT,
];

/** The cooldown the plugin starts after an arrival (`Instant.now().plusSeconds(300)`), in seconds. */
export const COOLDOWN_SECONDS = 300;

/** The search of a pinned column is instant; this covers loading its chunk on a cold server. */
export const SEARCH_TIMEOUT_MS = 10_000;

/** The search, the five countdown ticks (about 5 s), the teleport and its delivery, with margin. */
export const ARRIVAL_TIMEOUT_MS = 25_000;

/** The overworld, as `env.inWorld` names it. */
export const OVERWORLD = "minecraft:overworld";

/** The Nether, as `env.teleport` and `env.setWorldBorder` name it. */
export const NETHER = "minecraft:the_nether";

/** Where the plugin puts a player when the border has size 2: the center of the column (0, y, 0), on top of the flat world's grass. */
export const PINNED_DESTINATION = { x: 0.5, y: -60, z: 0.5 } as const;

/** What a bot received as plain texts, copied now (a bot's own buffer keeps growing). */
export function texts(bot: TestBot): string[] {
  return bot.messages.map((m) => m.text);
}

export function hasArrived(bot: TestBot): boolean {
  return bot.messages.some((m) => m.text === TELEPORTED);
}

export function hasText(bot: TestBot, text: string): boolean {
  return bot.messages.some((m) => m.text === text);
}

export function count(bot: TestBot, text: string): number {
  return bot.messages.filter((m) => m.text === text).length;
}

/** The seconds a cooldown message names, or `null` when the bot received none. */
export function cooldownSeconds(bot: TestBot, pattern: RegExp = COOLDOWN): number | null {
  const found = bot.messages.map((m) => pattern.exec(m.text)).find((m) => m !== null);
  return found ? Number(found[1]) : null;
}

/** Players wait outside the tiny border; its damage would kill them during a scenario. */
const NO_BORDER_DAMAGE = "minecraft:worldborder damage amount 0";

/**
 * Makes the destination of `/rtp` a single, known column. The plugin picks `x` and `z` as
 * `±nextInt(borderSize / 2)`, so a border of size 2 gives `nextInt(1)`, which is always 0: the destination
 * is the column (0, y, 0). The chunk is kept loaded so that the scenario can shape the column.
 */
export async function pinDestination(env: E2eEnv, world?: string): Promise<void> {
  await env.setWorldBorder(world === undefined ? { size: 2 } : { size: 2, world });
  await env.inWorld(world ?? OVERWORLD, NO_BORDER_DAMAGE);
  await env.forceload([0, 0], [0, 0], world === undefined ? {} : { world });
}

/** A player's position as the server reports it; a player who is not there is a failed scenario, not a result. */
export async function positionOf(env: E2eEnv, name: string) {
  const position = await env.position(name);
  if (position === null) {
    throw new Error(`The server does not report a position for ${name}.`);
  }
  return position;
}

/** Whether a block stands at a position of the overworld (a console `execute if block`; a position is floored to its block). */
export async function isBlock(env: E2eEnv, x: number, y: number, z: number, block: string) {
  return (
    (await env.matches(
      `execute if block ${Math.floor(x)} ${Math.floor(y)} ${Math.floor(z)} ${block}`,
    )) > 0
  );
}

/**
 * Moves a bot by sending the server a `position` packet, as a client does when its player walks. The
 * harness drops the bots' own movement packets, so this writes to the protocol serializer, which is a
 * mineflayer internal: harness gap, see the pull request description (a `bot.moveBy` is needed).
 * Returns where the server had the player before.
 */
export async function moveBy(
  env: E2eEnv,
  bot: TestBot,
  name: string,
  delta: { x?: number; y?: number; z?: number },
) {
  const before = await positionOf(env, name);
  // oxlint-disable-next-line no-underscore-dangle -- the bot's own `write` drops movement packets; only the serializer is left
  const client = (bot.raw as unknown as { _client: ProtocolClient })._client;
  client.serializer.write({
    name: "position",
    params: {
      x: before.x + (delta.x ?? 0),
      y: before.y + (delta.y ?? 0),
      z: before.z + (delta.z ?? 0),
      flags: { onGround: true, hasHorizontalCollision: false },
    },
  });
  return before;
}

interface ProtocolClient {
  serializer: { write(packet: { name: string; params: Record<string, unknown> }): void };
}

/** The Resistance effect (amplifier 3, level IV) that the plugin gives on arrival, as `data get` prints it. */
export async function resistanceOf(env: E2eEnv, name: string): Promise<string | null> {
  const lines = await env.server.runUntil(
    `minecraft:data get entity ${name} active_effects`,
    /following entity data|Found no elements/,
    SEARCH_TIMEOUT_MS,
  );
  if (!lines.some((l) => /following entity data|Found no elements/.test(l))) {
    throw new Error(`The console did not answer the effect query for ${name}.`);
  }
  return lines.find((l) => l.includes("minecraft:resistance")) ?? null;
}

/**
 * Runs `/rtp` and returns what the player was told once the search has ended: the plugin either found no
 * safe location (a refusal) or started the countdown.
 */
export async function searchOnce(env: E2eEnv, bot: TestBot): Promise<string[]> {
  await env.act(() => bot.chat("/rtp"), {
    until: () => hasText(bot, NO_SAFE_LOCATION) || hasText(bot, countdown(COUNTDOWN_SECONDS[0])),
    timeoutMs: SEARCH_TIMEOUT_MS,
  });
  return texts(bot);
}

/** What a player is told when the search fails: the search message and the refusal, nothing else. */
export const NOT_FOUND_RUN: readonly string[] = [SEARCHING, NO_SAFE_LOCATION];

/** The bundled Japanese texts (`BuiltinTranslations.jp`), as a `ja_JP` client receives them. */
export const JA = {
  searching: "テレポート先を探しています...少しお待ちください...",
  countdown: (seconds: number) => `${seconds}秒後にテレポートします。動かないでください。`,
  teleported: "テレポートしました!",
  noPermission: `権限 ${SELF} がありません。`,
  alreadyTeleporting: "すでにテレポート中です。",
  cancelledByMove: "動いたためランダムテレポートがキャンセルされました。",
  cooldown: /^ランダムテレポートは(\d+)秒後に使用できます。$/,
} as const;

/** Everything a Japanese client is told by a `/rtp` that ends in an arrival, in order. */
export const FULL_RUN_JA: readonly string[] = [
  JA.searching,
  ...COUNTDOWN_SECONDS.map(JA.countdown),
  JA.teleported,
];

/** Where a scenario that builds around the destination column puts its bots: away from it, on the flat world's surface. */
export const WAITING_SPOT = { x: 10, y: -60, z: 10 } as const;
