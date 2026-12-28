package com.petgram.repository;

import com.petgram.domain.PostComment;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PostCommentRepository extends JpaRepository<PostComment, UUID> {
    List<PostComment> findByPostIdOrderByCreatedAtAsc(UUID postId);
    List<PostComment> findByPostIdInOrderByCreatedAtAsc(Collection<UUID> postIds);
}
