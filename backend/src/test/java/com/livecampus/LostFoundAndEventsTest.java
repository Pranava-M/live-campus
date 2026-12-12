package com.livecampus;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;

class LostFoundAndEventsTest extends AbstractApiTest {

    @Test
    void onlyAdminsPostLostAndFoundAndEvents() throws Exception {
        String student = signUp(uniqueEmail());
        String admin = admin();

        mvc.perform(post("/api/admin/lost-items").header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("kind", "FOUND", "title", "Blue bottle"))))
                .andExpect(status().isForbidden());

        String res = mvc.perform(post("/api/admin/lost-items").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("kind", "FOUND", "title", "Black calculator", "location", "Library",
                                "contactNote", "Collect from the admin office"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.photoUrl").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(res).get("id").asLong();

        // Students can read, but not change.
        mvc.perform(get("/api/lost-items").header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.title=='Black calculator')]").exists());
        mvc.perform(patch("/api/admin/lost-items/" + id + "/resolve").header("Authorization", "Bearer " + student))
                .andExpect(status().isForbidden());
        mvc.perform(patch("/api/admin/lost-items/" + id + "/resolve").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"));

        mvc.perform(post("/api/admin/events").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("title", "Hack Night", "startsAt", "2099-01-01T10:00:00Z"))))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/events").header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.title=='Hack Night')]").exists());
        mvc.perform(post("/api/admin/events").header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("title", "Nope", "startsAt", "2099-01-01T10:00:00Z"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void photosMustBeRealImagesAndAreServedBack() throws Exception {
        String admin = admin();
        String res = mvc.perform(post("/api/admin/lost-items").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("kind", "FOUND", "title", "Umbrella"))))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(res).get("id").asLong();

        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};
        String withPhoto = mvc.perform(multipart("/api/admin/lost-items/" + id + "/photo")
                        .file(new MockMultipartFile("file", "photo.png", "image/png", png))
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photoUrl").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String url = json.readTree(withPhoto).get("photoUrl").asText();

        mvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"))
                .andExpect(content().bytes(png));

        // A text file renamed to .jpg is refused.
        mvc.perform(multipart("/api/admin/lost-items/" + id + "/photo")
                        .file(new MockMultipartFile("file", "evil.jpg", "image/jpeg", "<script>".getBytes()))
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/files/not-a-photo.png")).andExpect(status().isNotFound());

        mvc.perform(delete("/api/admin/lost-items/" + id).header("Authorization", "Bearer " + admin))
                .andExpect(status().isNoContent());
        mvc.perform(get(url)).andExpect(status().isNotFound());
    }
}
