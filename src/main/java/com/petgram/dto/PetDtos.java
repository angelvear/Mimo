package com.petgram.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class PetDtos {

    private PetDtos() {}

    public record PetSummary(
            UUID id,
            String handle,
            String name,
            String animalType,
            String breed,
            String age,
            String story,
            String avatarUrl,
            long followersCount,
            long followingCount,
            long postsCount,
            boolean followedByMe,
            boolean mine,
            boolean shelter,
            boolean canManageFolders,
            Instant createdAt
    ) {}

    public record Folder(UUID id, String name) {}

    public record PetDetailResponse(
            PetSummary pet,
            List<PostDtos.PostItem> posts,
            List<Folder> folders
    ) {}
}
