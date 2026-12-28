package com.petgram.repository;

import com.petgram.domain.Post;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostRepository extends JpaRepository<Post, UUID> {
    List<Post> findAllByOrderByCreatedAtDesc();
    List<Post> findByPetIdInOrderByCreatedAtDesc(Collection<UUID> petIds);
    List<Post> findByPetIdOrderByCreatedAtDesc(UUID petId);
    long countByPetId(UUID petId);
}
