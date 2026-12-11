package com.livecampus.web;

import com.livecampus.repo.CampusEventRepository;
import com.livecampus.web.Dtos.EventDto;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/events")
public class EventController {
    private final CampusEventRepository events;

    public EventController(CampusEventRepository events) {
        this.events = events;
    }

    /** Upcoming events, plus anything that started within the last two hours. */
    @GetMapping
    public List<EventDto> upcoming() {
        return events.findByStartsAtAfterOrderByStartsAtAsc(Instant.now().minus(Duration.ofHours(2)))
                .stream().map(EventDto::from).toList();
    }
}
