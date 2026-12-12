package com.livecampus.web;

import com.livecampus.domain.User;
import com.livecampus.service.AccountService;
import com.livecampus.web.Dtos.DeleteAccountRequest;
import com.livecampus.web.Dtos.MessageResponse;
import com.livecampus.web.Dtos.PasswordChangeRequest;
import com.livecampus.web.Dtos.ProfileRequest;
import com.livecampus.web.Dtos.UserDto;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
public class MeController {
    private final AccountService accounts;

    public MeController(AccountService accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    public UserDto me(@AuthenticationPrincipal User user) {
        return UserDto.from(user);
    }

    @PutMapping
    public UserDto update(@AuthenticationPrincipal User user, @Valid @RequestBody ProfileRequest req) {
        return accounts.updateProfile(user.getId(), req);
    }

    @PostMapping("/password")
    public MessageResponse password(@AuthenticationPrincipal User user, @Valid @RequestBody PasswordChangeRequest req) {
        accounts.changePassword(user.getId(), req.currentPassword(), req.newPassword());
        return new MessageResponse("Password updated");
    }

    @DeleteMapping
    public MessageResponse delete(@AuthenticationPrincipal User user, @Valid @RequestBody DeleteAccountRequest req) {
        accounts.deleteAccount(user.getId(), req.password());
        return new MessageResponse("Account deleted");
    }
}
