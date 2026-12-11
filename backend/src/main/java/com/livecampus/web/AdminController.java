package com.livecampus.web;

import com.livecampus.domain.CampusEvent;
import com.livecampus.domain.Place;
import com.livecampus.domain.User;
import com.livecampus.repo.CampusEventRepository;
import com.livecampus.repo.CheckInRepository;
import com.livecampus.repo.PlaceRepository;
import com.livecampus.service.PlaceService;
import com.livecampus.web.Dtos.AdminPlace;
import com.livecampus.web.Dtos.EventDto;
import com.livecampus.web.Dtos.EventRequest;
import com.livecampus.web.Dtos.PlaceRequest;
import jakarta.validation.Valid;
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
    private final CheckInRepository checkIns;
    private final CampusEventRepository events;
    private final PlaceService placeService;

    public AdminController(PlaceRepository places, CheckInRepository checkIns, CampusEventRepository events,
                           PlaceService placeService) {
        this.places = places;
        this.checkIns = checkIns;
        this.events = events;
        this.placeService = placeService;
    }

    @GetMapping("/places")
    public List<AdminPlace> listPlaces() {
        return places.findAllByOrderByNameAsc().stream().map(AdminPlace::from).toList();
    }

    @PostMapping("/places")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminPlace createPlace(@Valid @RequestBody PlaceRequest req) {
        Place p = new Place();
        apply(p, req);
        p.setQrCode(PlaceService.newQrCode());
        AdminPlace saved = AdminPlace.from(places.save(p));
        placeService.broadcast();
        return saved;
    }

    @PutMapping("/places/{id}")
    public AdminPlace updatePlace(@PathVariable Long id, @Valid @RequestBody PlaceRequest req) {
        Place p = places.findById(id).orElseThrow(() -> ApiException.notFound("Place"));
        apply(p, req);
        AdminPlace saved = AdminPlace.from(places.save(p));
        placeService.broadcast();
        return saved;
    }

    @PostMapping("/places/{id}/regenerate-qr")
    public AdminPlace regenerateQr(@PathVariable Long id) {
        Place p = places.findById(id).orElseThrow(() -> ApiException.notFound("Place"));
        p.setQrCode(PlaceService.newQrCode());
        return AdminPlace.from(places.save(p));
    }

    @DeleteMapping("/places/{id}")
    @Transactional
    public ResponseEntity<Void> deletePlace(@PathVariable Long id) {
        Place p = places.findById(id).orElseThrow(() -> ApiException.notFound("Place"));
        checkIns.deleteByPlace(p);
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
        p.setTtlMinutes(req.ttlMinutes() != null ? req.ttlMinutes() : PlaceService.defaultTtlMinutes(req.type()));
        p.setActive(req.active() == null || req.active());
    }
}
