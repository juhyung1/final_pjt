package com.ssafy.jobslab.domain.checkin;

import java.net.URI;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

@RestController
@RequestMapping("/api/checkins")
public class CheckinController {
    private final CheckinService service;
    private final CurrentUser user;
    public CheckinController(CheckinService service, CurrentUser user) { this.service=service; this.user=user; }
    @PostMapping public ResponseEntity<CheckinService.Checkin> create(Authentication auth,@Valid @RequestBody CheckinService.Request request) {
        var result=service.create(user.requireId(auth),request);
        return ResponseEntity.created(URI.create("/api/checkins/"+result.id())).body(result);
    }
    @GetMapping public PageResponse<CheckinService.Checkin> list(Authentication auth,@RequestParam(required=false) Long experienceId,@RequestParam(required=false) Long jobRoleId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,@RequestParam(required=false) String sort) {
        return service.list(user.requireId(auth),experienceId,jobRoleId,page,size,sort);
    }
    @GetMapping("/{id}") public CheckinService.Checkin get(Authentication auth,@PathVariable long id) { return service.get(user.requireId(auth),id); }
    @GetMapping("/{id}/deletion-impact") public CheckinService.DeletionImpact deletionImpact(Authentication auth,@PathVariable long id) { return service.deletionImpact(user.requireId(auth),id); }
    @PatchMapping("/{id}") public CheckinService.Checkin update(Authentication auth,@PathVariable long id,@Valid @RequestBody CheckinService.Request request) { return service.update(user.requireId(auth),id,request); }
    @DeleteMapping("/{id}") public ResponseEntity<Void> delete(Authentication auth,@PathVariable long id) { service.delete(user.requireId(auth),id); return ResponseEntity.noContent().build(); }
}
