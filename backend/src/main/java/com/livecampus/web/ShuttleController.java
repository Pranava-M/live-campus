package com.livecampus.web;

import com.livecampus.domain.Shuttle;
import com.livecampus.repo.ShuttleRepository;
import com.livecampus.service.ShuttleService;
import com.livecampus.service.ShuttleService.ShuttleStatus;
import com.livecampus.web.Dtos.AdminShuttle;
import com.livecampus.web.Dtos.PositionRequest;
import com.livecampus.web.Dtos.ShuttleRequest;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ShuttleController {
    private final ShuttleService service;
    private final ShuttleRepository shuttles;

    public ShuttleController(ShuttleService service, ShuttleRepository shuttles) {
        this.service = service;
        this.shuttles = shuttles;
    }

    // ---- everyone ----

    @GetMapping("/api/shuttles")
    public List<ShuttleStatus> list() {
        return service.snapshot();
    }

    // ---- driver, with the secret link ----

    @GetMapping("/api/drive/{token}")
    public Map<String, Object> driver(@PathVariable String token) {
        Shuttle s = service.byToken(token);
        return Map.of("name", s.getName(), "route", s.getRoute() == null ? "" : s.getRoute());
    }

    @PostMapping("/api/drive/{token}/position")
    public ShuttleStatus position(@PathVariable String token, @Valid @RequestBody PositionRequest req) {
        ShuttleStatus st = service.updatePosition(token, req.latitude(), req.longitude(), req.accuracy());
        service.broadcast();
        return st;
    }

    @DeleteMapping("/api/drive/{token}/position")
    public ResponseEntity<Void> stop(@PathVariable String token) {
        service.stopSharing(token);
        service.broadcast();
        return ResponseEntity.noContent().build();
    }

    // ---- admins ----

    @GetMapping("/api/admin/shuttles")
    public List<AdminShuttle> adminList() {
        Instant now = Instant.now();
        return shuttles.findAllByOrderByNameAsc().stream().map(s -> AdminShuttle.from(s, now)).toList();
    }

    @PostMapping("/api/admin/shuttles")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminShuttle create(@Valid @RequestBody ShuttleRequest req) {
        Shuttle s = new Shuttle();
        s.setName(req.name().trim());
        s.setRoute(blankToNull(req.route()));
        s.setDriveToken(ShuttleService.newToken());
        AdminShuttle saved = AdminShuttle.from(shuttles.save(s), Instant.now());
        service.broadcast();
        return saved;
    }

    @PutMapping("/api/admin/shuttles/{id}")
    public AdminShuttle update(@PathVariable Long id, @Valid @RequestBody ShuttleRequest req) {
        Shuttle s = load(id);
        s.setName(req.name().trim());
        s.setRoute(blankToNull(req.route()));
        AdminShuttle saved = AdminShuttle.from(shuttles.save(s), Instant.now());
        service.broadcast();
        return saved;
    }

    /** Makes a new driver link. The old link stops working at once. */
    @PostMapping("/api/admin/shuttles/{id}/new-link")
    public AdminShuttle newLink(@PathVariable Long id) {
        Shuttle s = load(id);
        s.setDriveToken(ShuttleService.newToken());
        return AdminShuttle.from(shuttles.save(s), Instant.now());
    }

    @DeleteMapping("/api/admin/shuttles/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        shuttles.delete(load(id));
        service.broadcast();
        return ResponseEntity.noContent().build();
    }

    private Shuttle load(Long id) {
        return shuttles.findById(id).orElseThrow(() -> ApiException.notFound("Shuttle"));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
