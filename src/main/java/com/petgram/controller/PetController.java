package com.petgram.controller;

import com.petgram.dto.PetDtos;
import com.petgram.security.AuthenticatedUser;
import com.petgram.service.PetService;
import com.petgram.service.PostService;
import java.util.List;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/pets")
public class PetController {

    private final PetService petService;
    private final PostService postService;

    public PetController(PetService petService, PostService postService) {
        this.petService = petService;
        this.postService = postService;
    }

    @PostMapping(value = "/onboarding", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PetDtos.PetSummary completeOnboarding(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam("name") String name,
            @RequestParam("animalType") String animalType,
            @RequestParam("breed") String breed,
            @RequestParam("age") String age,
            @RequestParam(value = "story", required = false) String story,
            @RequestParam(value = "avatar", required = false) MultipartFile avatar) {
        return petService.createOnboardingPet(principal.userId(), name, animalType, breed, age, story, avatar);
    }

    @PutMapping(value = "/me", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PetDtos.PetSummary updateMyPet(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam("name") String name,
            @RequestParam("animalType") String animalType,
            @RequestParam("breed") String breed,
            @RequestParam("age") String age,
            @RequestParam(value = "story", required = false) String story,
            @RequestParam(value = "avatar", required = false) MultipartFile avatar) {
        return petService.updatePrimaryPet(principal.userId(), name, animalType, breed, age, story, avatar);
    }

    @GetMapping("/discover")
    public List<PetDtos.PetSummary> discover(@AuthenticationPrincipal AuthenticatedUser principal) {
        return petService.listDiscoverPets(principal.userId());
    }

    @GetMapping("/following")
    public List<PetDtos.PetSummary> following(@AuthenticationPrincipal AuthenticatedUser principal) {
        return petService.listFollowingPets(principal.userId());
    }

    @GetMapping("/{petId}")
    public PetDtos.PetDetailResponse getProfile(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID petId) {
        return postService.getPetProfileWithPosts(principal.userId(), petId);
    }

    @PostMapping("/{petId}/follow-toggle")
    public PetDtos.PetSummary toggleFollow(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable UUID petId) {
        return petService.toggleFollow(principal.userId(), petId);
    }
}
