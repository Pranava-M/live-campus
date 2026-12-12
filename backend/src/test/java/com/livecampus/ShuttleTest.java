package com.livecampus;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.livecampus.domain.Shuttle;
import com.livecampus.service.ShuttleService;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class ShuttleTest extends AbstractApiTest {

    @Test
    void driverLinkSharesLocationAndStopHidesIt() throws Exception {
        String admin = admin();
        String created = mvc.perform(post("/api/admin/shuttles").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Bus 1", "route", "Main gate to hostels"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.live").value(false))
                .andReturn().getResponse().getContentAsString();
        JsonNode shuttle = json.readTree(created);
        String token = shuttle.get("driveToken").asText();
        long id = shuttle.get("id").asLong();

        // Not shared yet: no position is shown.
        mvc.perform(get("/api/shuttles"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==" + id + ")].live").value(false));

        mvc.perform(get("/api/drive/" + token)).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Bus 1"));
        mvc.perform(post("/api/drive/" + token + "/position").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("latitude", 10.9027, "longitude", 76.9006, "accuracy", 12))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.live").value(true));
        mvc.perform(get("/api/shuttles"))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].latitude").value(10.9027));

        // Bad coordinates and wrong links are refused.
        mvc.perform(post("/api/drive/" + token + "/position").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("latitude", 123, "longitude", 0))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/drive/wrong-token/position").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("latitude", 1, "longitude", 1))))
                .andExpect(status().isNotFound());

        mvc.perform(delete("/api/drive/" + token + "/position")).andExpect(status().isNoContent());
        mvc.perform(get("/api/shuttles"))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].live").value(false));

        // A new link stops the old one.
        mvc.perform(post("/api/admin/shuttles/" + id + "/new-link").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
        mvc.perform(get("/api/drive/" + token)).andExpect(status().isNotFound());
    }

    @Test
    void studentsCannotManageShuttles() throws Exception {
        String student = signUp(uniqueEmail());
        mvc.perform(post("/api/admin/shuttles").header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Nope"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void oldPositionsAreHidden() {
        Shuttle s = new Shuttle();
        s.setName("Bus");
        s.setLatitude(1.0);
        s.setLongitude(2.0);
        Instant now = Instant.now();
        s.setPositionAt(now.minus(Duration.ofMinutes(5)));
        var stale = ShuttleService.status(s, now);
        assertFalse(stale.live());
        assertNull(stale.latitude());

        s.setPositionAt(now.minus(Duration.ofSeconds(20)));
        assertTrue(ShuttleService.status(s, now).live());
    }
}
