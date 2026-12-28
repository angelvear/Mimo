package com.petgram.storage;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/**
 * Adaptador directo a Supabase Storage REST API para cuando se migre del entorno Docker local
 * al plan gratuito de Supabase sin cambiar código en controladores ni frontend.
 */
@Service
@ConditionalOnProperty(name = "app.storage.provider", havingValue = "supabase")
public class SupabaseStorageService implements StorageService {

    private final String supabaseUrl;
    private final String serviceKey;
    private final String bucket;
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public SupabaseStorageService(
            @Value("${app.storage.supabase-url}") String supabaseUrl,
            @Value("${app.storage.supabase-service-key}") String serviceKey,
            @Value("${app.storage.supabase-bucket:petgram-media}") String bucket) {
        this.supabaseUrl = supabaseUrl.endsWith("/") ? supabaseUrl.substring(0, supabaseUrl.length() - 1) : supabaseUrl;
        this.serviceKey = serviceKey;
        this.bucket = bucket;
    }

    @Override
    public String store(MultipartFile file, String folder, boolean video) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debes seleccionar una imagen.");
        }
        String contentType = file.getContentType() != null ? file.getContentType() : "image/jpeg";
        if ((!video && !contentType.startsWith("image/"))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El archivo debe ser una imagen válida.");
        }

        String ext = contentType.contains("png") ? ".png" : contentType.contains("webp") ? ".webp" : ".jpg";
        if (video) ext = "video/webm".equals(contentType) ? ".webm" : ".mp4";
        String objectPath = folder + "/" + UUID.randomUUID() + ext;
        String uploadEndpoint = supabaseUrl + "/storage/v1/object/" + bucket + "/" + objectPath;

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(uploadEndpoint))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .header("Content-Type", contentType)
                    .header("x-upsert", "true")
                    .POST(HttpRequest.BodyPublishers.ofInputStream(() -> {
                        try { return file.getInputStream(); }
                        catch (IOException e) { throw new java.io.UncheckedIOException(e); }
                    }))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                return supabaseUrl + "/storage/v1/object/public/" + bucket + "/" + objectPath;
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Supabase Storage respondió con estado " + response.statusCode());
        } catch (IOException | InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error subiendo archivo a Supabase.");
        }
    }
}
