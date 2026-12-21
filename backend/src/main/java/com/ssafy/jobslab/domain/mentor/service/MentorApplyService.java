package com.ssafy.jobslab.domain.mentor.service;

import java.util.Optional;
import java.util.Set;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.service.AdminUserService;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.AdminItem;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.ApplyRequest;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.MyApplication;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.Target;
import com.ssafy.jobslab.domain.mentor.mapper.MentorApplyMapper;
import com.ssafy.jobslab.domain.notification.event.MentorApplicationRejectedEvent;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 멘토 신청 (WT-07). 회원이 분야·경력·소개를 적어 신청하고, 운영자가 승인(역할을 MENTOR 로 바꿈)하거나 반려한다.
 * <p>
 * 규칙: 회원당 대기(PENDING) 신청은 하나. 이미 멘토이거나 운영자면 신청할 수 없다(409).
 * 승인은 기존 {@link AdminUserService#changeRole} 를 그대로 불러 역할 변경과 "멘토로 지정되었어요" 알림이 한 곳에서만 일어나게 한다.
 * 승인·반려는 {@code UPDATE ... WHERE status='PENDING'} 로 상태를 바꾸므로 두 운영자가 동시에 눌러도 한 쪽만 성공하고 다른 쪽은 409 다.
 */
@Service
@Transactional
public class MentorApplyService {

	static final int MAX_PAGE_SIZE = 50;
	static final Set<String> STATUSES = Set.of("PENDING", "APPROVED", "REJECTED");

	private final MentorApplyMapper mapper;
	private final AdminUserService adminUsers;
	private final ApplicationEventPublisher events;

	public MentorApplyService(MentorApplyMapper mapper, AdminUserService adminUsers, ApplicationEventPublisher events) {
		this.mapper = mapper;
		this.adminUsers = adminUsers;
		this.events = events;
	}

	public MyApplication apply(long userId, ApplyRequest request) {
		// users 행을 잠가 같은 회원의 동시 신청(탭 두 개)이 한 줄로 서게 한다. 잠근 뒤에 대기 중인 신청을 센다.
		String role = mapper.lockActiveUserRole(userId)
				.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요."));
		if (!"USER".equals(role)) {
			throw new ApiException(HttpStatus.CONFLICT, "MENTOR_APPLICATION_NOT_ALLOWED", "이미 멘토이거나 운영자라서 신청할 수 없어요.");
		}
		if (mapper.countPending(userId) > 0) {
			throw new ApiException(HttpStatus.CONFLICT, "MENTOR_APPLICATION_PENDING", "검토 중인 멘토 신청이 있어요.");
		}
		mapper.insert(userId, request.field().trim(), request.career().trim(), request.intro().trim());
		return mapper.findLatestByUser(userId).orElseThrow();
	}

	@Transactional(readOnly = true)
	public Optional<MyApplication> mine(long userId) {
		return mapper.findLatestByUser(userId);
	}

	@Transactional(readOnly = true)
	public PageResponse<AdminItem> list(String status, int page, int size) {
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw badRequest("INVALID_PAGE", "page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		String filter = status == null || status.isBlank() ? null : status.trim();
		if (filter != null && !STATUSES.contains(filter)) {
			throw badRequest("INVALID_STATUS", "status 는 PENDING·APPROVED·REJECTED 중 하나로 주세요.");
		}
		return new PageResponse<>(mapper.findForAdmin(filter, page * size, size), page, size, mapper.countForAdmin(filter));
	}

	public void approve(long id, long reviewerId) {
		// 잠금 순서를 탈퇴(WithdrawalService)와 맞춘다: users 행 → mentor_application 행. 반대로 잡으면 MySQL 에서 교착이 난다.
		Target found = mapper.findTarget(id)
				.orElseThrow(() -> ApiException.notFound("MENTOR_APPLICATION_NOT_FOUND", "멘토 신청을 찾을 수 없어요."));
		mapper.lockActiveUserRole(found.userId())
				.orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요."));
		Target target = claim(id, "APPROVED", reviewerId, null);
		// 운영자(ADMIN)가 된 회원이면 changeRole 이 409 를 던지고 이 트랜잭션 전체(상태 변경 포함)가 되돌아간다.
		adminUsers.changeRole(target.userId(), "MENTOR");
	}

	public void reject(long id, long reviewerId, String reason) {
		String trimmed = reason == null ? null : reason.trim();
		String stored = trimmed == null || trimmed.isEmpty() ? null : trimmed;
		Target target = claim(id, "REJECTED", reviewerId, stored);
		events.publishEvent(new MentorApplicationRejectedEvent(target.userId(), id, stored));
	}

	/** PENDING 인 신청만 새 상태로 바꾼다. 없으면 404, 이미 처리됐으면 409. */
	private Target claim(long id, String status, long reviewerId, String reason) {
		Target target = mapper.findTarget(id)
				.orElseThrow(() -> ApiException.notFound("MENTOR_APPLICATION_NOT_FOUND", "멘토 신청을 찾을 수 없어요."));
		if (mapper.review(id, status, reviewerId, reason) == 0) {
			throw new ApiException(HttpStatus.CONFLICT, "MENTOR_APPLICATION_ALREADY_REVIEWED", "이미 처리된 신청이에요.");
		}
		return target;
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}
}
