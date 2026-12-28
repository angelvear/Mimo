package com.petgram.repository;

import com.petgram.domain.PostLike;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostLikeRepository extends JpaRepository<PostLike, UUID> {
    Optional<PostLike> findByPostIdAndPetId(UUID postId, UUID petId);
    boolean existsByPostIdAndPetId(UUID postId, UUID petId);
    long countByPostId(UUID postId);
    List<PostLike> findByPostIdIn(Collection<UUID> postIds);
}
