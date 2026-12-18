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

    public record ForgotPasswordRequest(@NotBlank @Size(max = 160) String username) {}

    public record ResetPasswordRequest(
            @NotBlank String token,
            @NotBlank @Size(min = 8, max = 100, message = "Use at least 8 characters") String password) {}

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
    /** live is false when the camera hasn't reported in the last 2 minutes; people is then null. */
    public record PlaceStatus(
            Long id,
            String name,
            PlaceType type,
            String location,
            Integer capacity,
            boolean live,
            Integer people,
            String level,
            Integer percent,
            Instant countAt) {}

    /** The camera counter asks for a place by name; it is created the first time. */
    public record CameraRegisterRequest(
            @NotBlank @Size(max = 100) String name,
            PlaceType type,
            @Size(max = 160) String location,
            @Min(1) @Max(100000) Integer capacity) {}

    public record CameraRegisterResponse(Long placeId, String name, boolean created, String cameraKey) {}

    public record CameraCountRequest(@NotNull @Min(0) @Max(100000) Integer people) {}

    public record AdminPlace(
            Long id, String name, PlaceType type, String location, Integer capacity, boolean active,
            boolean hasCamera, boolean live, Integer people, Instant countAt) {
        public static AdminPlace from(Place p, Instant now) {
            PlaceStatus st = com.livecampus.service.PlaceService.status(p, now);
            return new AdminPlace(p.getId(), p.getName(), p.getType(), p.getLocation(), p.getCapacity(),
                    p.isActive(), p.getCameraKeyHash() != null, st.live(), st.people(), st.countAt());
        }
    }

    /** The camera key is only ever shown in this response, right after it is created. */
    public record CameraKeyResponse(AdminPlace place, String cameraKey) {}

    public record PlaceRequest(
            @NotBlank @Size(max = 100) String name,
            @NotNull PlaceType type,
            @Size(max = 160) String location,
            @Min(1) @Max(100000) Integer capacity,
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
            String contactNote, String photoUrl, String postedBy, Instant createdAt) {
        public static LostItemDto from(LostItem i, User viewer) {
            return new LostItemDto(i.getId(), i.getKind(), i.getStatus(), i.getTitle(), i.getDescription(),
                    i.getLocation(), i.getContactNote(),
                    i.getPhotoName() == null ? null : "/api/files/" + i.getPhotoName(),
                    i.getReporter() == null ? "Admin office" : i.getReporter().getName(), i.getCreatedAt());
        }
    }

    // ---- shuttles ----
    public record ShuttleRequest(@NotBlank @Size(max = 80) String name, @Size(max = 300) String route) {}

    public record PositionRequest(
            @NotNull @jakarta.validation.constraints.DecimalMin("-90") @jakarta.validation.constraints.DecimalMax("90")
            Double latitude,
            @NotNull @jakarta.validation.constraints.DecimalMin("-180") @jakarta.validation.constraints.DecimalMax("180")
            Double longitude,
            @jakarta.validation.constraints.PositiveOrZero Double accuracy) {}

    public record AdminShuttle(Long id, String name, String route, String driveToken, boolean live, Instant positionAt) {
        public static AdminShuttle from(com.livecampus.domain.Shuttle s, Instant now) {
            var st = com.livecampus.service.ShuttleService.status(s, now);
            return new AdminShuttle(s.getId(), s.getName(), s.getRoute(), s.getDriveToken(), st.live(), st.positionAt());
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
