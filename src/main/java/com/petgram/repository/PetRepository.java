package com.petgram.repository;

import com.petgram.domain.Pet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PetRepository extends JpaRepository<Pet, UUID> {
    Optional<Pet> findFirstByUserIdAndPrimaryTrue(UUID userId);
    List<Pet> findByUserIdOrderByCreatedAtAsc(UUID userId);
    Optional<Pet> findByHandleIgnoreCase(String handle);
    boolean existsByHandleIgnoreCase(String handle);

    @Query("SELECT p FROM Pet p WHERE p.id <> :excludePetId ORDER BY p.createdAt DESC")
    List<Pet> findDiscoverablePets(@Param("excludePetId") UUID excludePetId);
}
