package com.petgram.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class PostDtos {

    private PostDtos() {}

    public record CommentAuthor(
            UUID petId,
            String handle,
            String name,
            String avatarUrl
    ) {}

    public record CommentItem(
            UUID id,
            CommentAuthor author,
            String content,
            boolean mine,
            Instant createdAt
    ) {}

    public record CreateCommentRequest(
            @NotBlank(message = "Escribe un comentario antes de enviarlo.")
            @Size(max = 600, message = "El comentario no puede superar los 600 caracteres.")
            String content
    ) {}

    public record PostAuthor(
            UUID petId,
            String handle,
            String name,
            String animalType,
            String breed,
            String age,
            String avatarUrl,
            boolean followedByMe,
            boolean mine
    ) {}

    public record AdoptionTag(UUID id, String name, String status, boolean requested) {}

    public record PostItem(
            UUID id,
            PostAuthor author,
            String shelter,
            AdoptionTag adoption,
            UUID folderId,
            String imageUrl,
            String caption,
            long likesCount,
            boolean likedByMe,
            long commentsCount,
            List<CommentItem> comments,
            boolean mine,
            Instant createdAt
    ) {}

    public record LikeToggleResponse(
            UUID postId,
            boolean likedByMe,
            long likesCount
    ) {}
}
