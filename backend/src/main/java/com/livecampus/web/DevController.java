package com.livecampus.web;

import com.livecampus.config.AppProperties;
import com.livecampus.service.MailService;
import com.livecampus.service.MailService.OutboxEntry;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Development helper: shows the emails "sent" to an address. Returns 404 unless app.dev-outbox-enabled=true. */
@RestController
@RequestMapping("/api/dev")
public class DevController {
    private final MailService mail;
    private final AppProperties props;

    public DevController(MailService mail, AppProperties props) {
        this.mail = mail;
        this.props = props;
    }

    @GetMapping("/outbox")
    public List<OutboxEntry> outbox(@RequestParam String email) {
        if (!props.isDevOutboxEnabled()) {
            throw ApiException.notFound("Page");
        }
        return mail.outboxFor(email);
    }

    @GetMapping("/enabled")
    public java.util.Map<String, Boolean> enabled() {
        return java.util.Map.of("outbox", props.isDevOutboxEnabled());
    }
}
