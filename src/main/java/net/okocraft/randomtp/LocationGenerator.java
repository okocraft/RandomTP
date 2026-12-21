package net.okocraft.randomtp;

import org.bukkit.ChunkSnapshot;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.block.BlockType;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.util.Random;
import java.util.Set;

final class LocationGenerator {

    /**
     * What the generator needs to know about a block. {@link BlockType} resolves through the server registry,
     * so tests supply their own rules and never load {@link ServerBlockRules}.
     */
    interface BlockRules {
        boolean isSafeFloor(@NotNull Material material);

        boolean isAir(@NotNull Material material);
    }

    private static final class ServerBlockRules implements BlockRules {

        private static final ServerBlockRules INSTANCE = new ServerBlockRules();

        // See https://github.com/EssentialsX/Essentials/blob/2.x/Essentials/src/main/java/com/earth2me/essentials/utils/LocationUtil.java#L24-L31
        private static final Set<BlockType> BAD_BLOCKS = Set.of(
                BlockType.LAVA, BlockType.WATER, BlockType.CACTUS, BlockType.CAMPFIRE, BlockType.FIRE, BlockType.MAGMA_BLOCK,
                BlockType.SOUL_CAMPFIRE, BlockType.SOUL_FIRE, BlockType.SWEET_BERRY_BUSH, BlockType.WITHER_ROSE,
                BlockType.END_PORTAL, BlockType.NETHER_PORTAL
        );

        @Override
        public boolean isSafeFloor(@NotNull Material material) {
            var type = material.asBlockType();
            return type != null && type.isSolid() && !BAD_BLOCKS.contains(type);
        }

        @Override
        public boolean isAir(@NotNull Material material) {
            var type = material.asBlockType();
            return type != null && type.isAir();
        }
    }

    public static @Nullable Location generateSafeLocation(@NotNull World world, @NotNull Random random) {
        return generateSafeLocation(world, random, ServerBlockRules.INSTANCE);
    }

    static @Nullable Location generateSafeLocation(@NotNull World world, @NotNull Random random, @NotNull BlockRules rules) {
        var border = world.getWorldBorder();
        var center = border.getCenter();
        // Random#nextInt requires a positive bound; a border below 2 blocks still has its center column.
        int worldBorderRadius = Math.max(1, ((int) border.getSize()) >> 1);

        int x = center.getBlockX() + (random.nextBoolean() ? -1 : 1) * random.nextInt(worldBorderRadius);
        int z = center.getBlockZ() + (random.nextBoolean() ? -1 : 1) * random.nextInt(worldBorderRadius);

        var chunk = world.getChunkAtAsync(x >> 4, z >> 4).thenApply(c -> c.getChunkSnapshot(true, false, false)).join();

        int y = createSafeY(
                chunk,
                world.getEnvironment() == World.Environment.NETHER,
                x & 0xF,
                z & 0xF,
                world.getMinHeight(), world.getMaxHeight(),
                rules
        );

        return y != Integer.MIN_VALUE ? new Location(world, x + 0.5, y, z + 0.5) : null;
    }

    private static int createSafeY(@NotNull ChunkSnapshot chunk, boolean isNether, int blockX, int blockZ, int minY, int maxY, @NotNull BlockRules rules) {
        return isNether ?
                getSafeYInNether(chunk, blockX, blockZ, rules) :
                getSafeHighestY(chunk, blockX, blockZ, minY, maxY, rules);
    }

    private static int getSafeHighestY(ChunkSnapshot chunk, int blockX, int blockZ, int minY, int maxY, @NotNull BlockRules rules) {
        int y = chunk.getHighestBlockYAt(blockX, blockZ) + 1;
        return y != minY && y + 1 != maxY && isLocationSafe(chunk, blockX, y, blockZ, rules) ? y : Integer.MIN_VALUE;
    }

    private static int getSafeYInNether(ChunkSnapshot chunk, int blockX, int blockZ, @NotNull BlockRules rules) {
        for (int y = 32; y < 100; y++) { // y < 32 can be lava, and 100 < y is basically a ceiling
            if (isLocationSafe(chunk, blockX, y, blockZ, rules)) {
                return y;
            }
        }

        return Integer.MIN_VALUE;
    }

    private static boolean isLocationSafe(@NotNull ChunkSnapshot chunk, int blockX, int y, int blockZ, @NotNull BlockRules rules) {
        return rules.isSafeFloor(chunk.getBlockType(blockX, y - 1, blockZ)) &&
                rules.isAir(chunk.getBlockType(blockX, y, blockZ)) &&
                rules.isAir(chunk.getBlockType(blockX, y + 1, blockZ));
    }

    private LocationGenerator() {
        throw new UnsupportedOperationException();
    }
}
