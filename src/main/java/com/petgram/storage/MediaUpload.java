package com.petgram.storage;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

public final class MediaUpload {
    private static final long MB = 1024L * 1024;

    private static void require(boolean valid, String reason) {
        if (!valid) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
    }

    public static boolean validateAndIsVideo(MultipartFile file) {
        String type = file.getContentType();
        require(type != null && !file.isEmpty(), "Hay un archivo vacío o sin formato.");
        try (var in = file.getInputStream()) {
            String header = new String(in.readNBytes(32), StandardCharsets.ISO_8859_1);
            boolean valid = switch (type) {
                case "image/jpeg" -> header.startsWith("\u00ff\u00d8\u00ff");
                case "image/png" -> header.startsWith("\u0089PNG\r\n\032\n");
                case "image/webp" -> header.startsWith("RIFF") && header.startsWith("WEBP", 8);
                case "video/mp4" -> header.startsWith("ftyp", 4) &&
                    header.substring(8).matches("(?s)(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV).*");
                case "video/webm" -> header.startsWith("\u001aE\u00df\u00a3");
                default -> false;
            };
            require(valid, "Elige fotos JPG, PNG o WebP y vídeos MP4 o WebM válidos.");
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No se pudo leer el archivo.");
        }
        boolean video = type.startsWith("video/");
        require(file.getSize() <= (video ? 50 : 10) * MB, "Máximo 10 MB por foto y 50 MB por vídeo.");
        return video;
    }

}
