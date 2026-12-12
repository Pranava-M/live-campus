package com.livecampus.service;

import com.livecampus.config.AppProperties;
import com.livecampus.domain.PasswordResetToken;
import com.livecampus.domain.Role;
import com.livecampus.domain.User;
import com.livecampus.domain.VerificationToken;
import com.livecampus.repo.PasswordResetTokenRepository;
import com.livecampus.repo.UserRepository;
import com.livecampus.repo.VerificationTokenRepository;
import com.livecampus.security.JwtService;
import com.livecampus.web.ApiException;
import com.livecampus.web.Dtos.AuthResponse;
import com.livecampus.web.Dtos.UserDto;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final Duration VERIFY_TTL = Duration.ofHours(24);
    private static final Duration RESET_TTL = Duration.ofHours(1);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final VerificationTokenRepository tokens;
    private final PasswordResetTokenRepository resetTokens;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final MailService mail;
    private final AppProperties props;

    public AuthService(UserRepository users, VerificationTokenRepository tokens,
                       PasswordResetTokenRepository resetTokens, PasswordEncoder encoder,
                       JwtService jwt, MailService mail, AppProperties props) {
        this.users = users;
        this.tokens = tokens;
        this.resetTokens = resetTokens;
        this.encoder = encoder;
        this.jwt = jwt;
        this.mail = mail;
        this.props = props;
    }

    @Transactional
    public void register(String name, String rawRollNumber, String rawEmail, String password) {
        String email = normalize(rawEmail);
        String rollNumber = normalizeRoll(rawRollNumber);
        checkDomain(email);
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_TAKEN", "An account with this email already exists");
        }
        if (users.existsByRollNumber(rollNumber)) {
            throw new ApiException(HttpStatus.CONFLICT, "ROLL_TAKEN", "An account with this roll number already exists");
        }
        User user = new User();
        user.setName(name.trim());
        user.setEmail(email);
        user.setRollNumber(rollNumber);
        user.setPasswordHash(encoder.encode(password));
        boolean first = users.count() == 0;
        boolean listedAdmin = props.getAdminEmails().stream().anyMatch(a -> a.trim().equalsIgnoreCase(email));
        user.setRole(first || listedAdmin ? Role.ADMIN : Role.STUDENT);
        users.save(user);
        sendVerification(user);
    }

    @Transactional
    public AuthResponse verify(String rawToken) {
        VerificationToken token = tokens.findByTokenHash(hash(rawToken))
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN",
                        "This verification link is invalid or was already used"));
        if (token.getExpiresAt().isBefore(Instant.now())) {
            tokens.delete(token);
            throw new ApiException(HttpStatus.BAD_REQUEST, "TOKEN_EXPIRED",
                    "This verification link has expired. Request a new one.");
        }
        User user = token.getUser();
        user.setEmailVerified(true);
        users.save(user);
        tokens.delete(token);
        return new AuthResponse(jwt.generate(user), UserDto.from(user));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(String username, String password) {
        User user = findByUsername(username)
                .filter(u -> encoder.matches(password, u.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS",
                        "Incorrect username or password"));
        if (!user.isEmailVerified()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "EMAIL_NOT_VERIFIED",
                    "Please verify your email first. Check your inbox for the link.");
        }
        return new AuthResponse(jwt.generate(user), UserDto.from(user));
    }

    /** Always succeeds from the caller's point of view so it cannot be used to discover accounts. */
    @Transactional
    public void resend(String rawEmail) {
        users.findByEmailIgnoreCase(normalize(rawEmail)).filter(u -> !u.isEmailVerified()).ifPresent(this::sendVerification);
    }

    /** Emails a reset link if the account exists. Silent otherwise, so accounts cannot be discovered. */
    @Transactional
    public void requestPasswordReset(String username) {
        findByUsername(username).ifPresent(user -> {
            resetTokens.deleteByUser(user);
            String raw = newToken();
            PasswordResetToken t = new PasswordResetToken();
            t.setUser(user);
            t.setTokenHash(hash(raw));
            t.setExpiresAt(Instant.now().plus(RESET_TTL));
            resetTokens.save(t);
            String link = props.getFrontendUrl() + "/reset-password?token=" + raw;
            mail.send(user.getEmail(), "Reset your Live Campus password",
                    "Hi " + user.getName() + ",\n\nSomeone asked to reset the password for your Live Campus account.\n"
                            + "Choose a new password here:\n" + link
                            + "\n\nThis link works once and expires in 1 hour. If it wasn't you, ignore this email: "
                            + "your password stays the same.\n");
        });
    }

    /** Sets a new password and signs the user in. Opening the emailed link also proves the email is theirs. */
    @Transactional
    public AuthResponse resetPassword(String rawToken, String newPassword) {
        PasswordResetToken token = resetTokens.findByTokenHash(hash(rawToken))
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN",
                        "This reset link is invalid or was already used"));
        User user = token.getUser();
        if (token.getExpiresAt().isBefore(Instant.now())) {
            resetTokens.deleteByUser(user);
            throw new ApiException(HttpStatus.BAD_REQUEST, "TOKEN_EXPIRED",
                    "This reset link has expired. Ask for a new one.");
        }
        user.setPasswordHash(encoder.encode(newPassword));
        user.setEmailVerified(true);
        users.save(user);
        resetTokens.deleteByUser(user);
        tokens.deleteByUser(user);
        return new AuthResponse(jwt.generate(user), UserDto.from(user));
    }

    /** A roll number or an email address. */
    public Optional<User> findByUsername(String username) {
        String name = username.trim();
        return name.contains("@") ? users.findByEmailIgnoreCase(normalize(name))
                : users.findByRollNumber(normalizeRoll(name));
    }

    private void sendVerification(User user) {
        tokens.deleteByUser(user);
        String raw = newToken();
        VerificationToken t = new VerificationToken();
        t.setUser(user);
        t.setTokenHash(hash(raw));
        t.setExpiresAt(Instant.now().plus(VERIFY_TTL));
        tokens.save(t);
        String link = props.getFrontendUrl() + "/verify?token=" + raw;
        mail.send(user.getEmail(), "Confirm your Live Campus email",
                "Hi " + user.getName() + ",\n\nConfirm your email to activate your Live Campus account:\n" + link
                        + "\n\nThis link expires in 24 hours. If you did not sign up, you can ignore this email.\n");
    }

    private void checkDomain(String email) {
        var allowed = props.getAllowedEmailDomains().stream()
                .map(d -> d.trim().toLowerCase(Locale.ROOT)).filter(d -> !d.isEmpty()).toList();
        if (allowed.isEmpty()) {
            return;
        }
        String domain = email.substring(email.indexOf('@') + 1);
        if (!allowed.contains(domain)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "EMAIL_DOMAIN",
                    "Please sign up with your college email (" + String.join(", ", allowed) + ")");
        }
    }

    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String normalizeRoll(String roll) {
        return roll.trim().toUpperCase(Locale.ROOT);
    }

    static String hash(String raw) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
