package com.livecampus.web;

import com.livecampus.domain.Place;
import com.livecampus.domain.User;
import com.livecampus.service.PlaceService;
import com.livecampus.web.Dtos.CheckInInfo;
import com.livecampus.web.Dtos.PlaceStatus;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/places")
public class PlaceController {
    private final PlaceService places;

    public PlaceController(PlaceService places) {
        this.places = places;
    }

    @GetMapping
    public List<PlaceStatus> list() {
        return places.snapshot();
    }

    @GetMapping("/by-code/{code}")
    public PlaceStatus byCode(@PathVariable String code) {
        return places.statusOf(places.getActiveByCode(code));
    }

    @PostMapping("/{id}/check-in")
    public CheckInInfo checkIn(@AuthenticationPrincipal User user, @PathVariable Long id) {
        return doCheckIn(user, places.getActive(id));
    }

    @PostMapping("/by-code/{code}/check-in")
    public CheckInInfo checkInByCode(@AuthenticationPrincipal User user, @PathVariable String code) {
        return doCheckIn(user, places.getActiveByCode(code));
    }

    private CheckInInfo doCheckIn(User user, Place place) {
        CheckInInfo info = places.checkIn(user, place);
        places.broadcast();
        return info;
    }
}
