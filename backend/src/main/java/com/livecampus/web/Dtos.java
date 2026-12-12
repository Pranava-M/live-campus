package com.livecampus.web;

import com.livecampus.domain.CampusEvent;
import com.livecampus.domain.LostItem;
import com.livecampus.domain.Place;
import com.livecampus.domain.PlaceType;
import com.livecampus.domain.Role;
import com.livecampus.domain.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class Dtos {
    private Dtos() {}

    // ---- auth ----
    public record RegisterRequest(
            @NotBlank @Size(max = 80) String name,
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9.]{5,30}$",
                    message = "Enter your roll number, like CB.EN.U4ECE24016") String rollNumber,
            @NotBlank @Email @Size(max = 160) String email,
            @NotBlank @Size(min = 8, max = 100, message = "Use at least 8 characters") String password) {}

    /** username is a roll number or an email address. "email" is still accepted for older clients. */
    public record LoginRequest(@NotBlank @JsonAlias("email") String username, @NotBlank String password) {}

    public record TokenRequest(@NotBlank String token) {}

    public record EmailRequest(@NotBlank @Email String email) {}

    public record MessageResponse(String message) {}

    public record AuthResponse(String token, UserDto user) {}

    public record UserDto(
            Long id,
            String name,
            String email,
            String rollNumber,
            Role role,
            String department,
            Integer yearOfStudy,
            boolean emailVerified,
            Instant createdAt) {
        public static UserDto from(User u) {
            return new UserDto(u.getId(), u.getName(), u.getEmail(), u.getRollNumber(), u.getRole(), u.getDepartment(),
                    u.getYearOfStudy(), u.isEmailVerified(), u.getCreatedAt());
        }
    }

    // ---- account ----
    public record ProfileRequest(
            @NotBlank @Size(max = 80) String name,
            @Size(max = 80) String department,
            @Min(1) @Max(8) Integer yearOfStudy) {}

    public record PasswordChangeRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 8, max = 100, message = "Use at least 8 characters") String newPassword) {}

    public record DeleteAccountRequest(@NotBlank String password) {}

    // ---- places ----
    public record PlaceStatus(
            Long id,
            String name,
            PlaceType type,
            String location,
            Integer capacity,
            int ttlMinutes,
            int checkedIn,
            String level,
            Integer percent) {}

    public record CheckInInfo(PlaceStatus place, Instant checkedInAt, Instant expiresAt) {}

    public record AdminPlace(
            Long id, String name, PlaceType type, String location, Integer capacity, int ttlMinutes, boolean active,
            String qrCode) {
        public static AdminPlace from(Place p) {
            return new AdminPlace(p.getId(), p.getName(), p.getType(), p.getLocation(), p.getCapacity(),
                    p.getTtlMinutes(), p.isActive(), p.getQrCode());
        }
    }

    public record PlaceRequest(
            @NotBlank @Size(max = 100) String name,
            @NotNull PlaceType type,
            @Size(max = 160) String location,
            @Min(1) @Max(100000) Integer capacity,
            @Min(5) @Max(480) Integer ttlMinutes,
            Boolean active) {}

    // ---- lost & found ----
    public record LostRequest(
            @NotNull LostItem.Kind kind,
            @NotBlank @Size(max = 120) String title,
            @Size(max = 1000) String description,
            @Size(max = 120) String location,
            @Size(max = 200) String contactNote) {}

    public record LostItemDto(
            Long id, LostItem.Kind kind, LostItem.Status status, String title, String description, String location,
            String contactNote, String reporterName, boolean mine, Instant createdAt) {
        public static LostItemDto from(LostItem i, User viewer) {
            return new LostItemDto(i.getId(), i.getKind(), i.getStatus(), i.getTitle(), i.getDescription(),
                    i.getLocation(), i.getContactNote(), i.getReporter().getName(),
                    viewer != null && viewer.getId().equals(i.getReporter().getId()), i.getCreatedAt());
        }
    }

    // ---- events ----
    public record EventRequest(
            @NotBlank @Size(max = 120) String title,
            @Size(max = 1000) String description,
            @Size(max = 120) String location,
            @NotNull Instant startsAt) {}

    public record EventDto(Long id, String title, String description, String location, Instant startsAt) {
        public static EventDto from(CampusEvent e) {
            return new EventDto(e.getId(), e.getTitle(), e.getDescription(), e.getLocation(), e.getStartsAt());
        }
    }
}
