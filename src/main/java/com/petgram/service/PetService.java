package com.petgram.service;

import com.petgram.domain.Pet;
import com.petgram.domain.PetFollow;
import com.petgram.domain.UserAccount;
import com.petgram.dto.PetDtos;
import com.petgram.repository.PetFollowRepository;
import com.petgram.repository.PetRepository;
import com.petgram.repository.PostRepository;
import com.petgram.repository.UserAccountRepository;
import com.petgram.storage.StorageService;
import java.text.Normalizer;
import java.util.List;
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
public class PetService {

    private final PetRepository petRepository;
    private final UserAccountRepository userAccountRepository;
    private final PetFollowRepository petFollowRepository;
    private final PostRepository postRepository;
    private final StorageService storageService;

    public PetService(
            PetRepository petRepository,
            UserAccountRepository userAccountRepository,
            PetFollowRepository petFollowRepository,
            PostRepository postRepository,
            StorageService storageService) {
        this.petRepository = petRepository;
        this.userAccountRepository = userAccountRepository;
        this.petFollowRepository = petFollowRepository;
        this.postRepository = postRepository;
        this.storageService = storageService;
    }

    @Transactional(readOnly = true)
    public Optional<Pet> findPrimaryPetEntity(UUID userId) {
        return petRepository.findFirstByUserIdAndPrimaryTrue(userId);
    }

