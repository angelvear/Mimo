package com.petgram.storage;

import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

public interface StorageService {
    default String storeImage(MultipartFile file, String folder) {
        if (file != null && file.getSize() > 10L * 1024 * 1024)
            throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE, "Cada foto puede ocupar hasta 10 MB.");
        return store(file, folder, false);
    }

    void storePrivate(UUID id, MultipartFile file);
    InputStream openPrivate(UUID id) throws IOException;
    void removePrivate(UUID id);

    String store(MultipartFile file, String folder, boolean video);
}
