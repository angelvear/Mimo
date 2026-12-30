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
    private final boolean demoAccount;
    private final GoogleIdTokenVerifier verifier;

    public GoogleTokenVerifier(
            @Value("${app.google.client-id:}") String googleClientId,
            @Value("${app.demo-account:false}") boolean demoAccount) {
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        this.demoAccount = demoAccount;
        this.verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                .setAudience(List.of(this.googleClientId))
                .build();
    }

    public String getGoogleClientId() {
        return googleClientId;
    }

    public boolean hasDemoAccount() {
        return demoAccount;
    }

    public GoogleIdentity verify(String idToken) {
        if (googleClientId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "El acceso con Google aún no está configurado.");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Falta la credencial de Google.");
        }
        try {
            var token = verifier.verify(idToken.trim());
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
