package com.livecampus.web;

import com.livecampus.domain.LostItem;
import com.livecampus.domain.User;
import com.livecampus.repo.LostItemRepository;
import com.livecampus.service.PhotoStorage;
import com.livecampus.web.Dtos.LostItemDto;
import com.livecampus.web.Dtos.LostRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Every signed-in student can browse lost and found. Only admins post, edit, resolve or delete,
 * because items are handed in to the admin office (see SecurityConfig for /api/admin/**).
 */
@RestController
public class LostItemController {
    private final LostItemRepository items;
    private final PhotoStorage photos;

    public LostItemController(LostItemRepository items, PhotoStorage photos) {
        this.items = items;
        this.photos = photos;
    }

    @GetMapping("/api/lost-items")
    public List<LostItemDto> list(@AuthenticationPrincipal User viewer) {
        return items.findAllByOrderByCreatedAtDesc().stream().map(i -> LostItemDto.from(i, viewer)).toList();
    }

    @PostMapping("/api/admin/lost-items")
    @ResponseStatus(HttpStatus.CREATED)
    public LostItemDto create(@AuthenticationPrincipal User admin, @Valid @RequestBody LostRequest req) {
        LostItem i = new LostItem();
        apply(i, req);
        i.setReporter(admin);
        return LostItemDto.from(items.save(i), admin);
    }

    @PutMapping("/api/admin/lost-items/{id}")
    public LostItemDto update(@AuthenticationPrincipal User admin, @PathVariable Long id, @Valid @RequestBody LostRequest req) {
        LostItem i = load(id);
        apply(i, req);
        return LostItemDto.from(items.save(i), admin);
    }

    @PostMapping("/api/admin/lost-items/{id}/photo")
    public LostItemDto uploadPhoto(@AuthenticationPrincipal User admin, @PathVariable Long id,
                                   @RequestParam("file") MultipartFile file) {
        LostItem i = load(id);
        String old = i.getPhotoName();
        i.setPhotoName(photos.store(file));
        LostItemDto dto = LostItemDto.from(items.save(i), admin);
        photos.delete(old);
        return dto;
    }

    @DeleteMapping("/api/admin/lost-items/{id}/photo")
    public LostItemDto removePhoto(@AuthenticationPrincipal User admin, @PathVariable Long id) {
        LostItem i = load(id);
        String old = i.getPhotoName();
        i.setPhotoName(null);
        LostItemDto dto = LostItemDto.from(items.save(i), admin);
        photos.delete(old);
        return dto;
    }

    @PatchMapping("/api/admin/lost-items/{id}/resolve")
    public LostItemDto resolve(@AuthenticationPrincipal User admin, @PathVariable Long id) {
        LostItem i = load(id);
        i.setStatus(LostItem.Status.RESOLVED);
        return LostItemDto.from(items.save(i), admin);
    }

    @PatchMapping("/api/admin/lost-items/{id}/reopen")
    public LostItemDto reopen(@AuthenticationPrincipal User admin, @PathVariable Long id) {
        LostItem i = load(id);
        i.setStatus(LostItem.Status.OPEN);
        return LostItemDto.from(items.save(i), admin);
    }

    @DeleteMapping("/api/admin/lost-items/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        LostItem i = load(id);
        items.delete(i);
        photos.delete(i.getPhotoName());
        return ResponseEntity.noContent().build();
    }

    private LostItem load(Long id) {
        return items.findById(id).orElseThrow(() -> ApiException.notFound("Item"));
    }

    private static void apply(LostItem i, LostRequest req) {
        i.setKind(req.kind());
        i.setTitle(req.title().trim());
        i.setDescription(blankToNull(req.description()));
        i.setLocation(blankToNull(req.location()));
        i.setContactNote(blankToNull(req.contactNote()));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
