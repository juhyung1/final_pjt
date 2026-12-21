package com.ssafy.jobslab.domain.team.controller;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackItem;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackList;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackRequest;
import com.ssafy.jobslab.domain.team.service.FeedbackService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** JL11 작업 피드백 (WD-01). 모두 회원 전용. 읽기·쓰기 권한과 채택 권한은 FeedbackService 가 정한다. */
@Tag(name = "팀")
@RestController
public class FeedbackController {

	private final FeedbackService service;
	private final CurrentUser currentUser;

	public FeedbackController(FeedbackService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "경험의 피드백 목록", description = "주인과 그 경험이 공유된 팀의 지금 팀원만. 그 밖은 404 EXPERIENCE_NOT_FOUND. shared 는 지금 내 팀에 공유 중인지. 오래된 순.")
	@GetMapping("/api/experiences/{id}/feedbacks")
	public FeedbackList list(Authentication auth, @PathVariable long id) {
		return service.list(currentUser.requireId(auth), id);
	}

	@Operation(summary = "피드백 쓰기", description = "body 1~500자. 내 기록은 403 OWN_EXPERIENCE, 공유 안 된 경험·다른 팀·없는 경험은 404 EXPERIENCE_NOT_FOUND.")
	@PostMapping("/api/experiences/{id}/feedbacks")
	public ResponseEntity<FeedbackItem> create(Authentication auth, @PathVariable long id,
			@Valid @RequestBody FeedbackRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.create(currentUser.requireId(auth), id, request.body()));
	}

	@Operation(summary = "피드백 수정 (작성자만)", description = "body 1~500자. 지금 볼 수 있는 내 피드백만(팀을 나갔거나 공유가 꺼졌으면 404 FEEDBACK_NOT_FOUND). 남의 피드백은 보이면 403 NOT_AUTHOR, 안 보이면 404. 채택된 피드백은 409 FEEDBACK_ADOPTED. 고치면 updatedAt 이 채워진다.")
	@PatchMapping("/api/feedbacks/{id}")
	public FeedbackItem update(Authentication auth, @PathVariable long id, @Valid @RequestBody FeedbackRequest request) {
		return service.update(currentUser.requireId(auth), id, request.body());
	}

	@Operation(summary = "피드백 삭제 (작성자만)", description = "남의 피드백은 보이면 403 NOT_AUTHOR, 안 보이면 404 FEEDBACK_NOT_FOUND. 채택된 피드백을 지우면 채택도 사라진다.")
	@DeleteMapping("/api/feedbacks/{id}")
	public ResponseEntity<Void> delete(Authentication auth, @PathVariable long id) {
		service.delete(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "피드백 채택 (기록 주인만)", description = "채택은 S-08에 \"채택한 피드백\"으로 보이기만 한다. 점수·근거·AI 브리핑에는 들어가지 않는다. 주인이 아니면 403 NOT_OWNER(볼 수 없는 사람은 404).")
	@PostMapping("/api/feedbacks/{id}/adoption")
	public FeedbackItem adopt(Authentication auth, @PathVariable long id) {
		return service.adopt(currentUser.requireId(auth), id);
	}

	@Operation(summary = "채택 취소 (기록 주인만)", description = "채택돼 있지 않아도 204.")
	@DeleteMapping("/api/feedbacks/{id}/adoption")
	public ResponseEntity<Void> unadopt(Authentication auth, @PathVariable long id) {
		service.unadopt(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

}
