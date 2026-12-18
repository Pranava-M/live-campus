package com.livecampus.config;

import java.util.ArrayList;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public class AppProperties {
    private String jwtSecret = "";
    private long jwtTtlMinutes = 10080;
    private String frontendUrl = "http://localhost:5180";
    private List<String> corsOrigins = new ArrayList<>();
    private String mailFrom = "no-reply@livecampus.local";
    private List<String> allowedEmailDomains = new ArrayList<>();
    private List<String> adminEmails = new ArrayList<>();
    private boolean devOutboxEnabled = false;
    /** Where uploaded lost-and-found photos are kept. */
    private String uploadDir = "./data/uploads";
    private RateLimit rateLimit = new RateLimit();
    /** Folder for local data: the H2 database, photos and the camera setup token. */
    private String dataDir = "./data";
    /**
     * Lets the camera counter create its places by itself. Empty = one is generated on first start and kept in
     * data-dir/camera-agent-token.txt, where a counter on the same computer reads it.
     */
    private String cameraAgentToken = "";

    public String getDataDir() {
        return dataDir;
    }

    public void setDataDir(String dataDir) {
        this.dataDir = dataDir;
    }

    public String getCameraAgentToken() {
        return cameraAgentToken;
    }

    public void setCameraAgentToken(String cameraAgentToken) {
        this.cameraAgentToken = cameraAgentToken;
    }

    /** Attempts allowed per window, counted per network address (and per account where it applies). */
    public static class RateLimit {
        /** Sign-in attempts per address and username, per 15 minutes. */
        private int loginMax = 10;
        /** New accounts per address, per hour. */
        private int registerMax = 20;
        /** Verification or reset emails per account, per hour. */
        private int mailMax = 5;
        /** Location updates per shuttle, per minute. */
        private int shuttleUpdatesPerMinute = 60;
        /** People counts per camera, per minute. */
        private int cameraUpdatesPerMinute = 60;

        public int getCameraUpdatesPerMinute() {
            return cameraUpdatesPerMinute;
        }

        public void setCameraUpdatesPerMinute(int cameraUpdatesPerMinute) {
            this.cameraUpdatesPerMinute = cameraUpdatesPerMinute;
        }

        public int getLoginMax() {
            return loginMax;
        }

        public void setLoginMax(int loginMax) {
            this.loginMax = loginMax;
        }

        public int getRegisterMax() {
            return registerMax;
        }

        public void setRegisterMax(int registerMax) {
            this.registerMax = registerMax;
        }

        public int getMailMax() {
            return mailMax;
        }

        public void setMailMax(int mailMax) {
            this.mailMax = mailMax;
        }

        public int getShuttleUpdatesPerMinute() {
            return shuttleUpdatesPerMinute;
        }

        public void setShuttleUpdatesPerMinute(int shuttleUpdatesPerMinute) {
            this.shuttleUpdatesPerMinute = shuttleUpdatesPerMinute;
        }
    }

    public String getJwtSecret() {
        return jwtSecret;
    }

    public void setJwtSecret(String jwtSecret) {
        this.jwtSecret = jwtSecret;
    }

    public long getJwtTtlMinutes() {
        return jwtTtlMinutes;
    }

    public void setJwtTtlMinutes(long jwtTtlMinutes) {
        this.jwtTtlMinutes = jwtTtlMinutes;
    }

    public String getFrontendUrl() {
        return frontendUrl;
    }

    public void setFrontendUrl(String frontendUrl) {
        this.frontendUrl = frontendUrl;
    }

    public List<String> getCorsOrigins() {
        return corsOrigins;
    }

    public void setCorsOrigins(List<String> corsOrigins) {
        this.corsOrigins = corsOrigins;
    }

    public String getMailFrom() {
        return mailFrom;
    }

    public void setMailFrom(String mailFrom) {
        this.mailFrom = mailFrom;
    }

    public List<String> getAllowedEmailDomains() {
        return allowedEmailDomains;
    }

    public void setAllowedEmailDomains(List<String> allowedEmailDomains) {
        this.allowedEmailDomains = allowedEmailDomains;
    }

    public List<String> getAdminEmails() {
        return adminEmails;
    }

    public void setAdminEmails(List<String> adminEmails) {
        this.adminEmails = adminEmails;
    }

    public boolean isDevOutboxEnabled() {
        return devOutboxEnabled;
    }

    public void setDevOutboxEnabled(boolean devOutboxEnabled) {
        this.devOutboxEnabled = devOutboxEnabled;
    }

    public String getUploadDir() {
        return uploadDir;
    }

    public void setUploadDir(String uploadDir) {
        this.uploadDir = uploadDir;
    }

    public RateLimit getRateLimit() {
        return rateLimit;
    }

    public void setRateLimit(RateLimit rateLimit) {
        this.rateLimit = rateLimit;
    }
}
