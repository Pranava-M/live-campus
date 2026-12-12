package com.livecampus.service;

import com.livecampus.config.AppProperties;
import com.livecampus.domain.Place;
import com.livecampus.repo.PlaceRepository;
import com.livecampus.security.RateLimiter;
import com.livecampus.web.ApiException;
import com.livecampus.web.Dtos.PlaceStatus;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Crowd levels from CCTV people counts. */
@Service
public class PlaceService {
    /** A camera count is shown while it is this fresh. After that the place shows "no camera data". */
    public static final Duration LIVE_FOR = Duration.ofMinutes(2);
    public static final int MAX_PEOPLE = 100_000;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Logger log = LoggerFactory.getLogger(PlaceService.class);

    private final PlaceRepository places;
    private final SimpMessagingTemplate messaging;
    private final RateLimiter limiter;
    private final AppProperties props;

    public PlaceService(PlaceRepository places, SimpMessagingTemplate messaging, RateLimiter limiter,
                        AppProperties props) {
        this.places = places;
        this.messaging = messaging;
        this.limiter = limiter;
        this.props = props;
    }

    /** NO_DATA, EMPTY, LOW, MODERATE, BUSY, FULL, or ACTIVE when the place has no capacity set. */
    public static String level(boolean live, int count, Integer capacity) {
        if (!live) {
            return "NO_DATA";
        }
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

    /** A random key for one camera. Only its hash is stored. */
    public static String newCameraKey() {
        byte[] b = new byte[24];
        RANDOM.nextBytes(b);
        return "lc_cam_" + Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    public static String hashKey(String key) {
        return AuthService.hash(key);
    }

    /** Old counts are hidden, so a camera that went offline never shows a stale crowd as current. */
    public static PlaceStatus status(Place p, Instant now) {
        boolean live = p.getCountAt() != null && p.getPeopleCount() != null
                && p.getCountAt().isAfter(now.minus(LIVE_FOR));
        Integer people = live ? p.getPeopleCount() : null;
        Integer percent = live && p.getCapacity() != null && p.getCapacity() > 0
                ? Math.min(100, (int) Math.round(100.0 * people / p.getCapacity()))
                : null;
        return new PlaceStatus(p.getId(), p.getName(), p.getType(), p.getLocation(), p.getCapacity(), live, people,
                level(live, people == null ? 0 : people, p.getCapacity()), percent, live ? p.getCountAt() : null);
    }

    @Transactional(readOnly = true)
    public List<PlaceStatus> snapshot() {
        Instant now = Instant.now();
        return places.findByActiveTrueOrderByNameAsc().stream().map(p -> status(p, now)).toList();
    }

    /** Called by the camera counter program. The key says which place the count is for. */
    @Transactional
    public PlaceStatus recordCount(String cameraKey, int people) {
        if (cameraKey == null || cameraKey.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "NO_CAMERA_KEY", "Send the camera key in the X-Camera-Key header");
        }
        if (people < 0 || people > MAX_PEOPLE) {
            throw ApiException.badRequest("people must be between 0 and " + MAX_PEOPLE);
        }
        String hash = hashKey(cameraKey.trim());
        limiter.hit("camera:" + hash, props.getRateLimit().getCameraUpdatesPerMinute(), Duration.ofMinutes(1));
        Place p = places.findByCameraKeyHash(hash)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CAMERA_KEY",
                        "This camera key isn't valid. Copy the current key from Admin > Places."));
        p.setPeopleCount(people);
        p.setCountAt(Instant.now());
        places.save(p);
        return status(p, Instant.now());
    }

    /** Pushes the full crowd snapshot to every connected client. Never throws. */
    public void broadcast() {
        try {
            messaging.convertAndSend("/topic/places", snapshot());
        } catch (RuntimeException e) {
            log.warn("Could not broadcast place update: {}", e.getMessage());
        }
    }

    /** Re-sends the snapshot so places whose camera went quiet switch to "no camera data". */
    @Scheduled(fixedDelay = 30_000, initialDelay = 30_000)
    public void tick() {
        broadcast();
    }
}
