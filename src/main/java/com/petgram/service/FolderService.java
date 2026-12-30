package com.petgram.service;

import com.petgram.dto.PetDtos.Folder;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FolderService {
    private final NamedParameterJdbcTemplate db;

    public FolderService(NamedParameterJdbcTemplate db) {
        this.db = db;
    }

    private UUID owner(UUID userId) {
        return db.queryForList("""
                SELECT p.id FROM pets p JOIN shelters s ON s.user_id=p.user_id
                WHERE p.user_id=:user AND p.is_primary
                """, Map.of("user",userId), UUID.class).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Solo las protectoras pueden organizar fotos en carpetas."));
    }

    public List<Folder> list(UUID userId) {
        return db.query("SELECT id,name FROM photo_folders WHERE pet_id=:pet ORDER BY lower(name)",
                Map.of("pet",owner(userId)), (rs,i) -> new Folder(rs.getObject("id",UUID.class),rs.getString("name")));
    }

    public List<Folder> published(UUID petId) {
        return db.query("""
                SELECT f.id, f.name FROM photo_folders f WHERE f.pet_id=:pet
                AND EXISTS (SELECT 1 FROM posts p WHERE p.pet_id=f.pet_id AND p.folder_id=f.id)
                ORDER BY lower(f.name)
                """, Map.of("pet",petId), (rs,i) -> new Folder(rs.getObject("id",UUID.class),rs.getString("name")));
    }

    private void check(boolean found) {
        if (!found) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No se encontró la carpeta o alguna foto.");
    }

    // Mantiene la carpeta disponible hasta que termine la transacción de publicación.
    public void requireFolder(UUID userId, UUID id) {
        if (id == null) return;
        check(!db.queryForList("SELECT id FROM photo_folders WHERE pet_id=:pet AND id=:id FOR KEY SHARE",
                Map.of("pet",owner(userId),"id",id), UUID.class).isEmpty());
    }

    @Transactional
    public Folder save(UUID userId, UUID id, String name) {
        UUID key = id == null ? UUID.randomUUID() : id;
        var params = Map.of("pet",owner(userId), "id",key, "name",name.strip());
        try {
            check(db.update(id == null
                ? "INSERT INTO photo_folders(id,pet_id,name) VALUES (:id,:pet,:name)"
                : "UPDATE photo_folders SET name=:name WHERE pet_id=:pet AND id=:id",params)==1);
            return new Folder(key,name.strip());
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Ya existe una carpeta con ese nombre.");
        }
    }

    public void delete(UUID userId, UUID id) {
        check(db.update("DELETE FROM photo_folders WHERE pet_id=:pet AND id=:id",
                Map.of("pet",owner(userId),"id",id))==1);
    }

    @Transactional
    public void move(UUID userId, UUID folderId, Set<UUID> posts) {
        UUID pet = owner(userId);
        requireFolder(userId,folderId);
        var params = new org.springframework.jdbc.core.namedparam.MapSqlParameterSource()
                .addValue("folder",folderId).addValue("pet",pet).addValue("posts",posts);
        check(db.update("UPDATE posts SET folder_id=:folder WHERE pet_id=:pet AND id IN (:posts)",params)==posts.size());
    }
}
