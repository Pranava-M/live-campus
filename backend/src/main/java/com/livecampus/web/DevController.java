package com.livecampus.web;

import com.livecampus.config.AppProperties;
import com.livecampus.domain.User;
import com.livecampus.service.AuthService;
import com.livecampus.service.MailService;
import com.livecampus.service.MailService.OutboxEntry;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Development helper: shows the emails "sent" to an account, so links work without a mail server.
 * Returns 404 unless app.dev-outbox-enabled=true.
 */
@RestController
@RequestMapping("/api/dev")
public class DevController {
    private final MailService mail;
    private final AuthService auth;
    private final AppProperties props;

    public DevController(MailService mail, AuthService auth, AppProperties props) {
        this.mail = mail;
        this.auth = auth;
        this.props = props;
    }

    /** account is an email address or a roll number. */
    @GetMapping("/outbox")
    public List<OutboxEntry> outbox(@RequestParam String account) {
        if (!props.isDevOutboxEnabled()) {
            throw ApiException.notFound("Page");
        }
        String email = account.contains("@") ? account : auth.findByUsername(account).map(User::getEmail).orElse("");
        return email.isEmpty() ? List.of() : mail.outboxFor(email);
    }

    @GetMapping("/enabled")
    public Map<String, Boolean> enabled() {
        return Map.of("outbox", props.isDevOutboxEnabled());
    }
}
