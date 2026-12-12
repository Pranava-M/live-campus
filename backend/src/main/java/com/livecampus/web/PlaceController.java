package com.livecampus.web;

import com.livecampus.service.PlaceService;
import com.livecampus.web.Dtos.CameraCountRequest;
import com.livecampus.web.Dtos.PlaceStatus;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PlaceController {
    private final PlaceService places;

    public PlaceController(PlaceService places) {
        this.places = places;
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
}
