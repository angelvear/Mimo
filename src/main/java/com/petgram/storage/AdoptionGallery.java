package com.petgram.storage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

public final class AdoptionGallery {
    private static final long MB = 1024L * 1024;

    private static void require(boolean valid, String reason) {
        if (!valid) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
    }

    private static boolean isVideo(MultipartFile file) {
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

    // Nonnegative positions reference the owner's previous gallery. Negative ones reference new uploads.
    public static ArrayNode save(StorageService storage, JsonNode previous, List<MultipartFile> files,
                                 List<Integer> order) {
        if (order == null) order = java.util.stream.IntStream.range(0, files.size()).map(i -> -1-i).boxed().toList();
        require(!order.isEmpty() && order.size() <= 10 && new HashSet<>(order).size()==order.size(),
            "Incluye entre 1 y 10 archivos sin repetir.");
        require(order.stream().filter(i -> i != null && i < 0).count()==files.size(), "Faltan archivos.");
        require(files.stream().mapToLong(MultipartFile::getSize).sum() <= 200*MB, "Máximo 200 MB por subida.");
        var videos = files.stream().map(AdoptionGallery::isVideo).toList();
        for (Integer i : order)
            require(i != null && i >= -files.size() && i < previous.size(), "Revisa el orden de la galería.");
        int first = order.get(0);
        require(!(first < 0 ? videos.get(-1-first) : previous.get(first).path("video").asBoolean()),
                "La portada debe ser una foto.");
        ArrayNode gallery = JsonNodeFactory.instance.arrayNode();
        for (int i : order) {
            if (i >= 0) gallery.add(previous.get(i));
            else {
                int index = -1-i;
                boolean video = videos.get(index);
                String url = storage.store(files.get(index), "adoptions", video);
                gallery.addObject().put("url",url).put("video",video);
            }
        }
        return gallery;
    }
}
