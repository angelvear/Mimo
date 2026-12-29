package com.petgram.storage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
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

    // Nonnegative positions reference the owner's previous gallery. Negative ones reference new uploads.
    public static ArrayNode save(StorageService storage, JsonNode previous, List<MultipartFile> files,
                                 List<Integer> order) {
        if (order == null) order = java.util.stream.IntStream.range(0, files.size()).map(i -> -1-i).boxed().toList();
        require(!order.isEmpty() && order.size() <= 10 && new HashSet<>(order).size()==order.size(),
            "Incluye entre 1 y 10 archivos sin repetir.");
        require(order.stream().filter(i -> i != null && i < 0).count()==files.size(), "Faltan archivos.");
        require(files.stream().mapToLong(MultipartFile::getSize).sum() <= 200*MB, "Máximo 200 MB por subida.");
        var videos = files.stream().map(MediaUpload::validateAndIsVideo).toList();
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
