package com.livecampus;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.livecampus.service.MailService;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
abstract class AbstractApiTest {
    @Autowired
    protected MockMvc mvc;
    @Autowired
    protected ObjectMapper json;
    @Autowired
    protected MailService mail;

    /**
     * The first account ever registered becomes ADMIN. Every test shares one database, so whichever
     * test signs up first would otherwise turn its "student" into an admin, depending on the order
     * JUnit happens to run the classes in. Creating the shared admin before each test makes sure
     * admin@test.dev is always that first account.
     */
    @BeforeEach
    void ensureSharedAdminIsTheFirstAccount() throws Exception {
        admin();
    }

    protected String body(Object o) throws Exception {
        return json.writeValueAsString(o);
    }

    protected String uniqueEmail() {
        return "u" + UUID.randomUUID().toString().substring(0, 8) + "@test.dev";
    }

    protected String verificationToken(String email) {
        return tokenFromLatestEmail(email, "/verify");
    }

    /** The token in the newest email to this address whose link goes to the given page. */
    protected String tokenFromLatestEmail(String email, String page) {
        String text = mail.outboxFor(email).stream().map(e -> e.body()).filter(b -> b.contains(page + "?token="))
                .findFirst().orElseThrow(() -> new AssertionError("No " + page + " email for " + email));
        Matcher m = Pattern.compile(Pattern.quote(page) + "\\?token=([A-Za-z0-9_-]+)").matcher(text);
        if (!m.find()) {
            throw new AssertionError("No verification link in email: " + text);
        }
        return m.group(1);
    }

    private static final java.util.concurrent.atomic.AtomicInteger ROLL = new java.util.concurrent.atomic.AtomicInteger(10000);

    protected String uniqueRoll() {
        return "CB.EN.U4CSE" + ROLL.incrementAndGet();
    }

    /** Registers, verifies and returns a JWT for the account. */
    protected String signUp(String email) throws Exception {
        return signUp(email, uniqueRoll());
    }

    protected String signUp(String email, String rollNumber) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Test User", "rollNumber", rollNumber, "email", email,
                                "password", "password123"))))
                .andExpect(status().isCreated());
        String res = mvc.perform(post("/api/auth/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("token", verificationToken(email)))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode node = json.readTree(res);
        return node.get("token").asText();
    }

    protected String admin() throws Exception {
        // The admin account is shared by every test in the context, so sign up once and log in afterwards.
        var login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "admin@test.dev", "password", "password123"))))
                .andReturn().getResponse();
        if (login.getStatus() == 200) {
            return json.readTree(login.getContentAsString()).get("token").asText();
        }
        return signUp("admin@test.dev");
    }
}
