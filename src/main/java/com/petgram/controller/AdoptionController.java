package com.petgram.controller;

import com.petgram.security.AuthenticatedUser;
import com.petgram.storage.StorageService;
import com.petgram.service.PetService;
import com.petgram.service.FolderService;
import com.petgram.storage.AdoptionGallery;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/adoptions")
public class AdoptionController {
    private final JdbcTemplate db;
    private final StorageService storage;
    private final ObjectMapper mapper;

    private final PetService pets;
    private final FolderService folders;

    public AdoptionController(JdbcTemplate db, StorageService storage, ObjectMapper mapper, PetService pets, FolderService folders) {
        this.folders = folders;
        this.pets = pets;
        this.mapper = mapper;
        this.db = db;
        this.storage = storage;
    }

    @GetMapping
    public List<Map<String,Object>> list(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam(required=false) UUID id) {
        return db.queryForList("""
            SELECT a.id, a.name, a.species, a.age, a.city, a.story, a.photo, media.gallery::text AS gallery, a.status, a.details::text AS details, a.publisher, a.title,
                   a.owner_id IS NULL AS demo, a.owner_id = ? AS mine, c.choice,
                   r.user_id IS NOT NULL AS requested
            FROM active_adoptions a JOIN adoptions media ON media.id=a.id
            LEFT JOIN adoption_choices c ON c.adoption_id=a.id AND c.user_id=?
            LEFT JOIN adoption_requests r ON r.adoption_id=a.id AND r.user_id=?
            WHERE (a.owner_id IS NULL OR a.owner_id=? OR a.status NOT IN ('Adoptado','No disponible')) AND a.id=coalesce(?,a.id)
            ORDER BY a.created_at DESC
            """, user.userId(), user.userId(), user.userId(), user.userId(), id);
    }

    private void requirePersonalAccount(AuthenticatedUser user) {
        if (Boolean.TRUE.equals(account(user).get("demo")))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Usa una cuenta personal para publicar o contactar.");
    }

    private static final List<String> STATUSES = List.of(
            "Disponible", "En proceso", "Reservado", "En acogida", "Urgente", "No disponible", "Adoptado");

    public record Listing(@NotBlank @Size(max=60) String name, @NotBlank @Size(max=40) String species,
                          @NotBlank @Size(max=40) String age, @NotBlank @Size(max=80) String city,
                          @NotBlank @Size(max=800) String story) {}

    public record UpdateListing(
            @NotBlank(message = "El nombre es obligatorio.")
            @Size(max = 60, message = "El nombre no puede superar los 60 caracteres.") String name,
            @NotBlank(message = "La especie es obligatoria.")
            @Size(max = 40, message = "La especie no puede superar los 40 caracteres.") String species,
            @NotBlank(message = "La edad es obligatoria.")
            @Size(max = 40, message = "La edad no puede superar los 40 caracteres.") String age,
            @NotBlank(message = "El municipio es obligatorio.")
            @Size(max = 80, message = "El municipio no puede superar los 80 caracteres.") String city,
            @NotBlank(message = "La historia es obligatoria.")
            @Size(max = 800, message = "La historia no puede superar los 800 caracteres.") String story,
            JsonNode details,
            String status) {}

    @GetMapping("/account")
    public Map<String,Object> account(@AuthenticationPrincipal AuthenticatedUser u) {
        return db.queryForMap("""
            SELECT s.title,s.verified,p.answers::text AS answers, (lower(u.email) LIKE '%@petgram.local' OR u.google_sub LIKE 'google-demo-%') AS demo FROM users u
            LEFT JOIN shelters s ON s.user_id=u.id LEFT JOIN adopter_profiles p ON p.user_id=u.id
            WHERE u.id=?
            """,u.userId());
    }

    @PutMapping("/profile")
    public void preferences(@AuthenticationPrincipal AuthenticatedUser u, @RequestBody JsonNode answers) {
        requirePersonalAccount(u);
        validate(answers);
        db.update("""
            INSERT INTO adopter_profiles VALUES (?,?::jsonb)
            ON CONFLICT(user_id) DO UPDATE SET answers=excluded.answers
            """,u.userId(),answers.toString());
    }

