package com.livecampus.config;

import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Getter
@Setter
@ConfigurationProperties(prefix = "app")
public class AppProperties {
    private String jwtSecret = "";
    private long jwtTtlMinutes = 10080;
    private String frontendUrl = "http://localhost:5173";
    private List<String> corsOrigins = new ArrayList<>();
    private String mailFrom = "no-reply@livecampus.local";
    private List<String> allowedEmailDomains = new ArrayList<>();
    private List<String> adminEmails = new ArrayList<>();
    private boolean devOutboxEnabled = false;
    /** Where uploaded lost-and-found photos are kept. */
    private String uploadDir = "./data/uploads";
    private RateLimit rateLimit = new RateLimit();

    /** Attempts allowed per window, counted per network address (and per account where it applies). */
    @Getter
    @Setter
    public static class RateLimit {
        /** Sign-in attempts per address and username, per 15 minutes. */
        private int loginMax = 10;
        /** New accounts per address, per hour. */
        private int registerMax = 20;
        /** Verification or reset emails per account, per hour. */
        private int mailMax = 5;
        /** Location updates per shuttle, per minute. */
        private int shuttleUpdatesPerMinute = 60;
    }
}
