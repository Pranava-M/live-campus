package com.livecampus;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class CheckInFlowTest extends AbstractApiTest {

    private JsonNode createPlace(String adminToken, String name, int capacity) throws Exception {
        String res = mvc.perform(post("/api/admin/places").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", name, "type", "MESS", "capacity", capacity))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.qrCode").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(res);
    }

    private int countFor(long placeId) throws Exception {
        String res = mvc.perform(get("/api/places")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        for (JsonNode p : json.readTree(res)) {
            if (p.get("id").asLong() == placeId) {
                return p.get("checkedIn").asInt();
            }
        }
        throw new AssertionError("place " + placeId + " not listed");
    }

    @Test
    void checkInMovesTheStudentAndCheckOutClearsIt() throws Exception {
        String admin = admin();
        JsonNode mess = createPlace(admin, "Mess A", 2);
        JsonNode canteen = createPlace(admin, "Canteen B", 10);
        long messId = mess.get("id").asLong();
        long canteenId = canteen.get("id").asLong();
        String student = signUp(uniqueEmail());

        // Crowd data is public, and starts with nothing checked in (no invented numbers).
        org.junit.jupiter.api.Assertions.assertEquals(0, countFor(messId));

        mvc.perform(post("/api/places/" + messId + "/check-in").header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.place.checkedIn").value(1))
                .andExpect(jsonPath("$.place.level").value("MODERATE"))
                .andExpect(jsonPath("$.expiresAt").isNotEmpty());
        org.junit.jupiter.api.Assertions.assertEquals(1, countFor(messId));

        // Checking in somewhere else moves the student: one person can only be in one place.
        mvc.perform(post("/api/places/" + canteenId + "/check-in").header("Authorization", "Bearer " + student))
                .andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertEquals(0, countFor(messId));
        org.junit.jupiter.api.Assertions.assertEquals(1, countFor(canteenId));

        mvc.perform(get("/api/me/check-in").header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.place.name").value("Canteen B"));

        mvc.perform(delete("/api/me/check-in").header("Authorization", "Bearer " + student))
                .andExpect(status().isNoContent());
        org.junit.jupiter.api.Assertions.assertEquals(0, countFor(canteenId));
        mvc.perform(get("/api/me/check-in").header("Authorization", "Bearer " + student))
                .andExpect(status().isNoContent());
    }

    @Test
    void qrCodeCheckInWorksAndNeedsLogin() throws Exception {
        JsonNode place = createPlace(admin(), "Library", 50);
        String code = place.get("qrCode").asText();
        String student = signUp(uniqueEmail());

        mvc.perform(get("/api/places/by-code/" + code)).andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Library"));
        mvc.perform(post("/api/places/by-code/" + code + "/check-in")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/places/by-code/" + code + "/check-in").header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.place.checkedIn").value(1));
        mvc.perform(get("/api/places/by-code/does-not-exist")).andExpect(status().isNotFound());
    }

    @Test
    void lostAndFoundAndEventsWork() throws Exception {
        String owner = signUp(uniqueEmail());
        String other = signUp(uniqueEmail());
        String res = mvc.perform(post("/api/lost-items").header("Authorization", "Bearer " + owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("kind", "LOST", "title", "Black calculator", "location", "Library"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.mine").value(true))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(res).get("id").asLong();

        // Somebody else cannot close or delete the post.
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .patch("/api/lost-items/" + id + "/resolve").header("Authorization", "Bearer " + other))
                .andExpect(status().isForbidden());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .patch("/api/lost-items/" + id + "/resolve").header("Authorization", "Bearer " + owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"));

        String admin = admin();
        mvc.perform(post("/api/admin/events").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("title", "Hack Night", "startsAt", "2099-01-01T10:00:00Z"))))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/events").header("Authorization", "Bearer " + owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.title=='Hack Night')]").exists());
        mvc.perform(post("/api/admin/events").header("Authorization", "Bearer " + owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("title", "Nope", "startsAt", "2099-01-01T10:00:00Z"))))
                .andExpect(status().isForbidden());
    }
}
