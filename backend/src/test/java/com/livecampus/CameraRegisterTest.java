package com.livecampus;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.livecampus.config.AppProperties;
import com.livecampus.service.CameraAgentToken;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;

class CameraRegisterTest extends AbstractApiTest {
    private static final String TOKEN = "test-agent-token-0123456789abcdef";

    private org.springframework.test.web.servlet.ResultActions register(String token, Map<String, ?> body) throws Exception {
        var req = post("/api/camera/register").contentType(MediaType.APPLICATION_JSON).content(body(body));
        if (token != null) {
            req = req.header("X-Agent-Token", token);
        }
        return mvc.perform(req);
    }

    private org.springframework.test.web.servlet.ResultActions count(String key, int people) throws Exception {
        return mvc.perform(post("/api/camera/count").header("X-Camera-Key", key)
                .contentType(MediaType.APPLICATION_JSON).content(body(Map.of("people", people))));
    }

    @Test
    void theCounterCreatesItsPlaceAndCanSendCountsRightAway() throws Exception {
        String res = register(TOKEN, Map.of("name", "Food court", "type", "CANTEEN", "capacity", 50))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.created").value(true))
                .andExpect(jsonPath("$.cameraKey").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        JsonNode r = json.readTree(res);

        count(r.get("cameraKey").asText(), 20).andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Food court"))
                .andExpect(jsonPath("$.type").value("CANTEEN"))
                .andExpect(jsonPath("$.percent").value(40));
    }

    @Test
    void registeringAgainKeepsThePlaceAndReplacesTheKey() throws Exception {
        JsonNode first = json.readTree(register(TOKEN, Map.of("name", "Reading hall")).andReturn().getResponse().getContentAsString());
        JsonNode second = json.readTree(register(TOKEN, Map.of("name", "reading HALL", "type", "LIBRARY"))
                .andExpect(jsonPath("$.created").value(false)).andReturn().getResponse().getContentAsString());

        assertEquals(first.get("placeId").asLong(), second.get("placeId").asLong());
        assertNotEquals(first.get("cameraKey").asText(), second.get("cameraKey").asText());
        count(first.get("cameraKey").asText(), 1).andExpect(status().isUnauthorized());
        count(second.get("cameraKey").asText(), 1).andExpect(status().isOk()).andExpect(jsonPath("$.type").value("LIBRARY"));
    }

    @Test
    void aWrongOrMissingTokenIsRefused() throws Exception {
        register("wrong-token-wrong-token-wrong", Map.of("name", "Nope")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("BAD_AGENT_TOKEN"));
        register(null, Map.of("name", "Nope")).andExpect(status().isUnauthorized());
        register(TOKEN, Map.of("name", "")).andExpect(status().isBadRequest());
    }

    @Test
    void onlyAdminsCanSeeTheToken() throws Exception {
        mvc.perform(get("/api/admin/camera-agent-token").header("Authorization", "Bearer " + admin()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").value(TOKEN));
        mvc.perform(get("/api/admin/camera-agent-token").header("Authorization", "Bearer " + signUp(uniqueEmail())))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/camera-agent-token")).andExpect(status().isUnauthorized());
    }

    @Test
    void withoutAConfiguredTokenOneIsGeneratedAndKeptInTheDataFolder(@TempDir Path dir) throws Exception {
        AppProperties props = new AppProperties();
        props.setDataDir(dir.toString());
        String generated = new CameraAgentToken(props).value();
        Path file = dir.resolve(CameraAgentToken.FILE_NAME);
        assertTrue(generated.startsWith("lc_agent_"));
        assertEquals(generated, Files.readString(file).trim());
        // A restart reads the same token back.
        assertEquals(generated, new CameraAgentToken(props).value());
        assertTrue(new CameraAgentToken(props).matches(" " + generated + " "));

        props.setCameraAgentToken("too-short");
        assertThrows(IllegalStateException.class, () -> new CameraAgentToken(props));
    }
}
