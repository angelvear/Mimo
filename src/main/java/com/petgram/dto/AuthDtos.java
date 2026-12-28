package com.petgram.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {}

    public record AuthConfigResponse(
            String googleClientId,
            boolean googleDemoEnabled
    ) {}

    public record RegisterRequest(
            @NotBlank(message = "Introduce tu correo electrónico.")
            @Email(message = "El formato del correo electrónico no es válido.")
            String email,

            @NotBlank(message = "Introduce una contraseña.")
            @Size(min = 6, max = 100, message = "La contraseña debe tener al menos 6 caracteres.")
            String password
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Introduce tu correo electrónico.")
            @Email(message = "El formato del correo electrónico no es válido.")
            String email,

            @NotBlank(message = "Introduce tu contraseña.")
            String password
    ) {}

    public record GoogleAuthRequest(
            String credential,
            String demoEmail
    ) {}

    public record UserSummary(
            UUID id,
            String email,
            String authProvider
    ) {}

    public record AuthSessionResponse(
            String token,
            UserSummary user,
            boolean hasPetProfile,
            PetDtos.PetSummary pet
    ) {}
}
