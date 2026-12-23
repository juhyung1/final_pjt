package com.ssafy.jobslab.domain.experience;

import java.net.URI;
import java.time.LocalDate;
import java.util.Map;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

@RestController
@RequestMapping("/api/experiences")
public class ExperienceController {
    private final ExperienceService service;
    private final CurrentUser currentUser;
    public ExperienceController(ExperienceService service, CurrentUser currentUser) {
        this.service = service; this.currentUser = currentUser;
    }

    @PostMapping
    public ResponseEntity<Map<String, Long>> create(Authentication auth, @Valid @RequestBody ExperienceService.Request request) {
        long id = service.create(currentUser.requireId(auth), request);
        return ResponseEntity.created(URI.create("/api/experiences/" + id)).body(Map.of("id", id));
    }
    @GetMapping
    public PageResponse<ExperienceService.Experience> list(Authentication auth,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to,
            @RequestParam(required = false) String type, @RequestParam(required = false) Long competencyId,
            @RequestParam(required = false) Long jobRoleId, @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "doneDate,desc") String sort) {
        return service.list(currentUser.requireId(auth), from, to, type, competencyId, jobRoleId, keyword, page, size, sort);
    }
    @GetMapping("/{id}")
    public ExperienceService.Experience get(Authentication auth, @PathVariable long id) {
        return service.get(currentUser.requireId(auth), id);
    }
    /** 지우기 전에 함께 사라질 챌린지 인증 수를 알려 준다. */
    @GetMapping("/{id}/deletion-impact")
    public ExperienceService.DeletionImpact deletionImpact(Authentication auth, @PathVariable long id) {
        return service.deletionImpact(currentUser.requireId(auth), id);
    }
    @PatchMapping("/{id}")
    public ExperienceService.Experience update(Authentication auth, @PathVariable long id,
            @Valid @RequestBody ExperienceService.Request request) {
        return service.update(currentUser.requireId(auth), id, request);
    }
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable long id) {
        service.delete(currentUser.requireId(auth), id);
        return ResponseEntity.noContent().build();
    }
}
