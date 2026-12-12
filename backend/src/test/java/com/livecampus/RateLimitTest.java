package com.livecampus;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livecampus.security.RateLimiter;
import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = {"app.rate-limit.login-max=3",
        "spring.datasource.url=jdbc:h2:mem:livecampus-ratelimit;DB_CLOSE_DELAY=-1"})
class RateLimitTest extends AbstractApiTest {

    static class FakeClock extends RateLimiter {
        long time = 1_000_000;

        @Override
        protected long now() {
            return time;
        }
    }

    @Test
    void slidingWindowBlocksThenRecovers() {
        FakeClock limiter = new FakeClock();
        for (int i = 0; i < 3; i++) {
            assertDoesNotThrow(() -> limiter.hit("k", 3, Duration.ofMinutes(1)));
        }
        RateLimiter.Limited e = assertThrows(RateLimiter.Limited.class, () -> limiter.hit("k", 3, Duration.ofMinutes(1)));
        assertEquals(60, e.getRetryAfterSeconds());

        limiter.time += 60_001;
        assertDoesNotThrow(() -> limiter.hit("k", 3, Duration.ofMinutes(1)));
        // Other keys are counted separately.
        assertDoesNotThrow(() -> limiter.hit("other", 3, Duration.ofMinutes(1)));
    }

    @Test
    void repeatedWrongPasswordsAreBlockedWithRetryAfter() throws Exception {
        String email = uniqueEmail();
        signUp(email);
        for (int i = 0; i < 3; i++) {
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(body(Map.of("username", email, "password", "wrong-" + i))))
                    .andExpect(status().isUnauthorized());
        }
        // Even the right password is refused until the window passes.
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", email, "password", "password123"))))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }

    @Test
    void aSuccessfulSignInResetsTheCount() throws Exception {
        String email = uniqueEmail();
        signUp(email);
        for (int round = 0; round < 3; round++) {
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(body(Map.of("username", email, "password", "wrong"))))
                    .andExpect(status().isUnauthorized());
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(body(Map.of("username", email, "password", "password123"))))
                    .andExpect(status().isOk());
        }
    }
}
