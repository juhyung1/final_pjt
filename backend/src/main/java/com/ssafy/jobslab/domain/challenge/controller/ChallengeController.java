package com.ssafy.jobslab.domain.challenge.controller;

import java.time.LocalDate;
import java.util.List;

import org.springframework.core.io.FileSystemResource;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.CertificationRequest;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeDetail;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeSummary;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ImageDraftRequest;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.Progress;
import com.ssafy.jobslab.domain.challenge.service.ChallengeImageDraftService;
import com.ssafy.jobslab.domain.challenge.service.ChallengeImageDraftService.ImageDraft;
import com.ssafy.jobslab.domain.challenge.service.ChallengeImageStore;
import com.ssafy.jobslab.domain.challenge.service.ChallengeService;
import com.ssafy.jobslab.domain.challenge.service.ChallengeService.CreateForm;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.error.ApiException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** F1312 챌린지 정보, F1313 참여·인증 (API 명세 2.11). 모두 로그인 필요, 등록·이미지 교체·삭제·이미지 만들기는 ADMIN. */
@Tag(name = "챌린지")
@RestController
public class ChallengeController {

	private final ChallengeService challengeService;
	private final ChallengeImageStore imageStore;
	private final CurrentUser currentUser;
	private final ChallengeImageDraftService imageDraftService;

	public ChallengeController(ChallengeService challengeService, ChallengeImageStore imageStore,
			CurrentUser currentUser, ChallengeImageDraftService imageDraftService) {
		this.challengeService = challengeService;
		this.imageStore = imageStore;
		this.imageDraftService = imageDraftService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "챌린지 목록", description = "진행 중 → 시작 전 → 끝남 순. joined·achieved 는 내 참여 기준.")
	@GetMapping("/api/challenges")
	public List<ChallengeSummary> list(Authentication authentication) {
		return challengeService.list(currentUser.requireId(authentication));
	}

	@Operation(summary = "챌린지 등록 (ADMIN)", description = "multipart. image 는 jpg·png·webp, 5MB 이하 (선택).")
	@PostMapping(path = "/api/challenges", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	public ChallengeDetail create(Authentication authentication, @RequestParam(required = false) String title,
			@RequestParam(required = false) String description, @RequestParam(required = false) Long jobRoleId,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
			@RequestParam(required = false) Integer targetCount,
			@RequestPart(name = "image", required = false) MultipartFile image) {
		long adminId = requireAdmin(authentication);
		return challengeService.create(adminId,
				new CreateForm(title, description, jobRoleId, startDate, endDate, targetCount), image);
	}

	@Operation(summary = "챌린지 이미지 만들기 (ADMIN)",
			description = "AI 가 제목·설명·직무로 그린 이미지 바이트를 돌려준다. 저장하지 않으며, 쓰려면 등록 요청의 image 로 보낸다.")
	@PostMapping(path = "/api/challenges/image-drafts", consumes = MediaType.APPLICATION_JSON_VALUE)
	public ResponseEntity<byte[]> imageDraft(Authentication authentication, @RequestBody ImageDraftRequest request) {
		ImageDraft draft = imageDraftService.create(requireAdmin(authentication), request.title(), request.description(),
				request.jobRoleId());
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.header("X-Content-Type-Options", "nosniff")
				.contentType(draft.mediaType())
				.body(draft.bytes());
	}

	@Operation(summary = "챌린지 이미지 교체 (ADMIN)",
			description = "multipart. image 는 jpg·png·webp, 5MB 이하 (필수). 이미지만 바꾸고 참여·인증은 그대로 둔다.")
	@PutMapping(path = "/api/challenges/{id}/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public ChallengeDetail replaceImage(Authentication authentication, @PathVariable long id,
			@RequestPart(name = "image", required = false) MultipartFile image) {
		long adminId = requireAdmin(authentication);
		return challengeService.replaceImage(id, adminId, image);
	}

	@Operation(summary = "챌린지 상세", description = "participation 은 참여 중일 때만 (달성도·인증 내역).")
	@GetMapping("/api/challenges/{id}")
	public ChallengeDetail get(Authentication authentication, @PathVariable long id) {
		return challengeService.get(id, currentUser.requireId(authentication));
	}

	@Operation(summary = "챌린지 삭제 (ADMIN)", description = "소프트 삭제. 목록·상세에서 빠진다.")
	@DeleteMapping("/api/challenges/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(Authentication authentication, @PathVariable long id) {
		requireAdmin(authentication);
		challengeService.delete(id);
	}

	@Operation(summary = "참여", description = "끝난 챌린지는 409. 취소했다가 다시 참여하면 이전 인증이 되살아난다.")
	@PostMapping("/api/challenges/{id}/participation")
	@ResponseStatus(HttpStatus.CREATED)
	public ChallengeDetail join(Authentication authentication, @PathVariable long id) {
		return challengeService.join(id, currentUser.requireId(authentication));
	}

	@Operation(summary = "참여 취소")
	@DeleteMapping("/api/challenges/{id}/participation")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void leave(Authentication authentication, @PathVariable long id) {
		challengeService.leave(id, currentUser.requireId(authentication));
	}

	@Operation(summary = "활동 인증", description = "내 체크아웃(그 날짜) 또는 완료한 실험(회고 저장일)이 기간 안이어야 한다. "
			+ "같은 활동은 409. 응답은 달성도.")
	@PostMapping("/api/challenges/{id}/certifications")
	@ResponseStatus(HttpStatus.CREATED)
	public Progress certify(Authentication authentication, @PathVariable long id,
			@Valid @RequestBody CertificationRequest request) {
		return challengeService.certify(id, currentUser.requireId(authentication), request);
	}

	@Operation(summary = "인증 취소", description = "DELETE 는 본문을 쓰지 않고 쿼리로 받는다: ?activityType=&activityId=")
	@DeleteMapping("/api/challenges/{id}/certifications")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void uncertify(Authentication authentication, @PathVariable long id, @RequestParam String activityType,
			@RequestParam long activityId) {
		challengeService.uncertify(id, currentUser.requireId(authentication), activityType, activityId);
	}

	@Operation(summary = "챌린지 이미지", description = "응답의 imageUrl 로 부른다.")
	@GetMapping("/api/challenges/images/{name}")
	public ResponseEntity<FileSystemResource> image(@PathVariable String name) {
		return imageStore.find(name)
				.map(path -> ResponseEntity.ok()
						.contentType(ChallengeImageStore.mediaType(name))
						.cacheControl(CacheControl.noCache())
						.header("X-Content-Type-Options", "nosniff")
						.body(new FileSystemResource(path)))
				.orElseThrow(() -> ApiException.notFound("IMAGE_NOT_FOUND", "이미지를 찾을 수 없어요."));
	}

	private long requireAdmin(Authentication authentication) {
		long id = currentUser.requireId(authentication);
		boolean admin = authentication.getAuthorities().stream()
				.anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
		if (!admin) {
			throw new AccessDeniedException("ADMIN 만 할 수 있어요.");
		}
		return id;
	}

}
