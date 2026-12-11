package com.livecampus.web;

import com.livecampus.domain.User;
import com.livecampus.service.AccountService;
import com.livecampus.service.PlaceService;
import com.livecampus.web.Dtos.CheckInInfo;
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
    private final PlaceService places;

    public MeController(AccountService accounts, PlaceService places) {
        this.accounts = accounts;
        this.places = places;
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
        places.broadcast();
        return new MessageResponse("Account deleted");
    }

    @GetMapping("/check-in")
    public ResponseEntity<CheckInInfo> currentCheckIn(@AuthenticationPrincipal User user) {
        return places.current(user).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @DeleteMapping("/check-in")
    public ResponseEntity<Void> checkOut(@AuthenticationPrincipal User user) {
        places.checkOut(user);
        places.broadcast();
        return ResponseEntity.noContent().build();
    }
}
