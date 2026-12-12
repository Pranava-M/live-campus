package com.livecampus.web;

import com.livecampus.config.AppProperties;
import com.livecampus.security.RateLimiter;
import com.livecampus.service.AuthService;
import com.livecampus.web.Dtos.AuthResponse;
import com.livecampus.web.Dtos.EmailRequest;
import com.livecampus.web.Dtos.ForgotPasswordRequest;
import com.livecampus.web.Dtos.LoginRequest;
import com.livecampus.web.Dtos.MessageResponse;
import com.livecampus.web.Dtos.RegisterRequest;
import com.livecampus.web.Dtos.ResetPasswordRequest;
import com.livecampus.web.Dtos.TokenRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final Duration LOGIN_WINDOW = Duration.ofMinutes(15);
    private static final Duration HOUR = Duration.ofHours(1);

    private final AuthService auth;
    private final RateLimiter limiter;
    private final AppProperties.RateLimit limits;

    public AuthController(AuthService auth, RateLimiter limiter, AppProperties props) {
        this.auth = auth;
        this.limiter = limiter;
        this.limits = props.getRateLimit();
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageResponse register(@Valid @RequestBody RegisterRequest req, HttpServletRequest http) {
        limiter.hit("register:" + http.getRemoteAddr(), limits.getRegisterMax(), HOUR);
        auth.register(req.name(), req.rollNumber(), req.email(), req.password());
        return new MessageResponse("Account created. Check your email for the verification link.");
    }

    @PostMapping("/verify")
    public AuthResponse verify(@Valid @RequestBody TokenRequest req) {
        return auth.verify(req.token());
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req, HttpServletRequest http) {
        String key = "login:" + http.getRemoteAddr() + ":" + req.username().trim().toLowerCase(Locale.ROOT);
        limiter.hit(key, limits.getLoginMax(), LOGIN_WINDOW);
        AuthResponse res = auth.login(req.username(), req.password());
        limiter.clear(key);
        return res;
    }

    @PostMapping("/resend")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public MessageResponse resend(@Valid @RequestBody EmailRequest req, HttpServletRequest http) {
        limitMail(req.email(), http);
        auth.resend(req.email());
        return new MessageResponse("If that account needs verification, a new link has been sent.");
    }

    @PostMapping("/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public MessageResponse forgot(@Valid @RequestBody ForgotPasswordRequest req, HttpServletRequest http) {
        limitMail(req.username(), http);
        auth.requestPasswordReset(req.username());
        return new MessageResponse("If that account exists, we've emailed a link to reset the password.");
    }

    @PostMapping("/reset")
    public AuthResponse reset(@Valid @RequestBody ResetPasswordRequest req) {
        return auth.resetPassword(req.token(), req.password());
    }

    private void limitMail(String account, HttpServletRequest http) {
        limiter.hit("mail:" + account.trim().toLowerCase(Locale.ROOT), limits.getMailMax(), HOUR);
        limiter.hit("mail-ip:" + http.getRemoteAddr(), limits.getMailMax() * 4, HOUR);
    }
}
