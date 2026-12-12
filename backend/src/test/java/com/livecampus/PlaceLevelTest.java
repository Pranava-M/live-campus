package com.livecampus;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.livecampus.domain.Place;
import com.livecampus.service.PlaceService;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class PlaceLevelTest {
    @Test
    void levelsFollowTheRatioOfPeopleToCapacity() {
        assertEquals("EMPTY", PlaceService.level(true, 0, 10));
        assertEquals("LOW", PlaceService.level(true, 3, 10));
        assertEquals("MODERATE", PlaceService.level(true, 5, 10));
        assertEquals("BUSY", PlaceService.level(true, 9, 10));
        assertEquals("FULL", PlaceService.level(true, 10, 10));
        assertEquals("FULL", PlaceService.level(true, 14, 10));
    }

    @Test
    void placesWithoutCapacityOnlyReportActivity() {
        assertEquals("ACTIVE", PlaceService.level(true, 4, null));
        assertEquals("ACTIVE", PlaceService.level(true, 4, 0));
    }

    @Test
    void anOldCountIsNeverShownAsCurrent() {
        Place p = new Place();
        p.setCapacity(10);
        p.setPeopleCount(6);
        Instant now = Instant.now();

        p.setCountAt(now.minus(Duration.ofMinutes(5)));
        var stale = PlaceService.status(p, now);
        assertFalse(stale.live());
        assertNull(stale.people());
        assertNull(stale.percent());
        assertEquals("NO_DATA", stale.level());

        p.setCountAt(now.minus(Duration.ofSeconds(30)));
        var fresh = PlaceService.status(p, now);
        assertTrue(fresh.live());
        assertEquals(6, fresh.people());
        assertEquals(60, fresh.percent());
    }

    @Test
    void cameraKeysAreLongRandomAndStoredOnlyAsAHash() {
        String a = PlaceService.newCameraKey();
        String b = PlaceService.newCameraKey();
        assertTrue(a.startsWith("lc_cam_") && a.length() >= 38);
        assertFalse(a.equals(b));
        assertEquals(64, PlaceService.hashKey(a).length());
    }
}
