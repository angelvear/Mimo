package com.petgram.controller;

import com.petgram.security.AuthenticatedUser;
import com.petgram.storage.MediaUpload;
import com.petgram.storage.StorageService;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.web.multipart.MultipartFile;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/chat")
public class ChatController {
    private final JdbcTemplate db;

    private final StorageService storage;

    public ChatController(JdbcTemplate db, StorageService storage) {
        this.storage = storage;
        this.db = db;
    }

    private UUID peer(UUID me, UUID pet) {
        return db.queryForList("""
                SELECT user_id FROM pets WHERE id=? AND user_id<>? AND is_primary
                AND EXISTS (SELECT 1 FROM pets WHERE user_id=? AND is_primary)
                """, UUID.class, pet, me, me).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil no disponible."));
    }

    @GetMapping("/unread")
    public Integer unread(@AuthenticationPrincipal AuthenticatedUser user) {
        return db.queryForObject("SELECT count(*) FROM direct_messages WHERE recipient=? AND NOT seen",
                Integer.class, user.userId());
    }

    @GetMapping
    public List<Map<String,Object>> inbox(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "") String q) {
        UUID me = user.userId();
        String term = q.strip().replaceFirst("^@", "");
        if (!term.isBlank()) {
            return db.queryForList("""
                    SELECT id,name,handle,avatar_url FROM pets
                    WHERE is_primary AND user_id<>? AND
                    (strpos(lower(name),lower(?))>0 OR strpos(lower(handle),lower(?))>0)
                    ORDER BY name,id LIMIT 30
                    """, me, term, term);
        }
        return db.queryForList("""
                WITH messages AS (
                    SELECT *, CASE WHEN sender=? THEN recipient ELSE sender END AS other
                    FROM direct_messages WHERE sender=? OR recipient=?
                ), latest AS (
                    SELECT DISTINCT ON (other) other,id,body,media_type,sent_at,sender,
                    count(*) FILTER (WHERE recipient=? AND NOT seen) OVER (PARTITION BY other) AS unread
                    FROM messages ORDER BY other,id DESC
                )
                SELECT p.id,p.name,p.handle,p.avatar_url,l.body,l.media_type,l.sent_at,l.sender=? AS mine,l.unread
                FROM latest l JOIN pets p ON p.user_id=l.other AND p.is_primary ORDER BY l.id DESC
                """, me, me, me, me, me);
    }

    record Privacy(String audience) {}

    @GetMapping("/privacy")
    public Privacy privacy(@AuthenticationPrincipal AuthenticatedUser user) {
        return new Privacy(db.queryForObject("SELECT message_privacy FROM users WHERE id=?",
                String.class, user.userId()));
    }

    @PutMapping("/privacy")
    public Privacy updatePrivacy(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody Privacy setting) {
        if (setting.audience() == null ||
                !List.of("everyone", "followers", "mutual", "nobody").contains(setting.audience())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Elige quién puede enviarte mensajes.");
        }
        db.update("UPDATE users SET message_privacy=? WHERE id=?", setting.audience(), user.userId());
        return setting;
    }

    @GetMapping("/{pet}")
    public Map<String,Object> thread(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID pet,
            @RequestParam(defaultValue = "9223372036854775807") long before) {
        UUID me = user.userId();
        var profile = db.queryForList("""
                SELECT p.name,p.handle,p.avatar_url,p.user_id,
                    EXISTS(SELECT 1 FROM chat_blocks WHERE owner_id=? AND blocked_id=p.user_id) AS blocked,
                    NOT can_message(?,p.user_id) AS unavailable
                FROM pets p WHERE p.id=? AND p.is_primary AND p.user_id<>?
                    AND EXISTS (SELECT 1 FROM pets WHERE user_id=? AND is_primary)
                """, me, me, pet, me, me).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil no disponible."));
        UUID other = (UUID) profile.remove("user_id");
        var messages = db.queryForList("""
                SELECT id,body,media_type,sent_at,sender=? AS mine FROM direct_messages
                WHERE ((sender=? AND recipient=?) OR (sender=? AND recipient=?))
                AND id<? ORDER BY id DESC LIMIT 40
                """, me, me, other, other, me, before);
        return Map.of("profile", profile, "messages", messages, "blocked", profile.remove("blocked"),
                "unavailable", profile.remove("unavailable"));
    }

    record Message(String body) {}

    @PostMapping("/{pet}")
    public Map<String,Object> send(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID pet,
            @RequestBody Message message) {
        UUID me = user.userId(), other = peer(me, pet);
        String body = message.body() == null ? "" : message.body().strip();
        if (body.isBlank() || body.length() > 2000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escribe entre 1 y 2000 caracteres.");
        }
        return insert(me, other, body, null, null);
    }

    @PostMapping("/{pet}/media")
    public Map<String,Object> sendMedia(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID pet,
            @RequestParam MultipartFile file, @RequestParam(defaultValue = "") String caption) {
        UUID me = user.userId(), other = peer(me, pet);
        if (!Boolean.TRUE.equals(db.queryForObject("SELECT can_message(?,?)", Boolean.class, me, other)))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes enviar mensajes a este perfil.");
        if (caption.length() > 2000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El texto supera los 2000 caracteres.");
        MediaUpload.validateAndIsVideo(file);
        UUID id = UUID.randomUUID();
        storage.storePrivate(id, file);
        try {
            return insert(me, other, caption.strip(), id, file.getContentType());
        } catch (RuntimeException e) {
            try { storage.removePrivate(id); }
            catch (RuntimeException cleanup) { e.addSuppressed(cleanup); }
            throw e;
        }
    }

    @GetMapping("/media/{id}")
    public void download(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id,
            HttpServletResponse response) throws IOException {
        var media = db.queryForList("""
                SELECT media_id,media_type FROM direct_messages WHERE id=? AND media_id IS NOT NULL
                AND (sender=? OR recipient=?)
                """, id, user.userId(), user.userId()).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Archivo no disponible."));
        try (var stream = storage.openPrivate((UUID) media.get("media_id"))) {
            response.setContentType((String) media.get("media_type"));
            response.setHeader("Cache-Control", "private, no-store");
            response.setHeader("X-Content-Type-Options", "nosniff");
            stream.transferTo(response.getOutputStream());
        }
    }

    private Map<String,Object> insert(UUID me, UUID other, String body, UUID media, String type) {
        return db.queryForList("""
                INSERT INTO direct_messages(sender,recipient,body,media_id,media_type)
                SELECT ?,?,?,?,? WHERE can_message(?,?)
                RETURNING id,body,media_type,sent_at,true AS mine
                """, me, other, body, media, type, me, other).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "No puedes enviar mensajes a este perfil."));
    }

    @PostMapping("/{pet}/read")
    public void read(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID pet,
            @RequestParam long through) {
        UUID me = user.userId();
        db.update("UPDATE direct_messages SET seen=true WHERE recipient=? AND sender=? AND id<=? AND NOT seen",
                me, peer(me, pet), through);
    }

    @PutMapping("/{pet}/block")
    public void block(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID pet,
            @RequestParam boolean enabled) {
        UUID me = user.userId(), other = peer(me, pet);
        db.update(enabled ? "INSERT INTO chat_blocks(owner_id,blocked_id) VALUES (?,?) ON CONFLICT DO NOTHING"
                : "DELETE FROM chat_blocks WHERE owner_id=? AND blocked_id=?", me, other);
    }
}
