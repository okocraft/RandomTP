package net.okocraft.randomtp;

import org.bukkit.ChunkSnapshot;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.util.EnumSet;
import java.util.Random;
import java.util.Set;
import java.util.function.Predicate;

final class LocationGenerator {

    // See https://github.com/EssentialsX/Essentials/blob/2.x/Essentials/src/main/java/com/earth2me/essentials/utils/LocationUtil.java#L24-L31
    private static final Set<Material> BAD_BLOCKS = EnumSet.of(
            Material.LAVA, Material.WATER, Material.CACTUS, Material.CAMPFIRE, Material.FIRE, Material.MAGMA_BLOCK,
            Material.SOUL_CAMPFIRE, Material.SOUL_FIRE, Material.SWEET_BERRY_BUSH, Material.WITHER_ROSE,
            Material.END_PORTAL, Material.NETHER_PORTAL
    );

    public static @Nullable Location generateSafeLocation(@NotNull World world, @NotNull Random random) {
        return generateSafeLocation(world, random, Material::isSolid);
    }

    // Material#isSolid needs the server registry, so tests pass their own predicate.
    static @Nullable Location generateSafeLocation(@NotNull World world, @NotNull Random random, @NotNull Predicate<Material> isSolid) {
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
                isSolid
        );

        return y != Integer.MIN_VALUE ? new Location(world, x + 0.5, y, z + 0.5) : null;
    }

    private static int createSafeY(@NotNull ChunkSnapshot chunk, boolean isNether, int blockX, int blockZ, int minY, int maxY, Predicate<Material> isSolid) {
        return isNether ?
                getSafeYInNether(chunk, blockX, blockZ, isSolid) :
                getSafeHighestY(chunk, blockX, blockZ, minY, maxY, isSolid);
    }

    private static int getSafeHighestY(ChunkSnapshot chunk, int blockX, int blockZ, int minY, int maxY, Predicate<Material> isSolid) {
        int y = chunk.getHighestBlockYAt(blockX, blockZ) + 1;
        return y != minY && y + 1 != maxY && isLocationSafe(chunk, blockX, y, blockZ, isSolid) ? y : Integer.MIN_VALUE;
    }

    private static int getSafeYInNether(ChunkSnapshot chunk, int blockX, int blockZ, Predicate<Material> isSolid) {
        for (int y = 32; y < 100; y++) { // y < 32 can be lava, and 100 < y is basically a ceiling
            if (isLocationSafe(chunk, blockX, y, blockZ, isSolid)) {
                return y;
            }
        }

        return Integer.MIN_VALUE;
    }

    private static boolean isLocationSafe(@NotNull ChunkSnapshot chunk, int blockX, int y, int blockZ, Predicate<Material> isSolid) {
        var floor = chunk.getBlockType(blockX, y - 1, blockZ);

        if (!isSolid.test(floor) || BAD_BLOCKS.contains(floor)) {
            return false;
        }

        return isAir(chunk.getBlockType(blockX, y, blockZ)) && isAir(chunk.getBlockType(blockX, y + 1, blockZ));
    }

    // Material#isAir resolves the block type through the server registry, which unit tests do not have.
    private static boolean isAir(Material material) {
        return material == Material.AIR || material == Material.CAVE_AIR || material == Material.VOID_AIR;
    }

    private LocationGenerator() {
        throw new UnsupportedOperationException();
    }
}
