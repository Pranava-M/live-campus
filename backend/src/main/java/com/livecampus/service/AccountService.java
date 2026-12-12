package com.livecampus.service;

import com.livecampus.domain.User;
import com.livecampus.repo.CampusEventRepository;
import com.livecampus.repo.CheckInRepository;
import com.livecampus.repo.LostItemRepository;
import com.livecampus.repo.PasswordResetTokenRepository;
import com.livecampus.repo.UserRepository;
import com.livecampus.repo.VerificationTokenRepository;
import com.livecampus.web.ApiException;
import com.livecampus.web.Dtos.ProfileRequest;
import com.livecampus.web.Dtos.UserDto;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final CheckInRepository checkIns;
    private final LostItemRepository lostItems;
    private final CampusEventRepository events;
    private final VerificationTokenRepository tokens;
    private final PasswordResetTokenRepository resetTokens;

    public AccountService(UserRepository users, PasswordEncoder encoder, CheckInRepository checkIns,
                          LostItemRepository lostItems, CampusEventRepository events,
                          VerificationTokenRepository tokens, PasswordResetTokenRepository resetTokens) {
        this.users = users;
        this.encoder = encoder;
        this.checkIns = checkIns;
        this.lostItems = lostItems;
        this.events = events;
        this.tokens = tokens;
        this.resetTokens = resetTokens;
    }

    @Transactional
    public UserDto updateProfile(Long userId, ProfileRequest req) {
        User u = load(userId);
        u.setName(req.name().trim());
        u.setDepartment(blankToNull(req.department()));
        u.setYearOfStudy(req.yearOfStudy());
        return UserDto.from(users.save(u));
    }

    @Transactional
    public void changePassword(Long userId, String current, String next) {
        User u = load(userId);
        if (!encoder.matches(current, u.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "BAD_PASSWORD", "Your current password is incorrect");
        }
        u.setPasswordHash(encoder.encode(next));
        users.save(u);
    }

    @Transactional
    public void deleteAccount(Long userId, String password) {
        User u = load(userId);
        if (!encoder.matches(password, u.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "BAD_PASSWORD", "Password is incorrect");
        }
        checkIns.deleteByUser(u);
        lostItems.detachReporter(u);
        events.detachCreator(u);
        tokens.deleteByUser(u);
        resetTokens.deleteByUser(u);
        users.delete(u);
    }

    private User load(Long id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
