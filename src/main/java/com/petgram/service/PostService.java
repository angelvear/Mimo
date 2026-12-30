package com.petgram.service;

import com.petgram.domain.Pet;
import com.petgram.domain.Post;
import com.petgram.domain.PostComment;
import com.petgram.domain.PostLike;
import com.petgram.dto.PetDtos;
import com.petgram.dto.PostDtos;
import com.petgram.repository.PetRepository;
import com.petgram.repository.PostCommentRepository;
import com.petgram.repository.PostLikeRepository;
import com.petgram.repository.PostRepository;
import com.petgram.storage.StorageService;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import java.util.HashMap;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PostService {

    private final PostRepository postRepository;
    private final PostLikeRepository postLikeRepository;
    private final PostCommentRepository postCommentRepository;
    private final PetRepository petRepository;
    private final PetService petService;
    private final StorageService storageService;

    private final FolderService folders;
    private final NamedParameterJdbcTemplate db;

    public PostService(
            FolderService folders,
            NamedParameterJdbcTemplate db,
            PostRepository postRepository,
            PostLikeRepository postLikeRepository,
            PostCommentRepository postCommentRepository,
            PetRepository petRepository,
            PetService petService,
            StorageService storageService) {
        this.folders = folders;
        this.db = db;
        this.postRepository = postRepository;
        this.postLikeRepository = postLikeRepository;
        this.postCommentRepository = postCommentRepository;
        this.petRepository = petRepository;
        this.petService = petService;
        this.storageService = storageService;
    }

    @Transactional(readOnly = true)
    public List<PostDtos.PostItem> getFeed(UUID userId, String feedType, UUID filterPetId) {
        Pet myPet = petService.requireCurrentPet(userId);
        Set<UUID> followedPetIds = petService.getFollowedPetIds(myPet.getId());

        List<Post> posts;
        if ("favorites".equalsIgnoreCase(feedType)) {
            if (followedPetIds.isEmpty()) {
                return List.of();
            }
            if (filterPetId != null) {
                if (!followedPetIds.contains(filterPetId)) {
                    return List.of();
                }
                posts = postRepository.findByPetIdOrderByCreatedAtDesc(filterPetId);
            } else {
                posts = postRepository.findByPetIdInOrderByCreatedAtDesc(followedPetIds);
            }
        } else if (filterPetId != null) {
            posts = postRepository.findByPetIdOrderByCreatedAtDesc(filterPetId);
        } else {
            posts = postRepository.findAllByOrderByCreatedAtDesc();
        }

        return mapPostsBatch(posts, myPet.getId(), followedPetIds);
    }

    @Transactional(readOnly = true)
    public PetDtos.PetDetailResponse getPetProfileWithPosts(UUID userId, UUID targetPetId) {
        Pet myPet = petService.requireCurrentPet(userId);
        Pet target = petRepository.findById(targetPetId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mascota no encontrada."));
        Set<UUID> followedPetIds = petService.getFollowedPetIds(myPet.getId());
        PetDtos.PetSummary summary = petService.toPetSummary(target, myPet.getId());
        List<Post> posts = postRepository.findByPetIdOrderByCreatedAtDesc(target.getId());
        var albums = summary.canManageFolders() ? folders.list(userId)
                : posts.stream().anyMatch(post -> post.getFolderId() != null)
                    ? folders.published(targetPetId) : List.<PetDtos.Folder>of();
        return new PetDtos.PetDetailResponse(summary, mapPostsBatch(posts, myPet.getId(), followedPetIds, true), albums);
    }

    @Transactional
    public PostDtos.PostItem createPost(UUID userId, MultipartFile image, String caption, UUID folderId) {
        Pet myPet = petService.requireCurrentPet(userId);
        folders.requireFolder(userId,folderId);
        String imageUrl = storageService.storeImage(image, "posts");

        Post post = new Post();
        post.setPet(myPet);
        post.setFolderId(folderId);
        post.setImageUrl(imageUrl);
        post.setCaption(caption != null && !caption.isBlank() ? caption.trim() : null);

        Post saved = postRepository.save(post);
        Set<UUID> followedPetIds = petService.getFollowedPetIds(myPet.getId());
        return mapPostsBatch(List.of(saved), myPet.getId(), followedPetIds).getFirst();
    }

    @Transactional
    public void deletePost(UUID userId, UUID postId) {
        Pet myPet = petService.requireCurrentPet(userId);
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Publicación no encontrada."));
        if (!post.getPet().getId().equals(myPet.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo puedes eliminar tus propias publicaciones.");
        }
        postRepository.delete(post);
    }

    @Transactional
    public PostDtos.LikeToggleResponse toggleLike(UUID userId, UUID postId) {
        Pet myPet = petService.requireCurrentPet(userId);
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Publicación no encontrada."));

        Optional<PostLike> existing = postLikeRepository.findByPostIdAndPetId(post.getId(), myPet.getId());
        boolean likedByMe;
        if (existing.isPresent()) {
            postLikeRepository.delete(existing.get());
            likedByMe = false;
        } else {
            PostLike like = new PostLike();
            like.setPost(post);
            like.setPet(myPet);
            postLikeRepository.save(like);
            likedByMe = true;
        }
        long count = postLikeRepository.countByPostId(post.getId());
        return new PostDtos.LikeToggleResponse(post.getId(), likedByMe, count);
    }

    @Transactional
    public PostDtos.CommentItem addComment(UUID userId, UUID postId, String content) {
        Pet myPet = petService.requireCurrentPet(userId);
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Publicación no encontrada."));

        PostComment comment = new PostComment();
        comment.setPost(post);
        comment.setPet(myPet);
        comment.setContent(content.trim());
        PostComment saved = postCommentRepository.save(comment);

        return toCommentItem(saved, myPet.getId());
    }

    @Transactional
    public void deleteComment(UUID userId, UUID postId, UUID commentId) {
        Pet myPet = petService.requireCurrentPet(userId);
        PostComment comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Comentario no encontrado."));
        if (!comment.getPost().getId().equals(postId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El comentario no pertenece a esta publicación.");
        }
        if (!comment.getPet().getId().equals(myPet.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo puedes borrar tus propios comentarios.");
        }
        postCommentRepository.delete(comment);
    }

    private List<PostDtos.PostItem> mapPostsBatch(List<Post> posts, UUID viewerPetId, Set<UUID> followedPetIds) {
        return mapPostsBatch(posts, viewerPetId, followedPetIds, false);
    }

    private List<PostDtos.PostItem> mapPostsBatch(List<Post> posts, UUID viewerPetId, Set<UUID> followedPetIds, boolean profile) {
        if (posts.isEmpty()) {
            return List.of();
        }
        List<UUID> postIds = posts.stream().map(Post::getId).toList();

        Map<UUID,String> shelters = new HashMap<>();
        Map<UUID,PostDtos.AdoptionTag> tags = new HashMap<>();
        db.query("""
                SELECT p.id,s.title,a.id AS listing,a.name,a.status,r.id IS NOT NULL AS requested
                FROM posts p JOIN pets author ON author.id=p.pet_id
                JOIN shelters s ON s.user_id=author.user_id AND s.verified
                LEFT JOIN active_adoptions a ON a.id=p.adoption_id AND a.owner_id=s.user_id AND a.publisher='shelter'
                LEFT JOIN adoption_requests r ON r.adoption_id=a.id AND
                    r.user_id=(SELECT user_id FROM pets WHERE id=:viewer)
                WHERE p.id IN (:ids)
                """, Map.of("ids", postIds, "viewer", viewerPetId), row -> {
            UUID postId = row.getObject("id", UUID.class);
            shelters.put(postId, row.getString("title"));
            UUID listing = row.getObject("listing", UUID.class);
            if (listing != null) tags.put(postId, new PostDtos.AdoptionTag(listing, row.getString("name"),
                    row.getString("status"), row.getBoolean("requested")));
        });

        List<PostLike> allLikes = postLikeRepository.findByPostIdIn(postIds);
        Map<UUID, List<PostLike>> likesByPost = allLikes.stream()
                .collect(Collectors.groupingBy(l -> l.getPost().getId()));

        List<PostComment> allComments = postCommentRepository.findByPostIdInOrderByCreatedAtAsc(postIds);
        Map<UUID, List<PostComment>> commentsByPost = allComments.stream()
                .collect(Collectors.groupingBy(c -> c.getPost().getId()));

        return posts.stream().map(post -> {
            Pet author = post.getPet();
            boolean isMine = author.getId().equals(viewerPetId);
            boolean followedByMe = !isMine && followedPetIds.contains(author.getId());

            List<PostLike> postLikes = likesByPost.getOrDefault(post.getId(), Collections.emptyList());
            boolean likedByMe = postLikes.stream().anyMatch(l -> l.getPet().getId().equals(viewerPetId));

            List<PostDtos.CommentItem> commentItems = commentsByPost
                    .getOrDefault(post.getId(), Collections.emptyList())
                    .stream()
                    .map(c -> toCommentItem(c, viewerPetId))
                    .toList();

            PostDtos.PostAuthor authorDto = new PostDtos.PostAuthor(
                    author.getId(),
                    author.getHandle(),
                    shelters.getOrDefault(post.getId(), author.getName()),
                    author.getAnimalType(),
                    author.getBreed(),
                    author.getAge(),
                    author.getAvatarUrl(),
                    followedByMe,
                    isMine
            );

            return new PostDtos.PostItem(
                    post.getId(),
                    authorDto,
                    shelters.get(post.getId()),
                    tags.get(post.getId()),
                    (profile || isMine) ? post.getFolderId() : null,
                    post.getImageUrl(),
                    post.getCaption(),
                    postLikes.size(),
                    likedByMe,
                    commentItems.size(),
                    commentItems,
                    isMine,
                    post.getCreatedAt()
            );
        }).toList();
    }

    private PostDtos.CommentItem toCommentItem(PostComment comment, UUID viewerPetId) {
        Pet cPet = comment.getPet();
        return new PostDtos.CommentItem(
                comment.getId(),
                new PostDtos.CommentAuthor(cPet.getId(), cPet.getHandle(), cPet.getName(), cPet.getAvatarUrl()),
                comment.getContent(),
                cPet.getId().equals(viewerPetId),
                comment.getCreatedAt()
        );
    }
}
