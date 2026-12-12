package com.livecampus;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class PasswordResetTest extends AbstractApiTest {

    @Test
    void resetByRollNumberChangesThePasswordOnceAndSignsIn() throws Exception {
        String email = uniqueEmail();
        String roll = uniqueRoll();
        signUp(email, roll);

        mvc.perform(post("/api/auth/forgot").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", roll))))
                .andExpect(status().isAccepted());
        String token = tokenFromLatestEmail(email, "/reset-password");

        mvc.perform(post("/api/auth/reset").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", token, "password", "short"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.password").exists());

        mvc.perform(post("/api/auth/reset").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", token, "password", "brand-new-pass"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(email));

        // The link works once.
        mvc.perform(post("/api/auth/reset").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", token, "password", "another-pass-1"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TOKEN"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", email, "password", "password123"))))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", roll, "password", "brand-new-pass"))))
                .andExpect(status().isOk());
    }

    @Test
    void unknownAccountsGetTheSameAnswer() throws Exception {
        mvc.perform(post("/api/auth/forgot").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", "nobody@test.dev"))))
                .andExpect(status().isAccepted());
        mvc.perform(post("/api/auth/forgot").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", "CB.EN.U4XXX00000"))))
                .andExpect(status().isAccepted());
    }

    @Test
    void resettingAlsoVerifiesTheEmail() throws Exception {
        String email = uniqueEmail();
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(body(Map.of("name", "Unverified", "rollNumber", uniqueRoll(), "email", email,
                        "password", "password123"))));
        mvc.perform(post("/api/auth/forgot").contentType(MediaType.APPLICATION_JSON)
                .content(body(Map.of("username", email))));
        mvc.perform(post("/api/auth/reset").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", tokenFromLatestEmail(email, "/reset-password"),
                                "password", "password456"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.emailVerified").value(true));
    }
}
