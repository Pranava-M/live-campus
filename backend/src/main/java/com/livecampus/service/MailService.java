package com.livecampus.service;

import com.livecampus.config.AppProperties;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Sends email through SMTP when SPRING_MAIL_HOST is configured. In development
 * (app.dev-outbox-enabled=true) every message is also kept in memory so the
 * verification link can be opened without any mail server.
 */
@Service
public class MailService {
    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    public record OutboxEntry(long id, String to, String subject, String body, Instant sentAt) {}

    private final ConcurrentLinkedDeque<OutboxEntry> outbox = new ConcurrentLinkedDeque<>();
    private final AtomicLong seq = new AtomicLong();
    private final AppProperties props;
    private final JavaMailSender sender;

    public MailService(AppProperties props, ObjectProvider<JavaMailSender> senderProvider) {
        this.props = props;
        this.sender = senderProvider.getIfAvailable();
    }

    public void send(String to, String subject, String body) {
        if (props.isDevOutboxEnabled()) {
            outbox.addFirst(new OutboxEntry(seq.incrementAndGet(), to, subject, body, Instant.now()));
            while (outbox.size() > 100) {
                outbox.removeLast();
            }
        }
        if (sender == null) {
            log.info("Email to {} was not delivered by SMTP (SPRING_MAIL_HOST is not set): {}", to, subject);
            return;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(props.getMailFrom());
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(body);
            sender.send(msg);
        } catch (MailException e) {
            log.warn("Could not send email to {}: {}", to, e.getMessage());
        }
    }

    public List<OutboxEntry> outboxFor(String email) {
        return outbox.stream().filter(e -> e.to().equalsIgnoreCase(email)).toList();
    }
}
