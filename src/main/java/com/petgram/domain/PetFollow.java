package com.petgram.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "pet_follows")
public class PetFollow {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "follower_pet_id", nullable = false)
    private Pet followerPet;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "followed_pet_id", nullable = false)
    private Pet followedPet;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    public void prePersist() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public Pet getFollowerPet() { return followerPet; }
    public void setFollowerPet(Pet followerPet) { this.followerPet = followerPet; }
    public Pet getFollowedPet() { return followedPet; }
    public void setFollowedPet(Pet followedPet) { this.followedPet = followedPet; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
