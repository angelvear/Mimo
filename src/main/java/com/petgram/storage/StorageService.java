package com.petgram.storage;

import org.springframework.web.multipart.MultipartFile;

public interface StorageService {
    default String storeImage(MultipartFile file, String folder) {
        if (file != null && file.getSize() > 10L * 1024 * 1024)
            throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE, "Cada foto puede ocupar hasta 10 MB.");
        return store(file, folder, false);
    }

    String store(MultipartFile file, String folder, boolean video);
}
