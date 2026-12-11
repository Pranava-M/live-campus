package com.livecampus.web;

import com.livecampus.domain.LostItem;
import com.livecampus.domain.Role;
import com.livecampus.domain.User;
import com.livecampus.repo.LostItemRepository;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/lost-items")
public class LostItemController {
    private final LostItemRepository items;

    public LostItemController(LostItemRepository items) {
        this.items = items;
    }

    @GetMapping
    public List<LostItemDto> list(@AuthenticationPrincipal User viewer) {
        return items.findAllByOrderByCreatedAtDesc().stream().map(i -> LostItemDto.from(i, viewer)).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public LostItemDto create(@AuthenticationPrincipal User user, @Valid @RequestBody LostRequest req) {
        LostItem i = new LostItem();
        i.setKind(req.kind());
        i.setTitle(req.title().trim());
        i.setDescription(req.description());
        i.setLocation(req.location());
        i.setContactNote(req.contactNote());
        i.setReporter(user);
        return LostItemDto.from(items.save(i), user);
    }

    @PatchMapping("/{id}/resolve")
    public LostItemDto resolve(@AuthenticationPrincipal User user, @PathVariable Long id) {
        LostItem i = ownedBy(user, id);
        i.setStatus(LostItem.Status.RESOLVED);
        return LostItemDto.from(items.save(i), user);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal User user, @PathVariable Long id) {
        items.delete(ownedBy(user, id));
        return ResponseEntity.noContent().build();
    }

    private LostItem ownedBy(User user, Long id) {
        LostItem i = items.findById(id).orElseThrow(() -> ApiException.notFound("Item"));
        if (!i.getReporter().getId().equals(user.getId()) && user.getRole() != Role.ADMIN) {
            throw ApiException.forbidden("Only the person who posted this can change it");
        }
        return i;
    }
}
