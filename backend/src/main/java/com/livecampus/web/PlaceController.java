package com.livecampus.web;

import com.livecampus.domain.Place;
import com.livecampus.domain.PlaceType;
import com.livecampus.repo.PlaceRepository;
import com.livecampus.security.RateLimiter;
import com.livecampus.service.CameraAgentToken;
import com.livecampus.service.PlaceService;
import com.livecampus.web.Dtos.CameraCountRequest;
import com.livecampus.web.Dtos.CameraRegisterRequest;
import com.livecampus.web.Dtos.CameraRegisterResponse;
import com.livecampus.web.Dtos.PlaceStatus;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PlaceController {
    private final PlaceService places;
    private final PlaceRepository placeRepo;
    private final CameraAgentToken agentToken;
    private final RateLimiter limiter;

    public PlaceController(PlaceService places, PlaceRepository placeRepo, CameraAgentToken agentToken,
                           RateLimiter limiter) {
        this.places = places;
        this.placeRepo = placeRepo;
        this.agentToken = agentToken;
        this.limiter = limiter;
    }

    /** Everyone can see the crowd levels. */
    @GetMapping("/api/places")
    public List<PlaceStatus> list() {
        return places.snapshot();
    }

    /**
     * The camera counter program reports how many people a camera sees. No account: the place's
     * secret camera key, sent in the X-Camera-Key header, is the permission.
     */
    @PostMapping("/api/camera/count")
    public PlaceStatus count(@RequestHeader(value = "X-Camera-Key", required = false) String key,
                             @Valid @RequestBody CameraCountRequest req) {
        PlaceStatus st = places.recordCount(key, req.people());
        places.broadcast();
        return st;
    }

    /**
     * The camera counter sets itself up: it names a place, which is created the first time, and gets a fresh
     * camera key for it. The camera setup token in X-Agent-Token is the permission. Every call replaces the
     * key, so only the counter that registered last can send counts for that place.
     */
    @PostMapping("/api/camera/register")
    @Transactional
    public CameraRegisterResponse register(@RequestHeader(value = "X-Agent-Token", required = false) String token,
                                           @Valid @RequestBody CameraRegisterRequest req, HttpServletRequest http) {
        limiter.hit("agent:" + http.getRemoteAddr(), 30, Duration.ofMinutes(1));
        if (!agentToken.matches(token)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "BAD_AGENT_TOKEN",
                    "The camera setup token isn't valid. Copy it from Admin > Places.");
        }
        String name = req.name().trim();
        Place p = placeRepo.findFirstByNameIgnoreCase(name).orElse(null);
        boolean created = p == null;
        if (created) {
            p = new Place();
            p.setName(name);
            p.setType(req.type() != null ? req.type() : PlaceType.OTHER);
        } else if (req.type() != null) {
            p.setType(req.type());
        }
        if (req.location() != null && !req.location().isBlank()) {
            p.setLocation(req.location().trim());
        }
        if (req.capacity() != null) {
            p.setCapacity(req.capacity());
        }
        String key = PlaceService.newCameraKey();
        p.setCameraKeyHash(PlaceService.hashKey(key));
        p = placeRepo.save(p);
        places.broadcast();
        return new CameraRegisterResponse(p.getId(), p.getName(), created, key);
    }

    /** Admins can copy the setup token, for a counter that runs on another computer. */
    @GetMapping("/api/admin/camera-agent-token")
    public Map<String, String> agentToken() {
        return Map.of("token", agentToken.value());
    }
}
