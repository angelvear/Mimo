package com.petgram.storage;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@ConditionalOnProperty(name = "app.storage.provider", havingValue = "local", matchIfMissing = true)
public class LocalFileStorageService implements StorageService {

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(".jpg", ".jpeg", ".png", ".webp", ".gif");
    private final Path rootDir;

    public LocalFileStorageService(@Value("${app.storage.local-dir:./uploads}") String localDir) {
        this.rootDir = Paths.get(localDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.rootDir);
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo inicializar el directorio de subidas local", e);
        }
    }

    private Path privateFile(UUID id) {
        return rootDir.resolveSibling("private-chat").resolve(id.toString());
    }

    @Override
    public void storePrivate(UUID id, MultipartFile file) {
        Path path = privateFile(id);
        try (var in = file.getInputStream()) {
            Files.createDirectories(path.getParent());
            Files.copy(in, path);
        } catch (IOException e) {
            removePrivate(id);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "No se pudo guardar el archivo.");
        }
    }

    @Override
    public InputStream openPrivate(UUID id) throws IOException {
        return Files.newInputStream(privateFile(id));
    }

    @Override
    public void removePrivate(UUID id) {
        try {
            Files.deleteIfExists(privateFile(id));
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo eliminar el archivo privado.", e);
        }
    }

    @Override
    public String store(MultipartFile file, String folder, boolean video) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debes seleccionar una imagen.");
        }
        String contentType = file.getContentType();
        if (contentType == null || (!video && !contentType.startsWith("image/"))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El archivo debe ser una imagen válida.");
        }

        String original = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "";
        String ext = ".jpg";
        for (String candidate : ALLOWED_EXTENSIONS) {
            if (original.endsWith(candidate)) {
                ext = candidate;
                break;
            }
        }
        if (".jpg".equals(ext) && "image/png".equalsIgnoreCase(contentType)) {
            ext = ".png";
        } else if (".jpg".equals(ext) && "image/webp".equalsIgnoreCase(contentType)) {
            ext = ".webp";
        }

        if (video) ext = "video/webm".equals(contentType) ? ".webm" : ".mp4";
        String safeFolder = folder.replaceAll("[^a-zA-Z0-9_-]", "");
        String filename = UUID.randomUUID() + ext;

        try {
            Path targetFolder = rootDir.resolve(safeFolder);
            Files.createDirectories(targetFolder);
            Path destination = targetFolder.resolve(filename).normalize();
            if (!destination.startsWith(targetFolder)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ruta de archivo no permitida.");
            }
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, destination, StandardCopyOption.REPLACE_EXISTING);
            }
            return "/uploads/" + safeFolder + "/" + filename;
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error guardando el archivo.");
        }
    }
}
