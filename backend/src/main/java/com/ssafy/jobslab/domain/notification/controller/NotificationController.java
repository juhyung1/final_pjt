package com.ssafy.jobslab.domain.notification.controller;

import java.nio.charset.StandardCharsets;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationItem;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.ReadAllResult;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.UnreadCount;
import com.ssafy.jobslab.domain.notification.service.NotificationQueryService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.error.ErrorResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 알림 조회·읽음·실시간 (WD-01, API 명세 2.15). 모두 회원 전용(/api/** 규칙)이고 PATCH 는 CSRF 가 필요하다.
 * 남의 알림 id 와 없는 id 는 같은 404 NOTIFICATION_NOT_FOUND 다.
 */
@Tag(name = "알림")
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

	private final NotificationQueryService service;
	private final CurrentUser currentUser;

	public NotificationController(NotificationQueryService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "내 알림 목록", description = "최신순. page 기본 0, size 기본 20(1~50), 범위 밖 400 INVALID_PAGE. unreadOnly=true 면 안 읽은 것만.")
	@GetMapping
	public PageResponse<NotificationItem> list(Authentication auth, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size, @RequestParam(defaultValue = "false") boolean unreadOnly) {
		return service.list(currentUser.requireId(auth), page, size, unreadOnly);
	}

	@Operation(summary = "안 읽은 알림 수", description = "헤더 벨 숫자. SSE 가 끊겼다가 다시 붙을 때도 이 값으로 맞춘다.")
	@GetMapping("/unread-count")
	public UnreadCount unreadCount(Authentication auth) {
		return service.unreadCount(currentUser.requireId(auth));
	}

	@Operation(summary = "알림 읽음 처리", description = "처리 뒤 모양을 돌려준다. 이미 읽었으면 readAt 을 바꾸지 않고 그대로 200. 남의 알림·없는 알림은 404 NOTIFICATION_NOT_FOUND.")
	@PatchMapping("/{id}/read")
	public NotificationItem read(Authentication auth, @PathVariable long id) {
		return service.markRead(currentUser.requireId(auth), id);
	}

	@Operation(summary = "알림 전체 읽음 처리", description = "이번에 읽음 처리한 건수를 돌려준다(안 읽은 게 없으면 0).")
	@PatchMapping("/read-all")
	public ReadAllResult readAll(Authentication auth) {
		return service.markAllRead(currentUser.requireId(auth));
	}

	@Operation(summary = "실시간 알림(SSE)",
			description = "text/event-stream. 이벤트: notification(새 알림, id=알림 id)·unread-count(연결 직후·새 알림 뒤·읽음 뒤)·bye(연결 상한 초과). "
					+ "25초마다 ': ping' 주석, 30분 뒤 서버가 연결을 끝낸다. 회원당 연결 5개까지.")
	@GetMapping("/stream")
	public ResponseEntity<SseEmitter> stream(Authentication auth) {
		SseEmitter emitter = service.subscribe(currentUser.requireId(auth));
		// Nginx 같은 프록시가 이벤트를 모아 두지 않게 한다(X-Accel-Buffering), 중간 장치가 저장하지 않게 한다(no-cache).
		return ResponseEntity.ok()
				.contentType(new MediaType("text", "event-stream", StandardCharsets.UTF_8))
				.cacheControl(CacheControl.noCache())
				.header("X-Accel-Buffering", "no")
				.body(emitter);
	}

	/**
	 * 이 컨트롤러의 ApiException 은 응답 형식을 JSON 으로 못 박아 돌려준다. 공통 핸들러(GlobalExceptionHandler)에 맡기면
	 * EventSource 가 보내는 Accept: text/event-stream 과 JSON 본문이 맞지 않아 오류 응답을 쓰지 못하고 500 이 된다(명세 2.15 인증 절의 확인 사항).
	 * 본문 형식은 공통 핸들러와 같다.
	 */
	@ExceptionHandler(ApiException.class)
	public ResponseEntity<ErrorResponse> handleApiException(ApiException ex) {
		return ResponseEntity.status(ex.getStatus()).contentType(MediaType.APPLICATION_JSON)
				.body(ErrorResponse.of(ex.getCode(), ex.getMessage()));
	}
}