    @Transactional(readOnly = true)
    public Pet requireCurrentPet(UUID userId) {
        return petRepository.findFirstByUserIdAndPrimaryTrue(userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Completa primero el perfil de tu mascota para entrar a la comunidad."));
    }

    @Transactional
    public PetDtos.PetSummary createOnboardingPet(
            UUID userId,
            String name,
            String animalType,
            String breed,
            String age,
            String story,
            MultipartFile avatar) {

        Optional<Pet> existing = petRepository.findFirstByUserIdAndPrimaryTrue(userId);
        if (existing.isPresent()) {
            return updatePrimaryPet(userId, name, animalType, breed, age, story, avatar);
        }

        validatePetFields(name, animalType, breed, age);

        UserAccount user = userAccountRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario no encontrado."));

        Pet pet = new Pet();
        pet.setUser(user);
        pet.setName(name.trim());
        pet.setHandle(generateUniqueHandle(name.trim(), breed.trim()));
        pet.setAnimalType(animalType.trim());
        pet.setBreed(breed.trim());
        pet.setAge(age.trim());
        pet.setStory(story != null && !story.isBlank() ? story.trim() : null);
        pet.setPrimary(true);

        if (avatar != null && !avatar.isEmpty()) {
            pet.setAvatarUrl(storageService.storeImage(avatar, "avatars"));
        }

        Pet saved = petRepository.save(pet);
        return toPetSummary(saved, saved.getId());
    }

    @Transactional
    public PetDtos.PetSummary updatePrimaryPet(
            UUID userId,
            String name,
            String animalType,
            String breed,
            String age,
            String story,
            MultipartFile avatar) {

        validatePetFields(name, animalType, breed, age);
        Pet pet = requireCurrentPet(userId);

        pet.setName(name.trim());
        pet.setAnimalType(animalType.trim());
        pet.setBreed(breed.trim());
        pet.setAge(age.trim());
        pet.setStory(story != null && !story.isBlank() ? story.trim() : null);

        if (avatar != null && !avatar.isEmpty()) {
            pet.setAvatarUrl(storageService.storeImage(avatar, "avatars"));
        }

        Pet saved = petRepository.save(pet);
        return toPetSummary(saved, saved.getId());
    }

    @Transactional(readOnly = true)
    public List<PetDtos.PetSummary> listDiscoverPets(UUID userId) {
        Pet myPet = requireCurrentPet(userId);
        Set<UUID> followedIds = getFollowedPetIds(myPet.getId());
        return petRepository.findDiscoverablePets(myPet.getId()).stream()
                .map(pet -> toPetSummaryWithFollowedSet(pet, myPet.getId(), followedIds))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PetDtos.PetSummary> listFollowingPets(UUID userId) {
        Pet myPet = requireCurrentPet(userId);
        List<PetFollow> follows = petFollowRepository.findByFollowerPetIdOrderByCreatedAtDesc(myPet.getId());
        Set<UUID> followedIds = follows.stream()
                .map(f -> f.getFollowedPet().getId())
                .collect(Collectors.toSet());
        return follows.stream()
                .map(PetFollow::getFollowedPet)
                .map(pet -> toPetSummaryWithFollowedSet(pet, myPet.getId(), followedIds))
                .toList();
    }

    @Transactional
    public PetDtos.PetSummary toggleFollow(UUID userId, UUID targetPetId) {
        Pet myPet = requireCurrentPet(userId);
        if (myPet.getId().equals(targetPetId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No puedes seguir a tu propia mascota.");
        }
        Pet target = petRepository.findById(targetPetId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mascota no encontrada."));

        Optional<PetFollow> existing = petFollowRepository.findByFollowerPetIdAndFollowedPetId(
                myPet.getId(), target.getId());
        if (existing.isPresent()) {
            petFollowRepository.delete(existing.get());
        } else {
            PetFollow follow = new PetFollow();
            follow.setFollowerPet(myPet);
            follow.setFollowedPet(target);
            petFollowRepository.save(follow);
        }
        return toPetSummary(target, myPet.getId());
    }

    @Transactional(readOnly = true)
    public Set<UUID> getFollowedPetIds(UUID followerPetId) {
        return petFollowRepository.findByFollowerPetIdOrderByCreatedAtDesc(followerPetId).stream()
                .map(f -> f.getFollowedPet().getId())
                .collect(Collectors.toSet());
    }

    @Transactional(readOnly = true)
    public PetDtos.PetSummary toPetSummary(Pet pet, UUID viewerPetId) {
        boolean followed = viewerPetId != null
                && !pet.getId().equals(viewerPetId)
                && petFollowRepository.existsByFollowerPetIdAndFollowedPetId(viewerPetId, pet.getId());
        return buildSummary(pet, viewerPetId, followed);
    }

    private PetDtos.PetSummary toPetSummaryWithFollowedSet(Pet pet, UUID viewerPetId, Set<UUID> followedIds) {
        boolean followed = followedIds.contains(pet.getId());
        return buildSummary(pet, viewerPetId, followed);
    }

    private PetDtos.PetSummary buildSummary(Pet pet, UUID viewerPetId, boolean followed) {
        long followers = petFollowRepository.countByFollowedPetId(pet.getId());
        long following = petFollowRepository.countByFollowerPetId(pet.getId());
        long posts = postRepository.countByPetId(pet.getId());
        boolean mine = viewerPetId != null && pet.getId().equals(viewerPetId);
        var shelter = petRepository.shelterTitle(pet.getUser().getId());
        return new PetDtos.PetSummary(
                pet.getId(),
                pet.getHandle(),
                shelter.orElse(pet.getName()),
                pet.getAnimalType(),
                pet.getBreed(),
                pet.getAge(),
                pet.getStory(),
                pet.getAvatarUrl(),
                followers,
                following,
                posts,
                followed,
                mine,
                shelter.isPresent(),
                mine && (shelter.isPresent() || petRepository.hasShelter(pet.getUser().getId())),
                pet.getCreatedAt()
        );
    }

    private void validatePetFields(String name, String animalType, String breed, String age) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre de tu mascota es obligatorio.");
        }
        if (animalType == null || animalType.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona el tipo de animal.");
        }
        if (breed == null || breed.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indica la raza de tu mascota.");
        }
        if (age == null || age.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indica la edad de tu mascota.");
        }
    }

    public String generateUniqueHandle(String name, String breed) {
        String base = slugify(name);
        if (base.length() < 3) {
            base = base + "_" + slugify(breed);
        }
        if (base.isEmpty()) {
            base = "mascota";
        }
        if (base.length() > 30) {
            base = base.substring(0, 30);
        }
        String candidate = base;
        int suffix = 2;
        while (petRepository.existsByHandleIgnoreCase(candidate)) {
            candidate = base + "_" + suffix;
            suffix++;
        }
        return candidate;
    }

    private String slugify(String input) {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase()
                .replaceAll("[^a-z0-9]+", "_")
                .replaceAll("^_+|_+$", "");
        return normalized;
    }
}
