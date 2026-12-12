package com.livecampus.security;

import com.livecampus.web.ApiException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * A small in-memory sliding-window limiter. Good for one server; use a shared store such as Redis
 * if the backend ever runs on several machines.
 */
@Component
public class RateLimiter {
    private static final Duration LONGEST_WINDOW = Duration.ofHours(1);

    public static class Limited extends ApiException {
        private final long retryAfterSeconds;

        public Limited(long retryAfterSeconds) {
            super(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", message(retryAfterSeconds));
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public long getRetryAfterSeconds() {
            return retryAfterSeconds;
        }

        private static String message(long seconds) {
            long minutes = Math.max(1, (seconds + 59) / 60);
            return "Too many attempts. Try again in " + minutes + (minutes == 1 ? " minute." : " minutes.");
        }
    }

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    /** Overridden in tests to control time. */
    protected long now() {
        return System.currentTimeMillis();
    }

    /** Records one attempt for key, or throws {@link Limited} when max attempts already happened in window. */
    public void hit(String key, int max, Duration window) {
        long now = now();
        long cutoff = now - window.toMillis();
        Deque<Long> q = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst() <= cutoff) {
                q.pollFirst();
            }
            if (q.size() >= max) {
                long retryMs = q.peekFirst() + window.toMillis() - now;
                throw new Limited(Math.max(1, (retryMs + 999) / 1000));
            }
            q.addLast(now);
        }
    }

    public void clear(String key) {
        hits.remove(key);
    }

    @Scheduled(fixedDelay = 600_000)
    public void evictOld() {
        long cutoff = now() - LONGEST_WINDOW.toMillis();
        hits.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                return e.getValue().isEmpty() || e.getValue().peekLast() <= cutoff;
            }
        });
    }
}
