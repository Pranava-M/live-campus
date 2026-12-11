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
}
