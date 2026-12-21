package net.okocraft.randomtp;

import org.bukkit.Chunk;
import org.bukkit.ChunkSnapshot;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.WorldBorder;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.util.HashMap;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class LocationGeneratorTest {

    private static final int MIN_HEIGHT = -64;
    private static final int MAX_HEIGHT = 320;

    // Material#isSolid needs the server registry, so the tests state which blocks they treat as non-solid.
    // Hazards such as cactus stay "solid" here, which keeps them refused by the generator's own block list.
    private static final Set<Material> NON_SOLID = Set.of(
            Material.AIR, Material.SHORT_GRASS, Material.WATER, Material.LAVA, Material.FIRE, Material.SOUL_FIRE
    );

    /** Every column of the world is the same: the blocks of this column, by y. Everything else is air. */
    private static final class Column {
        private final Map<Integer, Material> blocks = new HashMap<>();

        Column set(int y, Material material) {
            this.blocks.put(y, material);
            return this;
        }

        int highest() {
            return this.blocks.keySet().stream().max(Integer::compare).orElse(MIN_HEIGHT);
        }
    }

    private static World world(World.Environment environment, double borderSize, double centerX, double centerZ, Column column) {
        var snapshot = mock(ChunkSnapshot.class);
        when(snapshot.getHighestBlockYAt(anyInt(), anyInt())).thenAnswer(invocation -> column.highest());
        when(snapshot.getBlockType(anyInt(), anyInt(), anyInt())).thenAnswer(
                invocation -> column.blocks.getOrDefault(invocation.<Integer>getArgument(1), Material.AIR)
        );

        var chunk = mock(Chunk.class);
        when(chunk.getChunkSnapshot(true, false, false)).thenReturn(snapshot);

        var border = mock(WorldBorder.class);
        when(border.getSize()).thenReturn(borderSize);
        when(border.getCenter()).thenReturn(new Location(null, centerX, 0, centerZ));

        var world = mock(World.class);
        when(world.getEnvironment()).thenReturn(environment);
        when(world.getWorldBorder()).thenReturn(border);
        when(world.getMinHeight()).thenReturn(MIN_HEIGHT);
        when(world.getMaxHeight()).thenReturn(MAX_HEIGHT);
        when(world.getChunkAtAsync(anyInt(), anyInt())).thenReturn(CompletableFuture.completedFuture(chunk));
        return world;
    }

    private static Location generate(World world, Random random) {
        return LocationGenerator.generateSafeLocation(world, random, material -> !NON_SOLID.contains(material));
    }

    private static World overworld(double borderSize, double centerX, double centerZ, Column column) {
        return world(World.Environment.NORMAL, borderSize, centerX, centerZ, column);
    }

    private static Column flatGround() {
        return new Column().set(-61, Material.GRASS_BLOCK);
    }

    @Test
    void destinationIsOneBlockAboveTheHighestBlock() {
        var column = flatGround().set(-60, Material.STONE).set(-59, Material.STONE);
        var location = generate(overworld(2, 0, 0, column), new Random());

        assertNotNull(location);
        assertEquals(-58, location.getY());
    }

    @Test
    void destinationIsTheCenterOfTheBlock() {
        var location = generate(overworld(2, 0, 0, flatGround()), new Random());

        assertNotNull(location);
        assertEquals(0.5, location.getX());
        assertEquals(0.5, location.getZ());
    }

    @Test
    void destinationIsInsideTheRangeOfTheBorder() {
        var world = overworld(6, 0, 0, flatGround());
        var random = new Random(1);

        for (int i = 0; i < 200; i++) {
            var location = generate(world, random);

            assertNotNull(location);
            assertTrue(Math.abs(location.getBlockX()) <= 2, "x: " + location.getX());
            assertTrue(Math.abs(location.getBlockZ()) <= 2, "z: " + location.getZ());
        }
    }

    @Test
    void destinationIsAroundTheCenterOfTheBorder() {
        var world = overworld(20, 1000, -500, flatGround());
        var random = new Random(2);

        for (int i = 0; i < 200; i++) {
            var location = generate(world, random);

            assertNotNull(location);
            assertTrue(Math.abs(location.getX() - 1000) <= 10, "x: " + location.getX());
            assertTrue(Math.abs(location.getZ() + 500) <= 10, "z: " + location.getZ());
        }
    }

    @Test
    void borderSmallerThanTwoBlocksStillGivesTheCenterColumn() {
        var location = generate(overworld(1, 0, 0, flatGround()), new Random());

        assertNotNull(location);
        assertEquals(0.5, location.getX());
        assertEquals(0.5, location.getZ());
    }

    @ParameterizedTest
    @EnumSource(value = Material.class, names = {
            "WATER", "LAVA", "CACTUS", "CAMPFIRE", "SOUL_CAMPFIRE", "MAGMA_BLOCK", "FIRE", "SOUL_FIRE",
            "SWEET_BERRY_BUSH", "WITHER_ROSE", "SHORT_GRASS"
    })
    void unsafeFloorIsRefused(Material floor) {
        var column = new Column().set(-61, floor);

        assertNull(generate(overworld(2, 0, 0, column), new Random()));
    }

    @Test
    void groundWithAPlantOnTopIsRefused() {
        var column = flatGround().set(-60, Material.SHORT_GRASS);

        assertNull(generate(overworld(2, 0, 0, column), new Random()));
    }

    @Test
    void floorAtTheBottomOfTheWorldIsRefused() {
        var column = new Column().set(MIN_HEIGHT - 1, Material.BEDROCK);

        assertNull(generate(overworld(2, 0, 0, column), new Random()));
    }

    private static World nether(Column column) {
        return world(World.Environment.NETHER, 2, 0, 0, column);
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(ints = {31, 40, 64, 98})
    void netherFloorInsideTheScanIsUsed(int floorY) {
        var location = generate(nether(new Column().set(floorY, Material.NETHERRACK)), new Random());

        assertNotNull(location);
        assertEquals(floorY + 1, location.getY());
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(ints = {20, 30, 99, 105})
    void netherFloorOutsideTheScanIsRefused(int floorY) {
        var location = generate(nether(new Column().set(floorY, Material.NETHERRACK)), new Random());

        assertNull(location);
    }

    @Test
    void netherTakesTheLowestSafeFloor() {
        var column = new Column().set(40, Material.NETHERRACK).set(64, Material.NETHERRACK);
        var location = generate(nether(column), new Random());

        assertNotNull(location);
        assertEquals(41, location.getY());
    }

    @Test
    void netherSkipsAnUnsafeLowerFloor() {
        var column = new Column().set(40, Material.MAGMA_BLOCK).set(64, Material.NETHERRACK);
        var location = generate(nether(column), new Random());

        assertNotNull(location);
        assertEquals(65, location.getY());
    }
}
