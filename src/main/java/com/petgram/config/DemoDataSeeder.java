package com.petgram.config;

import com.petgram.domain.Pet;
import com.petgram.domain.PetFollow;
import com.petgram.domain.Post;
import com.petgram.domain.PostComment;
import com.petgram.domain.PostLike;
import com.petgram.domain.UserAccount;
import com.petgram.repository.PetFollowRepository;
import com.petgram.repository.PetRepository;
import com.petgram.repository.PostCommentRepository;
import com.petgram.repository.PostLikeRepository;
import com.petgram.repository.PostRepository;
import com.petgram.repository.UserAccountRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@org.springframework.context.annotation.Profile("!render & !supabase & !prod")
@Component
public class DemoDataSeeder implements CommandLineRunner {

    private final UserAccountRepository userRepository;
    private final PetRepository petRepository;
    private final PostRepository postRepository;
    private final PostLikeRepository likeRepository;
    private final PostCommentRepository commentRepository;
    private final PetFollowRepository followRepository;
    private final PasswordEncoder passwordEncoder;

    public DemoDataSeeder(
            UserAccountRepository userRepository,
            PetRepository petRepository,
            PostRepository postRepository,
            PostLikeRepository likeRepository,
            PostCommentRepository commentRepository,
            PetFollowRepository followRepository,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.petRepository = petRepository;
        this.postRepository = postRepository;
        this.likeRepository = likeRepository;
        this.commentRepository = commentRepository;
        this.followRepository = followRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (petRepository.count() > 0) {
            return;
        }

        Instant now = Instant.now();

        Pet bruno = createSeedPet(
                "bruno@petgram.local",
                "bruno_golden",
                "Bruno",
                "Perro",
                "Golden Retriever",
                "3 años",
                "Adoptado de cachorro en Asturias. Experto en robar calcetines y buscar piñas en el parque todas las mañanas.",
                "/seed/bruno.jpg",
                now.minus(5, ChronoUnit.DAYS)
        );

        Pet mishi = createSeedPet(
                "mishi@petgram.local",
                "mishi_sol",
                "Mishi",
                "Gato",
                "Común Europeo Naranja",
                "2 años",
                "Catador oficial de rayos de sol junto a las macetas. Duerme dieciséis horas y corre a las tres de la madrugada.",
                "/seed/mishi.jpg",
                now.minus(4, ChronoUnit.DAYS)
        );

        Pet copito = createSeedPet(
                "copito@petgram.local",
                "copito_belier",
                "Copito",
                "Conejo",
                "Belier Holandés",
                "8 meses",
                "Pequeño pero con mucha energía. Si escucha abrir la nevera aparece dando saltos en menos de tres segundos.",
                "/seed/copito.jpg",
                now.minus(3, ChronoUnit.DAYS)
        );

        Pet kiwi = createSeedPet(
                "kiwi@petgram.local",
                "kiwi_plumas",
                "Kiwi",
                "Ave",
                "Cotorra de mejillas verdes",
                "4 años",
                "Supervisor de teletrabajo a tiempo completo. Sabe silbar dos canciones y picotear las teclas cuando quiere mimos.",
                "/seed/kiwi.jpg",
                now.minus(2, ChronoUnit.DAYS)
        );

        Post pBruno = createPost(bruno, "/seed/bruno.jpg",
                "Tarde perfecta de carreras por el césped. Hoy batió su récord trayendo la pelota 14 veces seguidas.",
                now.minus(5, ChronoUnit.HOURS));

        Post pMishi = createPost(mishi, "/seed/mishi.jpg",
                "Control de calidad de la ventana del salón superado. Las plantas siguen intactas... por ahora.",
                now.minus(3, ChronoUnit.HOURS));

        Post pCopito = createPost(copito, "/seed/copito.jpg",
                "Hora de la merienda crujiente. Nada supera las hojas frescas de zanahoria después de la siesta.",
                now.minus(95, ChronoUnit.MINUTES));

        Post pKiwi = createPost(kiwi, "/seed/kiwi.jpg",
                "Ayudando con el café de la mañana antes de empezar la primera reunión del día.",
                now.minus(35, ChronoUnit.MINUTES));

        like(pBruno, mishi);
        like(pBruno, copito);
        like(pBruno, kiwi);
        like(pMishi, bruno);
        like(pMishi, kiwi);
        like(pCopito, bruno);
        like(pCopito, mishi);
        like(pKiwi, bruno);
        like(pKiwi, mishi);
        like(pKiwi, copito);

        comment(pBruno, mishi, "Ese collar azul te queda genial, Bruno.", now.minus(4, ChronoUnit.HOURS));
        comment(pMishi, kiwi, "Cuidado con esa maceta que nos conocemos.", now.minus(2, ChronoUnit.HOURS));
        comment(pCopito, bruno, "¡Guárdame un trocito de zanahoria!", now.minus(60, ChronoUnit.MINUTES));
        comment(pKiwi, copito, "El mejor compañero de escritorio.", now.minus(15, ChronoUnit.MINUTES));

        follow(bruno, mishi);
        follow(mishi, bruno);
        follow(copito, bruno);
        follow(kiwi, mishi);
    }

    private Pet createSeedPet(
            String email,
            String handle,
            String name,
            String animalType,
            String breed,
            String age,
            String story,
            String avatarUrl,
            Instant createdAt) {
        UserAccount user = new UserAccount();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode("petgram123"));
        user.setAuthProvider("LOCAL");
        user.setCreatedAt(createdAt);
        UserAccount savedUser = userRepository.save(user);

        Pet pet = new Pet();
        pet.setUser(savedUser);
        pet.setHandle(handle);
        pet.setName(name);
        pet.setAnimalType(animalType);
        pet.setBreed(breed);
        pet.setAge(age);
        pet.setStory(story);
        pet.setAvatarUrl(avatarUrl);
        pet.setPrimary(true);
        pet.setCreatedAt(createdAt);
        return petRepository.save(pet);
    }

    private Post createPost(Pet pet, String imageUrl, String caption, Instant createdAt) {
        Post post = new Post();
        post.setPet(pet);
        post.setImageUrl(imageUrl);
        post.setCaption(caption);
        post.setCreatedAt(createdAt);
        return postRepository.save(post);
    }

    private void like(Post post, Pet pet) {
        PostLike like = new PostLike();
        like.setPost(post);
        like.setPet(pet);
        likeRepository.save(like);
    }

    private void comment(Post post, Pet pet, String content, Instant createdAt) {
        PostComment c = new PostComment();
        c.setPost(post);
        c.setPet(pet);
        c.setContent(content);
        c.setCreatedAt(createdAt);
        commentRepository.save(c);
    }

    private void follow(Pet follower, Pet followed) {
        PetFollow f = new PetFollow();
        f.setFollowerPet(follower);
        f.setFollowedPet(followed);
        followRepository.save(f);
    }
}
