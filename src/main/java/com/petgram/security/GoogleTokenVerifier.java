package com.petgram.security;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GoogleTokenVerifier {

    public record GoogleIdentity(String sub, String email) {}

    private final String googleClientId;
    private final boolean demoEnabled;
    private final GoogleIdTokenVerifier verifier;

    public GoogleTokenVerifier(
            @Value("${app.google.client-id:}") String googleClientId,
            @Value("${app.google.demo-enabled:true}") boolean demoEnabled) {
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        this.demoEnabled = demoEnabled && this.googleClientId.isBlank();
        this.verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                .setAudience(List.of(this.googleClientId))
                .build();
    }

    public String getGoogleClientId() {
        return googleClientId;
    }

    public boolean isDemoEnabled() {
        return demoEnabled;
    }

    public GoogleIdentity verify(String credential, String demoEmail) {
        if (credential != null && !credential.isBlank()) {
            return verifyRealIdToken(credential.trim());
        }
        if (demoEnabled && demoEmail != null && !demoEmail.isBlank()) {
            String cleanEmail = demoEmail.trim().toLowerCase();
            if (!cleanEmail.contains("@") || !cleanEmail.contains(".")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Introduce un correo de Google válido.");
            }
            return new GoogleIdentity("google-demo-" + cleanEmail, cleanEmail);
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Falta la credencial de Google.");
    }

    private GoogleIdentity verifyRealIdToken(String idToken) {
        if (googleClientId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "El acceso con Google aún no está configurado.");
        }
        try {
            var token = verifier.verify(idToken);
            if (token != null) {
                var payload = token.getPayload();
                if (Boolean.TRUE.equals(payload.getEmailVerified()) && payload.getEmail() != null
                        && !payload.getEmail().isBlank() && payload.getSubject() != null && !payload.getSubject().isBlank()) {
                    return new GoogleIdentity(payload.getSubject(), payload.getEmail().trim().toLowerCase(Locale.ROOT));
                }
            }
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credencial de Google no válida.");
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "No se pudo verificar la cuenta de Google. Vuelve a intentarlo.");
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google no pudo verificar esta cuenta.");
    }
}
