package com.petgram.controller;

import com.petgram.dto.PostDtos;
import com.petgram.security.AuthenticatedUser;
import com.petgram.service.PostService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/posts")
public class PostController {

    private final PostService postService;

    public PostController(PostService postService) {
        this.postService = postService;
    }

    @GetMapping
    public List<PostDtos.PostItem> getFeed(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(value = "feed", defaultValue = "all") String feed,
            @RequestParam(value = "petId", required = false) UUID petId) {
        return postService.getFeed(principal.userId(), feed, petId);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PostDtos.PostItem createPost(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam("image") MultipartFile image,
            @RequestParam(value = "caption", required = false) String caption,
            @RequestParam(required=false) UUID folderId) {
        return postService.createPost(principal.userId(), image, caption, folderId);
    }

    @DeleteMapping("/{postId}")
    public Map<String, Boolean> deletePost(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID postId) {
        postService.deletePost(principal.userId(), postId);
        return Map.of("deleted", true);
    }

    @PostMapping("/{postId}/like-toggle")
    public PostDtos.LikeToggleResponse toggleLike(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID postId) {
        return postService.toggleLike(principal.userId(), postId);
    }

    @PostMapping("/{postId}/comments")
    public PostDtos.CommentItem addComment(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID postId,
            @Valid @RequestBody PostDtos.CreateCommentRequest req) {
        return postService.addComment(principal.userId(), postId, req.content());
    }

    @DeleteMapping("/{postId}/comments/{commentId}")
    public Map<String, Boolean> deleteComment(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID postId,
            @PathVariable UUID commentId) {
        postService.deleteComment(principal.userId(), postId, commentId);
        return Map.of("deleted", true);
    }
}
