package com.petgram.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.petgram.config.ApiExceptionHandler;
import com.petgram.security.JwtAuthenticationFilter;
import com.petgram.security.JwtService;
import com.petgram.security.SecurityConfig;
import com.petgram.service.FolderService;
import com.petgram.service.PetService;
import com.petgram.storage.StorageService;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AdoptionController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "app.jwt.secret=test-secret-key-for-adoption-update-tests-32-bytes")
class AdoptionControllerUpdateTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockBean
    private JdbcTemplate db;

    @MockBean
    private StorageService storage;

    @MockBean
    private PetService pets;

    @MockBean
    private FolderService folders;

    private static final String VALID_BODY = """
            {
              "name": "Luna Editada",
              "species": "Gato",
              "age": "4 años",
              "city": "Bilbao",
              "story": "Muy cariñosa y tranquila en casa.",
              "status": "Urgente",
              "details": {
                "breed": "Común europeo",
                "sex": "Hembra",
                "energy": "Media",
                "size": "Pequeño",
                "dogs": "No",
                "cats": "Sí",
                "kids": "Sí",
                "health": "Vacunada y esterilizada",
                "alone": "6",
                "play": "45",
                "protectedWindows": true,
                "climbing": true,
                "experience": false,
                "special": false
              }
            }
            """;

    private void stubAccount(UUID userId, boolean demo) {
        Map<String, Object> acc = new HashMap<>();
        acc.put("title", null);
        acc.put("verified", null);
        acc.put("answers", null);
        acc.put("demo", demo);
        when(db.queryForMap(contains("FROM users u"), eq(userId))).thenReturn(acc);
    }

    private void stubExistingListing(UUID listingId, UUID ownerId, String status, boolean active) {
        Map<String, Object> row = new HashMap<>();
        row.put("owner_id", ownerId);
        row.put("status", status);
        row.put("active", active);
        when(db.queryForList(contains("FROM adoptions a WHERE a.id = ?"), eq(listingId)))
                .thenReturn(List.of(row));
    }

    @Test
    void unauthenticatedUserGets401() throws Exception {
        UUID listingId = UUID.randomUUID();
        mockMvc.perform(put("/api/adoptions/{id}", listingId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void ownerCanUpdateListingAndPhotoIsPreserved() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID listingId = UUID.randomUUID();
        String token = jwtService.generateToken(ownerId, "owner@example.com");

        stubAccount(ownerId, false);
        stubExistingListing(listingId, ownerId, "Disponible", true);
        when(db.update(contains("UPDATE adoptions"), any(), any(), any(), any(), any(), any(), any(), eq(listingId), eq(ownerId)))
                .thenReturn(1);

        Map<String, Object> updatedRow = new HashMap<>();
        updatedRow.put("id", listingId);
        updatedRow.put("name", "Luna Editada");
        updatedRow.put("species", "Gato");
        updatedRow.put("age", "4 años");
        updatedRow.put("city", "Bilbao");
        updatedRow.put("story", "Muy cariñosa y tranquila en casa.");
        updatedRow.put("photo", "/uploads/adoptions/original.jpg");
        updatedRow.put("gallery", "[{\"url\":\"/uploads/adoptions/original.jpg\",\"video\":false}]");
        updatedRow.put("status", "Urgente");
        updatedRow.put("details", "{\"breed\":\"Común europeo\",\"sex\":\"Hembra\"}");
        updatedRow.put("publisher", "individual");
        updatedRow.put("title", null);
        updatedRow.put("demo", false);
        updatedRow.put("mine", true);
        updatedRow.put("choice", null);
        updatedRow.put("requested", false);

        when(db.queryForList(contains("FROM active_adoptions a"), eq(ownerId), eq(ownerId), eq(ownerId), eq(ownerId), eq(listingId)))
                .thenReturn(List.of(updatedRow));

        mockMvc.perform(put("/api/adoptions/{id}", listingId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Luna Editada"))
                .andExpect(jsonPath("$.species").value("Gato"))
                .andExpect(jsonPath("$.city").value("Bilbao"))
                .andExpect(jsonPath("$.status").value("Urgente"))
                .andExpect(jsonPath("$.photo").value("/uploads/adoptions/original.jpg"))
                .andExpect(jsonPath("$.mine").value(true));

        verify(db).update(
                contains("UPDATE adoptions"),
                eq("Luna Editada"),
                eq("Gato"),
                eq("4 años"),
                eq("Bilbao"),
                eq("Muy cariñosa y tranquila en casa."),
                contains("\"breed\":\"Común europeo\""),
                eq("Urgente"),
                eq(listingId),
                eq(ownerId));
    }

    @Test
    void otherAuthenticatedUserGets403Forbidden() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();
        UUID listingId = UUID.randomUUID();
        String otherToken = jwtService.generateToken(otherUserId, "other@example.com");

        stubAccount(otherUserId, false);
        stubExistingListing(listingId, ownerId, "Disponible", true);

        mockMvc.perform(put("/api/adoptions/{id}", listingId)
                        .header("Authorization", "Bearer " + otherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("Solo puedes editar tus propias fichas de adopción."));

        verify(db, never()).update(contains("UPDATE adoptions"), any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void editingDemoListingGets403Forbidden() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID demoListingId = UUID.randomUUID();
        String token = jwtService.generateToken(userId, "user@example.com");

        stubAccount(userId, false);
        stubExistingListing(demoListingId, null, "Disponible", true);

        mockMvc.perform(put("/api/adoptions/{id}", demoListingId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY))
                .andExpect(status().isForbidden());

        verify(db, never()).update(anyString(), any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void nonExistentListingGets404NotFound() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID missingId = UUID.randomUUID();
        String token = jwtService.generateToken(userId, "user@example.com");

        stubAccount(userId, false);
        when(db.queryForList(contains("FROM adoptions a WHERE a.id = ?"), eq(missingId)))
                .thenReturn(List.of());

        mockMvc.perform(put("/api/adoptions/{id}", missingId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY))
                .andExpect(status().isNotFound());
    }

    @Test
    void blankNameGets400BadRequest() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID listingId = UUID.randomUUID();
        String token = jwtService.generateToken(ownerId, "owner@example.com");

        String invalidBody = """
                {
                  "name": "   ",
                  "species": "Perro",
                  "age": "2 años",
                  "city": "Madrid",
                  "story": "Historia válida",
                  "details": {}
                }
                """;

        mockMvc.perform(put("/api/adoptions/{id}", listingId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("El nombre es obligatorio."));
    }

    @Test
    void invalidStatusGets400BadRequest() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID listingId = UUID.randomUUID();
        String token = jwtService.generateToken(ownerId, "owner@example.com");

        stubAccount(ownerId, false);
        stubExistingListing(listingId, ownerId, "Disponible", true);

        String invalidStatusBody = """
                {
                  "name": "Luna",
                  "species": "Perro",
                  "age": "2 años",
                  "city": "Madrid",
                  "story": "Historia válida",
                  "status": "Invalido",
                  "details": {}
                }
                """;

        mockMvc.perform(put("/api/adoptions/{id}", listingId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidStatusBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Estado no válido."));
    }

    @Test
    void markingAsAdoptedAlsoClosesAdoptionRequests() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID listingId = UUID.randomUUID();
        String token = jwtService.generateToken(ownerId, "owner@example.com");

        stubAccount(ownerId, false);
        stubExistingListing(listingId, ownerId, "Disponible", true);
        when(db.update(contains("UPDATE adoptions"), any(), any(), any(), any(), any(), any(), eq("Adoptado"), eq(listingId), eq(ownerId)))
                .thenReturn(1);
        when(db.update(contains("UPDATE adoption_requests SET status='Adoptado'"), eq(listingId)))
                .thenReturn(1);

        Map<String, Object> updatedRow = new HashMap<>();
        updatedRow.put("id", listingId);
        updatedRow.put("name", "Luna");
        updatedRow.put("status", "Adoptado");
        updatedRow.put("mine", true);
        when(db.queryForList(contains("FROM active_adoptions a"), eq(ownerId), eq(ownerId), eq(ownerId), eq(ownerId), eq(listingId)))
                .thenReturn(List.of(updatedRow));

        String adoptedBody = """
                {
                  "name": "Luna",
                  "species": "Perro",
                  "age": "2 años",
                  "city": "Madrid",
                  "story": "Adoptada felizmente.",
                  "status": "Adoptado",
                  "details": {"breed": "Mestizo"}
                }
                """;

        mockMvc.perform(put("/api/adoptions/{id}", listingId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(adoptedBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("Adoptado"));

        verify(db).update(contains("UPDATE adoption_requests SET status='Adoptado'"), eq(listingId));
    }
}
