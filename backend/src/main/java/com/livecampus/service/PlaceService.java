package com.livecampus.service;

import com.livecampus.domain.CheckIn;
import com.livecampus.domain.Place;
import com.livecampus.domain.PlaceType;
import com.livecampus.domain.User;
import com.livecampus.repo.CheckInRepository;
import com.livecampus.repo.PlaceRepository;
import com.livecampus.web.ApiException;
import com.livecampus.web.Dtos.CheckInInfo;
import com.livecampus.web.Dtos.PlaceStatus;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PlaceService {
    private static final Logger log = LoggerFactory.getLogger(PlaceService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final PlaceRepository places;
    private final CheckInRepository checkIns;
    private final SimpMessagingTemplate messaging;

    public PlaceService(PlaceRepository places, CheckInRepository checkIns, SimpMessagingTemplate messaging) {
        this.places = places;
        this.checkIns = checkIns;
        this.messaging = messaging;
    }

    /** EMPTY, LOW, MODERATE, BUSY, FULL, or ACTIVE when the place has no capacity set. */
    public static String level(int count, Integer capacity) {
        if (count <= 0) {
            return "EMPTY";
        }
        if (capacity == null || capacity <= 0) {
            return "ACTIVE";
        }
        double ratio = (double) count / capacity;
        if (ratio < 0.35) {
            return "LOW";
        }
        if (ratio < 0.7) {
            return "MODERATE";
        }
        if (ratio < 1.0) {
            return "BUSY";
        }
        return "FULL";
    }

    public static int defaultTtlMinutes(PlaceType type) {
        return switch (type) {
            case MESS -> 45;
            case CANTEEN -> 30;
            case LIBRARY, STUDY_ROOM -> 120;
            case OTHER -> 60;
        };
    }

    public static String newQrCode() {
        byte[] b = new byte[9];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    @Transactional(readOnly = true)
    public List<PlaceStatus> snapshot() {
        Map<Long, Integer> counts = new HashMap<>();
        for (Object[] row : checkIns.countActive(Instant.now())) {
            counts.put((Long) row[0], ((Number) row[1]).intValue());
        }
        return places.findByActiveTrueOrderByNameAsc().stream()
                .map(p -> toStatus(p, counts.getOrDefault(p.getId(), 0)))
                .toList();
    }

    @Transactional(readOnly = true)
    public PlaceStatus statusOf(Place place) {
        return toStatus(place, (int) checkIns.countActiveAt(place, Instant.now()));
    }

    @Transactional(readOnly = true)
    public Place getActive(Long id) {
        return places.findById(id).filter(Place::isActive).orElseThrow(() -> ApiException.notFound("Place"));
    }

    @Transactional(readOnly = true)
    public Place getActiveByCode(String code) {
        return places.findByQrCode(code).filter(Place::isActive).orElseThrow(() -> ApiException.notFound("Place"));
    }

    @Transactional
    public CheckInInfo checkIn(User user, Place place) {
        Instant now = Instant.now();
        checkIns.endActive(user, now);
        CheckIn c = new CheckIn();
        c.setPlace(place);
        c.setUser(user);
        c.setCreatedAt(now);
        c.setExpiresAt(now.plus(Duration.ofMinutes(place.getTtlMinutes())));
        checkIns.save(c);
        return new CheckInInfo(statusOf(place), c.getCreatedAt(), c.getExpiresAt());
    }

    @Transactional
    public void checkOut(User user) {
        checkIns.endActive(user, Instant.now());
    }

    @Transactional(readOnly = true)
    public Optional<CheckInInfo> current(User user) {
        return checkIns.findFirstByUserAndExpiresAtAfterOrderByCreatedAtDesc(user, Instant.now())
                .map(c -> new CheckInInfo(statusOf(c.getPlace()), c.getCreatedAt(), c.getExpiresAt()));
    }

    /** Pushes the full crowd snapshot to every connected client. Never throws. */
    public void broadcast() {
        try {
            messaging.convertAndSend("/topic/places", snapshot());
        } catch (RuntimeException e) {
            log.warn("Could not broadcast place update: {}", e.getMessage());
        }
    }

    /** Check-ins expire on their own; push a fresh snapshot so screens fade out stale crowd data. */
    @Scheduled(fixedDelay = 30_000, initialDelay = 30_000)
    @Transactional
    public void tick() {
        checkIns.deleteExpiredBefore(Instant.now().minus(Duration.ofDays(1)));
        broadcast();
    }

    private PlaceStatus toStatus(Place p, int count) {
        Integer percent = p.getCapacity() != null && p.getCapacity() > 0
                ? Math.min(100, (int) Math.round(100.0 * count / p.getCapacity()))
                : null;
        return new PlaceStatus(p.getId(), p.getName(), p.getType(), p.getLocation(), p.getCapacity(),
                p.getTtlMinutes(), count, level(count, p.getCapacity()), percent);
    }
}
