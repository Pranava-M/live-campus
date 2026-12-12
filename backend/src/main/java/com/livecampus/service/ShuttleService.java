package com.livecampus.service;

import com.livecampus.config.AppProperties;
import com.livecampus.domain.Shuttle;
import com.livecampus.repo.ShuttleRepository;
import com.livecampus.security.RateLimiter;
import com.livecampus.web.ApiException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ShuttleService {
    /** A shuttle counts as live while its driver's phone has sent a position this recently. */
    public static final Duration LIVE_FOR = Duration.ofMinutes(2);
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Logger log = LoggerFactory.getLogger(ShuttleService.class);

    public record ShuttleStatus(Long id, String name, String route, boolean live, Double latitude, Double longitude,
                                Double accuracy, Instant positionAt) {}

    private final ShuttleRepository shuttles;
    private final SimpMessagingTemplate messaging;
    private final RateLimiter limiter;
    private final AppProperties props;

    public ShuttleService(ShuttleRepository shuttles, SimpMessagingTemplate messaging, RateLimiter limiter,
                          AppProperties props) {
        this.shuttles = shuttles;
        this.messaging = messaging;
        this.limiter = limiter;
        this.props = props;
    }

    public static String newToken() {
        byte[] b = new byte[18];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    /** Positions older than LIVE_FOR are hidden, so a bus never shows where it was an hour ago. */
    public static ShuttleStatus status(Shuttle s, Instant now) {
        boolean live = s.getPositionAt() != null && s.getLatitude() != null
                && s.getPositionAt().isAfter(now.minus(LIVE_FOR));
        return new ShuttleStatus(s.getId(), s.getName(), s.getRoute(), live,
                live ? s.getLatitude() : null, live ? s.getLongitude() : null,
                live ? s.getAccuracy() : null, live ? s.getPositionAt() : null);
    }

    @Transactional(readOnly = true)
    public List<ShuttleStatus> snapshot() {
        Instant now = Instant.now();
        return shuttles.findAllByOrderByNameAsc().stream().map(s -> status(s, now)).toList();
    }

    @Transactional(readOnly = true)
    public Shuttle byToken(String token) {
        return shuttles.findByDriveToken(token).orElseThrow(() -> ApiException.notFound("Driver link"));
    }

    @Transactional
    public ShuttleStatus updatePosition(String token, double lat, double lng, Double accuracy) {
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            throw ApiException.badRequest("That location isn't valid");
        }
        limiter.hit("shuttle:" + token, props.getRateLimit().getShuttleUpdatesPerMinute(), Duration.ofMinutes(1));
        Shuttle s = byToken(token);
        s.setLatitude(lat);
        s.setLongitude(lng);
        s.setAccuracy(accuracy != null && accuracy >= 0 ? accuracy : null);
        s.setPositionAt(Instant.now());
        shuttles.save(s);
        return status(s, Instant.now());
    }

    @Transactional
    public void stopSharing(String token) {
        Shuttle s = byToken(token);
        s.setLatitude(null);
        s.setLongitude(null);
        s.setAccuracy(null);
        s.setPositionAt(null);
        shuttles.save(s);
    }

    public void broadcast() {
        try {
            messaging.convertAndSend("/topic/shuttles", snapshot());
        } catch (RuntimeException e) {
            log.warn("Could not broadcast shuttle update: {}", e.getMessage());
        }
    }

    /** Re-sends the snapshot so shuttles whose driver stopped sending drop off everyone's map. */
    @Scheduled(fixedDelay = 30_000, initialDelay = 30_000)
    public void tick() {
        broadcast();
    }
}
