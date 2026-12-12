package com.livecampus.web;

import com.livecampus.service.PhotoStorage;
import java.time.Duration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** Serves uploaded photos. Names are 128-bit random, so a photo can only be found through its post. */
@RestController
public class FileController {
    private final PhotoStorage photos;

    public FileController(PhotoStorage photos) {
        this.photos = photos;
    }

    @GetMapping("/api/files/{name}")
    public ResponseEntity<Resource> get(@PathVariable String name) {
        return photos.find(name)
                .<ResponseEntity<Resource>>map(p -> ResponseEntity.ok()
                        .contentType(MediaType.parseMediaType(PhotoStorage.contentType(name)))
                        .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic().immutable())
                        .header("X-Content-Type-Options", "nosniff")
                        .body(new FileSystemResource(p)))
                .orElseThrow(() -> ApiException.notFound("Photo"));
    }
}
