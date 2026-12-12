package com.livecampus;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class AuthFlowTest extends AbstractApiTest {

    @Test
    void signUpRequiresEmailVerificationBeforeLogin() throws Exception {
        String email = uniqueEmail();
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Asha", "rollNumber", uniqueRoll(), "email", email, "password", "password123"))))
                .andExpect(status().isCreated());

        // Not verified yet: login is refused with a specific code the UI can react to.
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email, "password", "password123"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));

        String token = verificationToken(email);
        mvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", token))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.emailVerified").value(true))
                .andExpect(jsonPath("$.token").isNotEmpty());

        // A verification link works only once.
        mvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", token))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TOKEN"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email, "password", "password123"))))
                .andExpect(status().isOk());
    }

    @Test
    void rejectsDuplicateEmailWeakPasswordAndWrongCredentials() throws Exception {
        String email = uniqueEmail();
        signUp(email);

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Dup", "rollNumber", uniqueRoll(), "email", email.toUpperCase(), "password", "password123"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Weak", "rollNumber", uniqueRoll(), "email", uniqueEmail(), "password", "short"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"))
                .andExpect(jsonPath("$.fields.password").exists());

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email, "password", "wrong-password"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void signsInWithRollNumberInAnyCaseAndRejectsADuplicateRollNumber() throws Exception {
        String email = uniqueEmail();
        String roll = uniqueRoll();
        signUp(email, roll);

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", roll.toLowerCase(), "password", "password123"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.rollNumber").value(roll))
                .andExpect(jsonPath("$.user.email").value(email));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("username", email, "password", "password123"))))
                .andExpect(status().isOk());

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Copy", "rollNumber", roll, "email", uniqueEmail(),
                                "password", "password123"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROLL_TAKEN"));

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Bad", "rollNumber", "no spaces allowed", "email", uniqueEmail(),
                                "password", "password123"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.rollNumber").exists());
    }

    @Test
    void resendIssuesANewLinkAndInvalidatesTheOldOne() throws Exception {
        String email = uniqueEmail();
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(body(Map.of("name", "Ravi", "rollNumber", uniqueRoll(), "email", email, "password", "password123"))));
        String first = verificationToken(email);

        mvc.perform(post("/api/auth/resend").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email))))
                .andExpect(status().isAccepted());
        // Unknown addresses get the same answer so accounts cannot be discovered.
        mvc.perform(post("/api/auth/resend").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", uniqueEmail()))))
                .andExpect(status().isAccepted());

        mvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", first))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", verificationToken(email)))))
                .andExpect(status().isOk());
    }

    @Test
    void protectedRoutesNeedATokenAndAdminRoutesNeedTheAdminRole() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/lost-items")).andExpect(status().isUnauthorized());

        String student = signUp(uniqueEmail());
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("STUDENT"));
        mvc.perform(get("/api/admin/places").header("Authorization", "Bearer " + student))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/places").header("Authorization", "Bearer " + admin()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/me").header("Authorization", "Bearer not-a-real-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void profileCanBeUpdatedAndPasswordChanged() throws Exception {
        String email = uniqueEmail();
        String token = signUp(email);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/me")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "New Name", "department", "CSE", "yearOfStudy", 3))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("New Name"))
                .andExpect(jsonPath("$.yearOfStudy").value(3));

        mvc.perform(post("/api/me/password").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("currentPassword", "wrong-one", "newPassword", "newpassword1"))))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/me/password").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("currentPassword", "password123", "newPassword", "newpassword1"))))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", email, "password", "newpassword1"))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/dev/outbox").param("account", email)).andExpect(jsonPath("$", hasSize(1)));
    }
}
