package com.livecampus.service;

import com.livecampus.config.AppProperties;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * The token that lets the camera counter create its own places and get their camera keys, so setting up a
 * camera only takes its stream address. Set CAMERA_AGENT_TOKEN to choose it; otherwise one is generated on
 * first start and kept in data-dir/camera-agent-token.txt, where a counter on the same computer finds it.
 */
@Service
public class CameraAgentToken {
    public static final String FILE_NAME = "camera-agent-token.txt";
    private static final Logger log = LoggerFactory.getLogger(CameraAgentToken.class);

    private final String token;

    public CameraAgentToken(AppProperties props) {
        String configured = props.getCameraAgentToken() == null ? "" : props.getCameraAgentToken().trim();
        if (!configured.isEmpty()) {
            if (configured.length() < 24) {
                throw new IllegalStateException("CAMERA_AGENT_TOKEN must be at least 24 characters.");
            }
            this.token = configured;
            return;
        }
        Path file = Paths.get(props.getDataDir()).toAbsolutePath().normalize().resolve(FILE_NAME);
        try {
            if (Files.isRegularFile(file)) {
                String saved = Files.readString(file, StandardCharsets.UTF_8).trim();
                if (saved.length() >= 24) {
                    this.token = saved;
                    return;
                }
            }
            byte[] b = new byte[24];
            new SecureRandom().nextBytes(b);
            String fresh = "lc_agent_" + Base64.getUrlEncoder().withoutPadding().encodeToString(b);
            Files.createDirectories(file.getParent());
            Files.writeString(file, fresh + System.lineSeparator(), StandardCharsets.UTF_8);
            log.info("Created the camera setup token in {}", file);
            this.token = fresh;
        } catch (IOException e) {
            throw new UncheckedIOException("Can't read or create " + file, e);
        }
    }

    public String value() {
        return token;
    }

    /** Constant-time comparison, so the token can't be guessed one character at a time. */
    public boolean matches(String candidate) {
        if (candidate == null) {
            return false;
        }
        return MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8),
                candidate.trim().getBytes(StandardCharsets.UTF_8));
    }
}