    private void validate(JsonNode value) {
        if (value == null || !value.isObject() || value.toString().length()>5000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Revisa los datos.");
    }

    @Transactional
    @PostMapping("/shelter")
    public void registerShelter(@AuthenticationPrincipal AuthenticatedUser u,@RequestParam String name,
                                @RequestParam(required=false) MultipartFile logo, @RequestParam(required=false) String story) {
        requirePersonalAccount(u);
        if (name.isBlank() || name.length()>100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Nombre incorrecto.");
        check(db.update("INSERT INTO shelters(user_id,title) VALUES(?,?) ON CONFLICT DO NOTHING",u.userId(),name.strip()));
        if (pets.findPrimaryPetEntity(u.userId()).isEmpty()) {
            String title = name.strip();
            pets.createOnboardingPet(u.userId(), title.substring(0, Math.min(80, title.length())),
                    "Protectora", "Asociación", "—", story, logo);
        }
    }

    @Transactional
    @PostMapping
    public Map<String,UUID> publish(@AuthenticationPrincipal AuthenticatedUser user, @Valid @ModelAttribute Listing listing,
                        @RequestParam(required=false) List<MultipartFile> photo, @RequestPart JsonNode details,
                        @RequestParam(required=false) UUID folderId,
                        @RequestParam(required=false) UUID sourcePost, @RequestParam(required=false) String caption,
                        @RequestParam(defaultValue="individual") String publisher) {
        requirePersonalAccount(user);
        validate(details);
        if (!List.of("individual", "foster", "shelter").contains(publisher))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Tipo de publicación no válido.");
        if ("shelter".equals(publisher) && !Boolean.TRUE.equals(account(user).get("verified")))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Se requiere una protectora verificada.");
        boolean shelter = "shelter".equals(publisher);
        if (shelter && sourcePost == null) folders.requireFolder(user.userId(),folderId);
        if (sourcePost != null && !shelter)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo una protectora puede vincular publicaciones.");
        if (caption != null && caption.length() > 1000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El pie de foto supera los 1000 caracteres.");
        var gallery = mapper.createArrayNode();
        if (sourcePost != null) {
            var images = db.queryForList("""
                SELECT p.image_url FROM posts p JOIN pets m ON m.id=p.pet_id
                WHERE p.id=? AND m.user_id=? AND p.adoption_id IS NULL FOR UPDATE OF p
                """,String.class,sourcePost,user.userId());
            check(images.size());
            gallery.addObject().put("url",images.getFirst()).put("video",false);
        } else {
            gallery = AdoptionGallery.save(storage, gallery, photo == null ? List.of() : photo, null);
        }
        String url = gallery.get(0).get("url").asText();
        UUID listingId = db.queryForObject("""
                INSERT INTO adoptions(owner_id,name,species,age,city,story,photo,details,publisher,gallery)
                VALUES(?,?,?,?,?,?,?,?::jsonb,?,?::jsonb) RETURNING id
                """, UUID.class, user.userId(), listing.name().strip(), listing.species().strip(), listing.age().strip(),
                listing.city().strip(), listing.story().strip(), url, details.toString(), publisher, gallery.toString());
        if (sourcePost != null) {
            check(db.update("UPDATE posts SET adoption_id=? WHERE id=? AND adoption_id IS NULL",listingId,sourcePost));
        } else if (shelter) {
            check(db.update("""
                INSERT INTO posts(id,pet_id,image_url,caption,adoption_id,folder_id)
                SELECT gen_random_uuid(),id,?,?,?,? FROM pets WHERE user_id=? AND is_primary
                """,url, caption == null || caption.isBlank() ? listing.story() : caption.strip(), listingId,folderId,user.userId()));
        }
        return Map.of("id",listingId);
    }

    @PutMapping("/{id}")
    @Transactional
    public Map<String, Object> update(@AuthenticationPrincipal AuthenticatedUser user,
                                      @PathVariable UUID id,
                                      @Valid @RequestBody UpdateListing listing) {
        requirePersonalAccount(user);
        var existing = db.queryForList("""
            SELECT a.owner_id, a.status,
                   EXISTS (SELECT 1 FROM active_adoptions x WHERE x.id = a.id) AS active
            FROM adoptions a WHERE a.id = ?
            """, id);
        if (existing.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Ficha de adopción no encontrada.");
        }
        UUID ownerId = (UUID) existing.getFirst().get("owner_id");
        if (ownerId == null || !ownerId.equals(user.userId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo puedes editar tus propias fichas de adopción.");
        }
        if (!Boolean.TRUE.equals(existing.getFirst().get("active"))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Esta ficha o solicitud ya no está disponible. Actualiza la lista.");
        }
        validate(listing.details());
        String nextStatus = listing.status() == null || listing.status().isBlank()
                ? (String) existing.getFirst().get("status")
                : listing.status().strip();
        if (!STATUSES.contains(nextStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Estado no válido.");
        }
        check(db.update("""
            UPDATE adoptions
            SET name = ?, species = ?, age = ?, city = ?, story = ?, details = ?::jsonb, status = ?
            WHERE id = ? AND owner_id = ? AND id IN (SELECT id FROM active_adoptions)
            """,
            listing.name().strip(),
            listing.species().strip(),
            listing.age().strip(),
            listing.city().strip(),
            listing.story().strip(),
            listing.details().toString(),
            nextStatus,
            id,
            user.userId()));
        if ("Adoptado".equals(nextStatus)) {
            closeRequests(id);
        }
        var updated = list(user, id);
        if (updated.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Esta ficha o solicitud ya no está disponible. Actualiza la lista.");
        }
        return updated.getFirst();
    }

    @PostMapping("/{id}/gallery")
    @Transactional
    public void editGallery(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id,
                            @RequestParam(required=false) List<MultipartFile> photo,
                            @RequestParam List<Integer> order, @RequestParam String original)
            throws com.fasterxml.jackson.core.JsonProcessingException {
        requirePersonalAccount(user);
        var rows = db.queryForList("""
            SELECT gallery::text FROM adoptions WHERE id=? AND owner_id=?
            AND id IN (SELECT id FROM active_adoptions) FOR UPDATE
            """,String.class,id,user.userId());
        check(rows.size());
        var previous = mapper.readTree(rows.get(0));
        if (!rows.get(0).equals(original))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"La galería ha cambiado. Actualiza la página.");
        var updated = AdoptionGallery.save(storage, previous, photo==null ? List.of() : photo, order);
        db.update("UPDATE adoptions SET photo=?, gallery=?::jsonb WHERE id=? AND owner_id=?",
                updated.get(0).get("url").asText(),updated.toString(),id,user.userId());
    }

    @PutMapping("/{id}/choice")
    public void choose(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id,
                       @RequestParam String choice) {
        requirePersonalAccount(user);
        if ("clear".equals(choice)) {
            db.update("DELETE FROM adoption_choices WHERE user_id=? AND adoption_id=?", user.userId(), id);
            return;
        }
        if (!List.of("saved","passed").contains(choice))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Opción desconocida.");
        check(db.update("""
            INSERT INTO adoption_choices(user_id,adoption_id,choice)
            SELECT ?, id, ? FROM active_adoptions WHERE id=? AND owner_id IS DISTINCT FROM ?
            ON CONFLICT(user_id,adoption_id) DO UPDATE SET choice=excluded.choice
            """, user.userId(), choice, id, user.userId()));
    }

    private static final String PAPERWORK = """
            (COALESCE(w.data, '{}'::jsonb) || jsonb_build_object(
                'email', COALESCE(NULLIF(w.data->>'email',''),u.email)))::text
            """;

    private AdopterData decode(String json) {
        try {
            return mapper.readValue(json, AdopterData.class);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Formato de datos de adopción incorrecto.");
        }
    }

    @GetMapping("/adopter-profile")
    public AdopterData paperwork(@AuthenticationPrincipal AuthenticatedUser user) {
        requirePersonalAccount(user);
        return decode(db.queryForObject("SELECT " + PAPERWORK + """
            FROM users u LEFT JOIN adopter_paperwork w ON w.user_id=u.id WHERE u.id=?
            """, String.class, user.userId()));
    }

    private void savePaperwork(UUID userId, AdopterData data) {
        if (data.empty()) {
            db.update("DELETE FROM adopter_paperwork WHERE user_id=?", userId);
            return;
        }
        db.update("""
            INSERT INTO adopter_paperwork(user_id,data) VALUES (?,?::jsonb)
            ON CONFLICT(user_id) DO UPDATE SET data=excluded.data
            """, userId, mapper.valueToTree(data).toString());
    }

    @Transactional
    @PutMapping("/adopter-profile")
    public AdopterData updatePaperwork(@AuthenticationPrincipal AuthenticatedUser user,
                                       @Valid @RequestBody AdopterData data) {
        requirePersonalAccount(user);
        savePaperwork(user.userId(), data);
        return paperwork(user);
    }

    public record Application(@AssertTrue boolean adult, @NotBlank @Size(max=600) String message,
                              @Valid AdopterData adopterData) {}

    @Transactional
    @PostMapping("/{id}/request")
    public void apply(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id,
                      @Valid @RequestBody Application application) {
        requirePersonalAccount(user);
        db.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE",UUID.class,user.userId());
        if (db.queryForObject("SELECT count(*) FROM adoption_requests WHERE user_id=? AND status NOT IN ('Descartada','Adoptado')",Integer.class,user.userId())>=3)
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Puedes tener hasta tres solicitudes activas.");
        check(db.update("""
            INSERT INTO adoption_requests(adoption_id,user_id,profile,message)
            SELECT a.id, p.user_id,
                CASE WHEN p.answers->>'species'=a.species THEN
                    CASE WHEN a.species='Perro' THEN p.answers
                         ELSE p.answers - 'walk' - 'garden' - 'sport' END
                ELSE p.answers - ARRAY['walk','garden','sport','play','protectedWindows','climbing',
                    'roam','rabbitSpace','chewing','interaction','flight','enrichment','dailyCare','habitat','climate']
                END, ? FROM active_adoptions a
            JOIN adopter_profiles p ON p.user_id=?
            WHERE a.id=? AND a.owner_id<>p.user_id AND a.status IN ('Disponible','Urgente','En acogida','En proceso')
            AND p.answers->>'allowed'='true' AND p.answers->>'space'='true'
            AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['cats','dogs','kids']) k
                WHERE p.answers->>k='true' AND a.details->>k='No')
            AND (a.species<>'Perro' OR a.details->>'garden' IS DISTINCT FROM 'true'
                 OR (p.answers->>'species'='Perro' AND p.answers->>'garden'='true'))
            AND (a.details->>'special' IS DISTINCT FROM 'true' OR p.answers->>'special'='true')
            AND (a.details->>'experience' IS DISTINCT FROM 'true' OR p.answers->>'experience'='true')
            ON CONFLICT DO NOTHING
            """,application.message(),user.userId(),id));
        if (application.adopterData()!=null) savePaperwork(user.userId(),application.adopterData());
    }

    @GetMapping("/requests")
    public List<Map<String,Object>> requests(@AuthenticationPrincipal AuthenticatedUser user) {
        return requestRows(user.userId(), null);
    }

    private List<Map<String,Object>> requestRows(UUID viewer, UUID requestId) {
        var rows = db.queryForList("""
            SELECT a.name,a.photo,r.id,r.status,r.message,r.profile::text AS profile,
                r.adoption_id, a.owner_id=? AS incoming,
                w.user_id IS NOT NULL AS "hasAdopterPaperworkData",
                CASE WHEN r.status='Match' OR (r.status='Adoptado' AND r.matched_at_close)
                     THEN %s END AS "adopterData"
            FROM adoption_requests r JOIN adoptions a ON a.id=r.adoption_id
            JOIN users u ON u.id=r.user_id
            LEFT JOIN adopter_paperwork w ON w.user_id=r.user_id
            WHERE (r.user_id=? OR (a.owner_id=? AND EXISTS (SELECT 1 FROM active_adoptions x WHERE x.id=a.id)))
              AND (?::uuid IS NULL OR r.id=?)
            """.formatted(PAPERWORK), viewer, viewer, viewer, requestId, requestId);
        for (var row : rows) {
            row.computeIfPresent("adopterData", (key, json) -> decode((String)json));
        }
        return rows;
    }

    private Map<String,Object> requestRow(UUID viewer, UUID id) {
        return requestRows(viewer,id).stream().findFirst().orElseThrow(AdoptionController::forbidden);
    }

    private static ResponseStatusException forbidden() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN,"Sin acceso a esta solicitud.");
    }

    @GetMapping("/requests/{id}/paperwork")
    public AdopterData requestPaperwork(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) {
        var data = (AdopterData)requestRow(user.userId(),id).get("adopterData");
        if (data == null) throw forbidden();
        return data;
    }

    @Transactional
    @PutMapping("/requests/{id}/paperwork")
    public AdopterData updateRequestPaperwork(@AuthenticationPrincipal AuthenticatedUser user,
                                              @PathVariable UUID id, @Valid @RequestBody AdopterData data) {
        var row = requestRow(user.userId(),id);
        if (!Boolean.FALSE.equals(row.get("incoming")) || row.get("adopterData")==null) throw forbidden();
        return updatePaperwork(user,data);
    }

    @Transactional
    @PutMapping("/requests/{id}")
    public Map<String,Object> decide(@AuthenticationPrincipal AuthenticatedUser u,@PathVariable UUID id,@RequestParam String status) {
        if (!List.of("Match","Descartada","Más información").contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Estado no válido.");
        int changed = db.update("""
            UPDATE adoption_requests r SET status=? FROM active_adoptions a
            WHERE a.id=r.adoption_id AND r.id=? AND a.owner_id=?
            AND r.status IN ('Pendiente','Más información','Match') AND a.status<>'Adoptado'
            """,status,id,u.userId());
        var row = requestRow(u.userId(),id);
        if (!Boolean.TRUE.equals(row.get("incoming"))) throw forbidden();
        check(changed);
        return row;
    }

    @DeleteMapping("/requests/{id}")
    public void withdraw(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) {
        check(db.update("DELETE FROM adoption_requests WHERE id=? AND user_id=?", id, user.userId()));
    }

    private void authorizeChat(UUID id,UUID uid) {
        check(db.queryForObject("""
            SELECT count(*) FROM adoption_requests r JOIN active_adoptions a ON a.id=r.adoption_id
            WHERE r.id=? AND ? IN (a.owner_id,r.user_id)
            AND r.status IN ('Match','Más información')
            """,Integer.class,id,uid));
    }

    @GetMapping("/requests/{id}/messages")
    public List<Map<String,Object>> chat(@AuthenticationPrincipal AuthenticatedUser u,@PathVariable UUID id) {
        authorizeChat(id,u.userId());
        return db.queryForList("SELECT body,sender=? AS mine,sent_at FROM adoption_messages WHERE request_id=? ORDER BY id",u.userId(),id);
    }

    @PostMapping("/requests/{id}/messages")
    public void send(@AuthenticationPrincipal AuthenticatedUser u,@PathVariable UUID id,@RequestParam String body) {
        authorizeChat(id,u.userId());
        if (body.isBlank() || body.length()>1000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Revisa el mensaje.");
        db.update("INSERT INTO adoption_messages(request_id,sender,body) VALUES(?,?,?)",id,u.userId(),body.strip());
    }

    private void closeRequests(UUID id) {
        db.update("""
            UPDATE adoption_requests SET status='Adoptado',
                matched_at_close=(status='Match' OR matched_at_close)
            WHERE adoption_id=?
            """,id);
    }

    @PutMapping("/{id}/status")
    @Transactional
    public void status(@AuthenticationPrincipal AuthenticatedUser u,@PathVariable UUID id,@RequestParam String status) {
        if (!STATUSES.contains(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Estado no válido.");
        check(db.update("UPDATE adoptions SET status=? WHERE id=? AND owner_id=? AND id IN (SELECT id FROM active_adoptions)",status,id,u.userId()));
        if (status.equals("Adoptado")) closeRequests(id);
    }

    @PostMapping("/{id}/report")
    public void report(@AuthenticationPrincipal AuthenticatedUser u,@PathVariable UUID id,@RequestParam String reason) {
        if (reason.isBlank() || reason.length()>500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Revisa el motivo.");
        db.update("INSERT INTO adoption_reports VALUES(?,?,?) ON CONFLICT DO NOTHING",id,u.userId(),reason);
    }

    @DeleteMapping("/{id}")
    public void close(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable UUID id) {
        check(db.update("DELETE FROM adoptions WHERE id=? AND owner_id=?", id, user.userId()));
    }

    private void check(int count) {
        if (count == 0) throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Esta ficha o solicitud ya no está disponible. Actualiza la lista.");
    }
}