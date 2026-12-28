package com.petgram.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GoogleTokenVerifier {

    public record GoogleIdentity(String sub, String email) {}

    private final String googleClientId;
    private final boolean demoEnabled;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public GoogleTokenVerifier(
            @Value("${app.google.client-id:}") String googleClientId,
            @Value("${app.google.demo-enabled:true}") boolean demoEnabled,
            ObjectMapper objectMapper) {
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        this.demoEnabled = demoEnabled;
        this.objectMapper = objectMapper;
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
                "Configura GOOGLE_CLIENT_ID o utiliza el acceso Google de prueba local.");
    }

    private GoogleIdentity verifyRealIdToken(String idToken) {
        String url = "https://oauth2.googleapis.com/tokeninfo?id_token="
                + URLEncoder.encode(idToken, StandardCharsets.UTF_8);
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .GET()
                    .build();
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "El token de Google no es válido.");
            }
            JsonNode node = objectMapper.readTree(res.body());
            String aud = node.path("aud").asText("");
            if (!googleClientId.isEmpty() && !googleClientId.equals(aud)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "El cliente OAuth de Google no coincide.");
            }
            String email = node.path("email").asText("").trim().toLowerCase();
            String sub = node.path("sub").asText("").trim();
            boolean verified = "true".equalsIgnoreCase(node.path("email_verified").asText("false"));
            if (email.isEmpty() || sub.isEmpty() || !verified) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tu cuenta de Google requiere email verificado.");
            }
            return new GoogleIdentity(sub, email);
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "No se pudo verificar la cuenta con Google.");
        }
    }
}
