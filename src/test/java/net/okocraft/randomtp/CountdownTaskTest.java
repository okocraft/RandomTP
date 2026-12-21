package net.okocraft.randomtp;

import org.bukkit.Location;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerMoveEvent;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CountdownTaskTest {

    private final Player player = mock(Player.class);

    CountdownTaskTest() {
        when(player.getUniqueId()).thenReturn(UUID.randomUUID());
    }

    @AfterEach
    void release() {
        CountdownTask.release(player);
    }

    private static PlayerMoveEvent move(Player player, double fromX, double toX) {
        var event = mock(PlayerMoveEvent.class);
        when(event.getPlayer()).thenReturn(player);
        when(event.getFrom()).thenReturn(new Location(null, fromX, 64, 0));
        when(event.getTo()).thenReturn(new Location(null, toX, 64, 0));
        return event;
    }

    @Test
    void aPlayerCanBeMarkedOnlyOnce() {
        assertTrue(CountdownTask.tryAcquire(player));
        assertFalse(CountdownTask.tryAcquire(player));
    }

    @Test
    void aReleasedPlayerCanBeMarkedAgain() {
        CountdownTask.tryAcquire(player);
        CountdownTask.release(player);

        assertTrue(CountdownTask.tryAcquire(player));
    }

    @Test
    void movingAWholeBlockCancelsAndReleasesThePlayer() {
        CountdownTask.tryAcquire(player);
        var task = new CountdownTask(player, new Location(null, 0, 64, 0), 5);

        task.onMove(move(player, 0, 1));

        assertTrue(CountdownTask.tryAcquire(player), "the player was released by the cancellation");
    }

    @Test
    void aStepInsideTheBlockDoesNotCancel() {
        CountdownTask.tryAcquire(player);
        var task = new CountdownTask(player, new Location(null, 0, 64, 0), 5);

        task.onMove(move(player, 0, 0.3));

        assertFalse(CountdownTask.tryAcquire(player), "the countdown still holds the player");
    }

    @Test
    void theTickOfACancelledCountdownDoesNotReleaseTheNextOne() {
        CountdownTask.tryAcquire(player);
        var cancelled = new CountdownTask(player, new Location(null, 0, 64, 0), 5);
        cancelled.onMove(move(player, 0, 1));

        // The player starts again at once; the cancelled countdown's pending tick runs afterwards.
        assertTrue(CountdownTask.tryAcquire(player));
        cancelled.run();

        assertFalse(CountdownTask.tryAcquire(player), "the new countdown must still hold the player");
    }
}
