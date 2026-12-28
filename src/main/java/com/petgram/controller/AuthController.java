package com.petgram.controller;

import com.petgram.domain.Pet;
import com.petgram.domain.UserAccount;
import com.petgram.dto.AuthDtos;
import com.petgram.dto.PetDtos;
import com.petgram.repository.UserAccountRepository;
import com.petgram.security.AuthenticatedUser;
import com.petgram.security.GoogleTokenVerifier;
import com.petgram.security.JwtService;
import com.petgram.service.PetService;
import jakarta.validation.Valid;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserAccountRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final PetService petService;

    public AuthController(
            UserAccountRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            GoogleTokenVerifier googleTokenVerifier,
            PetService petService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.googleTokenVerifier = googleTokenVerifier;
        this.petService = petService;
    }

    @GetMapping("/config")
    public AuthDtos.AuthConfigResponse getConfig() {
        return new AuthDtos.AuthConfigResponse(
                googleTokenVerifier.getGoogleClientId(),
                googleTokenVerifier.isDemoEnabled()
        );
    }

    @PostMapping("/register")
    @Transactional
    public AuthDtos.AuthSessionResponse register(@Valid @RequestBody AuthDtos.RegisterRequest req) {
        String cleanEmail = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(cleanEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe una cuenta registrada con ese correo.");
        }

        UserAccount user = new UserAccount();
        user.setEmail(cleanEmail);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setAuthProvider("LOCAL");
        UserAccount saved = userRepository.save(user);

        return buildSession(saved);
    }

    @PostMapping("/login")
    @Transactional(readOnly = true)
    public AuthDtos.AuthSessionResponse login(@Valid @RequestBody AuthDtos.LoginRequest req) {
        String cleanEmail = req.email().trim().toLowerCase();
        UserAccount user = userRepository.findByEmailIgnoreCase(cleanEmail)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Correo o contraseña incorrectos."));

        if (user.getPasswordHash() == null || !passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            if ("GOOGLE".equalsIgnoreCase(user.getAuthProvider()) && user.getPasswordHash() == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Esta cuenta fue creada con Google. Pulsa 'Continuar con Google'.");
            }
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Correo o contraseña incorrectos.");
        }

        return buildSession(user);
    }

    @PostMapping("/google")
    @Transactional
    public AuthDtos.AuthSessionResponse googleAuth(@RequestBody AuthDtos.GoogleAuthRequest req) {
        GoogleTokenVerifier.GoogleIdentity identity = googleTokenVerifier.verify(req.credential(), req.demoEmail());

        Optional<UserAccount> bySub = userRepository.findByGoogleSub(identity.sub());
        UserAccount user;
        if (bySub.isPresent()) {
            user = bySub.get();
        } else {
            Optional<UserAccount> byEmail = userRepository.findByEmailIgnoreCase(identity.email());
            if (byEmail.isPresent()) {
                user = byEmail.get();
                if (identity.sub().startsWith("google-demo-")) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Usa el método de acceso original de esta cuenta.");
                }
                user.setGoogleSub(identity.sub());
                user = userRepository.save(user);
            } else {
                UserAccount created = new UserAccount();
                created.setEmail(identity.email());
                created.setAuthProvider("GOOGLE");
                created.setGoogleSub(identity.sub());
                user = userRepository.save(created);
            }
        }

        return buildSession(user);
    }

    @GetMapping("/me")
    @Transactional(readOnly = true)
    public AuthDtos.AuthSessionResponse me(@AuthenticationPrincipal AuthenticatedUser principal) {
        UserAccount user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión no válida."));
        return buildSession(user);
    }

    private AuthDtos.AuthSessionResponse buildSession(UserAccount user) {
        String token = jwtService.generateToken(user.getId(), user.getEmail());
        Optional<Pet> primaryPet = petService.findPrimaryPetEntity(user.getId());
        PetDtos.PetSummary petSummary = primaryPet
                .map(p -> petService.toPetSummary(p, p.getId()))
                .orElse(null);

        return new AuthDtos.AuthSessionResponse(
                token,
                new AuthDtos.UserSummary(user.getId(), user.getEmail(), user.getAuthProvider()),
                petSummary != null,
                petSummary
        );
    }
}
