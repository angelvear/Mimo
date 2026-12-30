package com.petgram.controller;

import com.petgram.dto.PetDtos.Folder;
import com.petgram.security.AuthenticatedUser;
import com.petgram.service.FolderService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/posts/folders")
public class FolderController {
    private final FolderService folders;

    public FolderController(FolderService folders) {
        this.folders = folders;
    }

    public record Name(@NotBlank @Size(max=60) String name) {}
    public record Move(UUID folderId, @NotEmpty Set<@NotNull UUID> posts) {}

    @GetMapping
    public List<Folder> list(@AuthenticationPrincipal AuthenticatedUser user) {
        return folders.list(user.userId());
    }

    @PostMapping
    public Folder create(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody Name input) {
        return folders.save(user.userId(),null,input.name());
    }

    @PutMapping("/{id}")
    public Folder rename(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id, @Valid @RequestBody Name input) {
        return folders.save(user.userId(),id,input.name());
    }

    @DeleteMapping("/{id}")
    public void remove(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) {
        folders.delete(user.userId(),id);
    }

    @PutMapping("/move")
    public void move(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody Move input) {
        folders.move(user.userId(),input.folderId(),input.posts());
    }
}
