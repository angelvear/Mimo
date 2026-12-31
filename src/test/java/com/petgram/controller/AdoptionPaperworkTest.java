package com.petgram.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import com.petgram.config.ApiExceptionHandler;
import com.petgram.security.JwtAuthenticationFilter;
import com.petgram.security.JwtService;
import com.petgram.security.SecurityConfig;
import com.petgram.service.FolderService;
import com.petgram.service.PetService;
import com.petgram.storage.StorageService;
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

@Testcontainers(disabledWithoutDocker = true)
@WebMvcTest(AdoptionController.class)
@Import({AdoptionPaperworkTest.Database.class, SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "app.jwt.secret=test-secret-key-for-adoption-update-tests-32-bytes")
class AdoptionPaperworkTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private JdbcTemplate db;

    @MockBean
    private StorageService storage;

    @MockBean
    private PetService pets;

    @MockBean
    private FolderService folders;

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @TestConfiguration
    static class Database {
        @Bean
        JdbcTemplate jdbcTemplate() {
            var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
            Flyway.configure().dataSource(source).load().migrate();
            return new JdbcTemplate(source);
        }
    }

    private static final String BASE = "/api/adoptions";
    private static final String PROFILE = BASE + "/adopter-profile";
    private static final String DATA = """
            {"fullName":"Ana Ruiz","email":"ana@example.org","phone":"+34 612345678",
             "documentId":"12345678Z","address":"Calle Sol 1","city":"Madrid","postalCode":"28001","notes":"Tarde"}
            """;
    private final UUID owner = UUID.randomUUID(), adopter = UUID.randomUUID(), other = UUID.randomUUID();
    private final UUID listing = UUID.randomUUID();

    private String token(UUID id) {
        return "Bearer " + jwtService.generateToken(id,id+"@example.org");
    }

    @BeforeEach
    void seed() {
        for (UUID id : java.util.List.of(owner,adopter,other)) {
            db.update("INSERT INTO users(id,email) VALUES (?,?)",id,id+"@example.org");
        }
        db.update("""
            INSERT INTO adoptions(id,owner_id,name,species,age,city,story,photo)
            VALUES (?,?,'Luna','Gato','2','Madrid','Historia','/foto')
            """,listing,owner);
        db.update("INSERT INTO adopter_profiles VALUES (?,?::jsonb)",adopter,"{\"allowed\":true,\"space\":true}");
    }

    private String apply(boolean includeData) throws Exception {
        mockMvc.perform(post(BASE+"/"+listing+"/request").header("Authorization",token(adopter))
                .contentType(MediaType.APPLICATION_JSON).content("{\"adult\":true,\"message\":\"Hola\""
                    +(includeData ? ",\"adopterData\":"+DATA : "")+"}")).andExpect(status().isOk());
        return BASE+"/requests/"+db.queryForObject("SELECT id FROM adoption_requests WHERE adoption_id=?",UUID.class,listing);
    }

    @Test
    void profileIsPrivateAndValidated() throws Exception {
        mockMvc.perform(get(PROFILE)).andExpect(status().isUnauthorized());
        mockMvc.perform(put(PROFILE).contentType(MediaType.APPLICATION_JSON).content(DATA)).andExpect(status().isUnauthorized());
        for (String invalid : java.util.List.of("{\"email\":\"bad\"}","{\"phone\":\"abc\"}","{\"documentId\":\"1\"}")) {
            mockMvc.perform(put(PROFILE).header("Authorization",token(adopter)).contentType(MediaType.APPLICATION_JSON)
                    .content(invalid)).andExpect(status().isBadRequest());
        }
        mockMvc.perform(put(PROFILE).header("Authorization",token(adopter)).contentType(MediaType.APPLICATION_JSON)
                .content(DATA)).andExpect(status().isOk()).andExpect(content().json(DATA));
        mockMvc.perform(get(PROFILE).header("Authorization",token(adopter))).andExpect(status().isOk()).andExpect(content().json(DATA));
        mockMvc.perform(get(PROFILE).header("Authorization",token(other))).andExpect(jsonPath("$.documentId").value(""));
    }

    @Test
    void onlyMatchedParticipantsSeeCurrentData() throws Exception {
        String path = apply(true);
        mockMvc.perform(get(BASE+"/requests").header("Authorization",token(owner)))
                .andExpect(jsonPath("$[0].hasAdopterPaperworkData").value(true))
                .andExpect(jsonPath("$[0].adopterData").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("12345678Z"))));
        mockMvc.perform(get(path+"/paperwork").header("Authorization",token(owner))).andExpect(status().isForbidden());
        mockMvc.perform(put(path).param("status","Match").header("Authorization",token(owner)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("Match"))
                .andExpect(content().json("{\"adopterData\":"+DATA+"}"));
        mockMvc.perform(get(path+"/paperwork").header("Authorization",token(adopter))).andExpect(content().json(DATA));
        mockMvc.perform(get(path+"/paperwork").header("Authorization",token(other))).andExpect(status().isForbidden());
        mockMvc.perform(put(path).param("status","Match").header("Authorization",token(other))).andExpect(status().isForbidden());
        mockMvc.perform(get(path+"/paperwork")).andExpect(status().isUnauthorized());
        for (UUID forbidden : java.util.List.of(owner,other)) {
            mockMvc.perform(put(path+"/paperwork").header("Authorization",token(forbidden))
                    .contentType(MediaType.APPLICATION_JSON).content(DATA)).andExpect(status().isForbidden());
        }
        mockMvc.perform(put(path+"/paperwork").header("Authorization",token(adopter)).contentType(MediaType.APPLICATION_JSON)
                .content(DATA.replace("Madrid","Toledo"))).andExpect(status().isOk());
        mockMvc.perform(get(BASE+"/requests").header("Authorization",token(owner)))
                .andExpect(jsonPath("$[0].adopterData.city").value("Toledo"));
        closeListing();
        mockMvc.perform(get(path+"/paperwork").header("Authorization",token(owner)))
                .andExpect(jsonPath("$.city").value("Toledo"));
    }

    private void closeListing() throws Exception {
        mockMvc.perform(put(BASE+"/"+listing+"/status").param("status","Adoptado").header("Authorization",token(owner)))
                .andExpect(status().isOk());
    }

    @Test
    void legacyApplicationFallsBackToEmailAndDiscardRevokesAccessEvenAfterClosure() throws Exception {
        String path = apply(false);
        mockMvc.perform(put(path).param("status","Más información").header("Authorization",token(owner)))
                .andExpect(jsonPath("$.adopterData").doesNotExist());
        mockMvc.perform(put(path).param("status","Match").header("Authorization",token(owner)))
                .andExpect(jsonPath("$.adopterData.email").value(adopter+"@example.org"));
        mockMvc.perform(put(path).param("status","Descartada").header("Authorization",token(owner)))
                .andExpect(jsonPath("$.adopterData").doesNotExist());
        closeListing();
        mockMvc.perform(get(path+"/paperwork").header("Authorization",token(owner))).andExpect(status().isForbidden());
    }
}