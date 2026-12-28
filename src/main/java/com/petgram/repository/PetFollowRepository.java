package com.petgram.repository;

import com.petgram.domain.PetFollow;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PetFollowRepository extends JpaRepository<PetFollow, UUID> {
    Optional<PetFollow> findByFollowerPetIdAndFollowedPetId(UUID followerPetId, UUID followedPetId);
    boolean existsByFollowerPetIdAndFollowedPetId(UUID followerPetId, UUID followedPetId);
    List<PetFollow> findByFollowerPetIdOrderByCreatedAtDesc(UUID followerPetId);
    long countByFollowerPetId(UUID followerPetId);
    long countByFollowedPetId(UUID followedPetId);
}
