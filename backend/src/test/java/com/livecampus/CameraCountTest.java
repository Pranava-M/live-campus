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

class CameraCountTest extends AbstractApiTest {

    /** Returns the response with the place and its one-time camera key. */
    private JsonNode createPlace(String adminToken, String name, Integer capacity) throws Exception {
        var body = capacity == null ? Map.of("name", name, "type", "MESS") : Map.of("name", name, "type", "MESS", "capacity", capacity);
        String res = mvc.perform(post("/api/admin/places").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cameraKey").isNotEmpty())
                .andExpect(jsonPath("$.place.hasCamera").value(true))
                .andExpect(jsonPath("$.place.live").value(false))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(res);
    }

    private JsonNode placeInList(long id) throws Exception {
        String res = mvc.perform(get("/api/places")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        for (JsonNode p : json.readTree(res)) {
            if (p.get("id").asLong() == id) {
                return p;
            }
        }
        throw new AssertionError("place " + id + " not listed");
    }

    private org.springframework.test.web.servlet.ResultActions count(String key, int people) throws Exception {
        return mvc.perform(post("/api/camera/count").header("X-Camera-Key", key)
                .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("people", people))));
    }

    @Test
    void aPlaceShowsNoDataUntilItsCameraReports() throws Exception {
        JsonNode created = createPlace(admin(), "Mess A", 40);
        long id = created.get("place").get("id").asLong();

        // Nothing is invented: no camera count yet means no number.
        JsonNode before = placeInList(id);
        org.junit.jupiter.api.Assertions.assertFalse(before.get("live").asBoolean());
        org.junit.jupiter.api.Assertions.assertTrue(before.get("people").isNull());
        org.junit.jupiter.api.Assertions.assertEquals("NO_DATA", before.get("level").asText());

        count(created.get("cameraKey").asText(), 18)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.people").value(18))
                .andExpect(jsonPath("$.level").value("MODERATE"))
                .andExpect(jsonPath("$.percent").value(45));

        JsonNode after = placeInList(id);
        org.junit.jupiter.api.Assertions.assertTrue(after.get("live").asBoolean());
        org.junit.jupiter.api.Assertions.assertEquals(18, after.get("people").asInt());
        org.junit.jupiter.api.Assertions.assertFalse(after.get("countAt").isNull());
    }

    @Test
    void wrongOrMissingKeysAndBadCountsAreRefused() throws Exception {
        JsonNode created = createPlace(admin(), "Library", null);
        String key = created.get("cameraKey").asText();

        count("lc_cam_not-a-real-key", 3).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("BAD_CAMERA_KEY"));
        mvc.perform(post("/api/camera/count").contentType(MediaType.APPLICATION_JSON).content(body(Map.of("people", 3))))
                .andExpect(status().isUnauthorized());
        count(key, -1).andExpect(status().isBadRequest());
        count(key, 100001).andExpect(status().isBadRequest());

        // Without a capacity only activity is shown.
        count(key, 7).andExpect(status().isOk()).andExpect(jsonPath("$.level").value("ACTIVE"))
                .andExpect(jsonPath("$.percent").doesNotExist());
        count(key, 0).andExpect(status().isOk()).andExpect(jsonPath("$.level").value("EMPTY"));
    }

    @Test
    void aNewCameraKeyReplacesTheOldOne() throws Exception {
        String admin = admin();
        JsonNode created = createPlace(admin, "Canteen", 20);
        String oldKey = created.get("cameraKey").asText();
        long id = created.get("place").get("id").asLong();

        String res = mvc.perform(post("/api/admin/places/" + id + "/camera-key").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String newKey = json.readTree(res).get("cameraKey").asText();
        org.junit.jupiter.api.Assertions.assertNotEquals(oldKey, newKey);

        count(oldKey, 5).andExpect(status().isUnauthorized());
        count(newKey, 5).andExpect(status().isOk());

        // The key is never shown again in the place list.
        mvc.perform(get("/api/admin/places").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].cameraKey").doesNotExist());

        mvc.perform(delete("/api/admin/places/" + id).header("Authorization", "Bearer " + admin))
                .andExpect(status().isNoContent());
        count(newKey, 5).andExpect(status().isUnauthorized());
    }

    @Test
    void studentsCannotCreatePlacesOrSeeKeys() throws Exception {
        String student = signUp(uniqueEmail());
        mvc.perform(post("/api/admin/places").header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("name", "X", "type", "MESS"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/places").header("Authorization", "Bearer " + student))
                .andExpect(status().isForbidden());
    }
}
