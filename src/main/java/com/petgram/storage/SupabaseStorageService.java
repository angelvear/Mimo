package com.petgram.storage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@ConditionalOnProperty(name = "app.storage.provider", havingValue = "supabase")
public class SupabaseStorageService implements StorageService {
    private static final Map<String,String> TYPES = Map.of(
        "image/jpeg",".jpg", "image/png",".png", "image/webp",".webp", "image/gif",".gif",
        "video/mp4",".mp4", "video/webm",".webm");
    private final String base;
    private final String key;
    private final String bucket;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper json;
    private boolean ready, chatReady;

    public SupabaseStorageService(@Value("${app.storage.supabase-url}") String url,
            @Value("${app.storage.supabase-service-key}") String key,
            @Value("${app.storage.supabase-bucket}") String bucket, ObjectMapper json) {
        if (!url.matches("https://[a-z0-9-]+[.]supabase[.]co/?") || !bucket.matches("[a-zA-Z0-9_-]+")
                || key.isBlank() || key.startsWith("sb_publishable_")) {
            throw new IllegalArgumentException("Revisa el proyecto, la clave de servidor y el bucket de Supabase.");
        }
        this.base = url.replaceFirst("/$", "") + "/storage/v1";
        this.key = key;
        this.bucket = bucket;
        this.json = json;
    }

    private HttpRequest.Builder request(String path) {
        var builder = HttpRequest.newBuilder(URI.create(base + path))
                .timeout(Duration.ofMinutes(3)).header("apikey", key);
        if (!key.startsWith("sb_secret_")) builder.header("Authorization", "Bearer " + key);
        return builder;
    }

    private HttpResponse<String> send(HttpRequest request) throws IOException, InterruptedException {
        var result = client.send(request, HttpResponse.BodyHandlers.ofString());
        if (result.statusCode() / 100 != 2)
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Supabase Storage respondió con estado " + result.statusCode());
        return result;
    }

    // Do not change the visibility of an existing private bucket.
    private synchronized void prepareBucket(boolean chat) throws IOException, InterruptedException {
        if (chat ? chatReady : ready) return;
        String name = chat ? bucket + "-chat" : bucket;
        var buckets = json.readTree(send(request("/bucket").GET().build()).body());
        for (JsonNode info : buckets) {
            if (name.equals(info.path("id").asText())) {
                if (!info.path("public").isBoolean() || info.path("public").asBoolean() == chat)
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                            "Revisa la visibilidad del bucket de almacenamiento.");
                if (chat) chatReady = true;
                else ready = true;
                return;
            }
        }
        var config = Map.of("name",name,"id",name,"public",!chat,
                "allowed_mime_types",TYPES.keySet(),"file_size_limit",50*1024*1024);
        send(request("/bucket").header("Content-Type","application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(config))).build());
        if (chat) chatReady = true;
        else ready = true;
    }

    @Override
    public String store(MultipartFile file, String folder, boolean video) {
        if (file == null || file.isEmpty() || file.getContentType() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona un archivo.");
        String type = file.getContentType();
        if (!TYPES.containsKey(type) || video != type.startsWith("video/"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Formato de archivo no admitido.");
        String path = bucket + "/" + folder + "/" + UUID.randomUUID() + TYPES.get(type);
        upload(path, file, false);
        return base + "/object/public/" + path;
    }

    private String privatePath(UUID id) {
        return bucket + "-chat/" + id;
    }

    @Override
    public void storePrivate(UUID id, MultipartFile file) {
        upload(privatePath(id), file, true);
    }

    @Override
    public InputStream openPrivate(UUID id) throws IOException {
        try {
            var response = client.send(request("/object/authenticated/" + privatePath(id)).GET().build(),
                    HttpResponse.BodyHandlers.ofInputStream());
            if (response.statusCode() == 200) return response.body();
            response.body().close();
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "No se pudo recuperar el archivo.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        }
    }

    @Override
    public void removePrivate(UUID id) {
        try {
            send(request("/object/" + privatePath(id)).DELETE().build());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private void upload(String path, MultipartFile file, boolean chat) {
        String type = file.getContentType();
        try {
            prepareBucket(chat);
            send(request("/object/" + path).header("Content-Type",type)
                    .POST(HttpRequest.BodyPublishers.ofInputStream(() -> {
                        try { return file.getInputStream(); }
                        catch (IOException e) { throw new UncheckedIOException(e); }
                    })).build());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Subida interrumpida.");
        } catch (IOException | UncheckedIOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "No se pudo conectar con Supabase Storage.");
        }
    }
}