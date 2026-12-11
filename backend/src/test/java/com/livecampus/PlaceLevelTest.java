package com.livecampus;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.livecampus.domain.PlaceType;
import com.livecampus.service.PlaceService;
import org.junit.jupiter.api.Test;

class PlaceLevelTest {
    @Test
    void levelsFollowTheRatioOfCheckInsToCapacity() {
        assertEquals("EMPTY", PlaceService.level(0, 10));
        assertEquals("LOW", PlaceService.level(3, 10));
        assertEquals("MODERATE", PlaceService.level(5, 10));
        assertEquals("BUSY", PlaceService.level(9, 10));
        assertEquals("FULL", PlaceService.level(10, 10));
        assertEquals("FULL", PlaceService.level(14, 10));
    }

    @Test
    void placesWithoutCapacityOnlyReportActivity() {
        assertEquals("EMPTY", PlaceService.level(0, null));
        assertEquals("ACTIVE", PlaceService.level(4, null));
        assertEquals("ACTIVE", PlaceService.level(4, 0));
    }

    @Test
    void everyPlaceTypeHasASensibleExpiry() {
        for (PlaceType t : PlaceType.values()) {
            int ttl = PlaceService.defaultTtlMinutes(t);
            assertEquals(true, ttl >= 5 && ttl <= 480);
        }
    }
}
