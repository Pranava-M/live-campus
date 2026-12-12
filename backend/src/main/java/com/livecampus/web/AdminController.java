package com.livecampus.web;

import com.livecampus.domain.CampusEvent;
import com.livecampus.domain.Place;
import com.livecampus.domain.User;
import com.livecampus.repo.CampusEventRepository;
import com.livecampus.repo.PlaceRepository;
import com.livecampus.service.PlaceService;
import com.livecampus.web.Dtos.AdminPlace;
import com.livecampus.web.Dtos.CameraKeyResponse;
import com.livecampus.web.Dtos.EventDto;
import com.livecampus.web.Dtos.EventRequest;
import com.livecampus.web.Dtos.PlaceRequest;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Everything under /api/admin requires the ADMIN role (see SecurityConfig). */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final PlaceRepository places;
    private final CampusEventRepository events;
    private final PlaceService placeService;

    public AdminController(PlaceRepository places, CampusEventRepository events,
                           PlaceService placeService) {
        this.places = places;
        this.events = events;
        this.placeService = placeService;
    }

    @GetMapping("/places")
    public List<AdminPlace> listPlaces() {
        Instant now = Instant.now();
        return places.findAllByOrderByNameAsc().stream().map(p -> AdminPlace.from(p, now)).toList();
    }

    /** Creates the place and its camera key. The key is in this response only; copy it into the camera counter. */
    @PostMapping("/places")
    @ResponseStatus(HttpStatus.CREATED)
    public CameraKeyResponse createPlace(@Valid @RequestBody PlaceRequest req) {
        Place p = new Place();
        apply(p, req);
        String key = PlaceService.newCameraKey();
        p.setCameraKeyHash(PlaceService.hashKey(key));
        CameraKeyResponse res = new CameraKeyResponse(AdminPlace.from(places.save(p), Instant.now()), key);
        placeService.broadcast();
        return res;
    }

    @PutMapping("/places/{id}")
    public AdminPlace updatePlace(@PathVariable Long id, @Valid @RequestBody PlaceRequest req) {
        Place p = places.findById(id).orElseThrow(() -> ApiException.notFound("Place"));
        apply(p, req);
        AdminPlace saved = AdminPlace.from(places.save(p), Instant.now());
        placeService.broadcast();
        return saved;
    }

    /** Makes a new camera key. The old key stops working at once. */
    @PostMapping("/places/{id}/camera-key")
    public CameraKeyResponse newCameraKey(@PathVariable Long id) {
        Place p = places.findById(id).orElseThrow(() -> ApiException.notFound("Place"));
        String key = PlaceService.newCameraKey();
        p.setCameraKeyHash(PlaceService.hashKey(key));
        return new CameraKeyResponse(AdminPlace.from(places.save(p), Instant.now()), key);
    }

    @DeleteMapping("/places/{id}")
    public ResponseEntity<Void> deletePlace(@PathVariable Long id) {
        Place p = places.findById(id).orElseThrow(() -> ApiException.notFound("Place"));
        places.delete(p);
        placeService.broadcast();
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/events")
    @ResponseStatus(HttpStatus.CREATED)
    public EventDto createEvent(@AuthenticationPrincipal User admin, @Valid @RequestBody EventRequest req) {
        CampusEvent e = new CampusEvent();
        e.setTitle(req.title().trim());
        e.setDescription(req.description());
        e.setLocation(req.location());
        e.setStartsAt(req.startsAt());
        e.setCreatedBy(admin);
        return EventDto.from(events.save(e));
    }

    @DeleteMapping("/events/{id}")
    public ResponseEntity<Void> deleteEvent(@PathVariable Long id) {
        CampusEvent e = events.findById(id).orElseThrow(() -> ApiException.notFound("Event"));
        events.delete(e);
        return ResponseEntity.noContent().build();
    }

    private void apply(Place p, PlaceRequest req) {
        p.setName(req.name().trim());
        p.setType(req.type());
        p.setLocation(req.location());
        p.setCapacity(req.capacity());
        p.setActive(req.active() == null || req.active());
    }
}
