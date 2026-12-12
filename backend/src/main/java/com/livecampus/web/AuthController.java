package com.livecampus.web;

import com.livecampus.service.AuthService;
import com.livecampus.web.Dtos.AuthResponse;
import com.livecampus.web.Dtos.EmailRequest;
import com.livecampus.web.Dtos.LoginRequest;
import com.livecampus.web.Dtos.MessageResponse;
import com.livecampus.web.Dtos.RegisterRequest;
import com.livecampus.web.Dtos.TokenRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageResponse register(@Valid @RequestBody RegisterRequest req) {
        auth.register(req.name(), req.rollNumber(), req.email(), req.password());
        return new MessageResponse("Account created. Check your email for the verification link.");
    }

    @PostMapping("/verify")
    public AuthResponse verify(@Valid @RequestBody TokenRequest req) {
        return auth.verify(req.token());
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
        return auth.login(req.username(), req.password());
    }

    @PostMapping("/resend")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public MessageResponse resend(@Valid @RequestBody EmailRequest req) {
        auth.resend(req.email());
        return new MessageResponse("If that account needs verification, a new link has been sent.");
    }
}
