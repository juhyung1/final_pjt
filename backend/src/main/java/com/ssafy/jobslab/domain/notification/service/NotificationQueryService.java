package com.ssafy.jobslab.domain.notification.service;

import java.util.List;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationItem;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.ReadAllResult;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.TeamInvitation;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.UnreadCount;
import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 내 알림 조회·읽음 처리와 SSE 연결 (WD-01, API 명세 2.15).
 * 모든 메서드는 로그인한 회원 id 를 받아 SQL 의 user_id 조건에 넣는다. 남의 알림 id 와 없는 id 는 같은 404 NOTIFICATION_NOT_FOUND 다.
 * 읽음 처리 뒤에는 그 회원의 열린 SSE 연결 전부에 안 읽은 수를 보낸다(커밋 뒤에).
 */
@Service
public class NotificationQueryService {

	static final int MAX_PAGE_SIZE = 50;

	private final NotificationMapper mapper;
	private final NotificationStream stream;
	private final UnreadCounter unreadCounter;

	public NotificationQueryService(NotificationMapper mapper, NotificationStream stream, UnreadCounter unreadCounter) {
		this.mapper = mapper;
		this.stream = stream;
		this.unreadCounter = unreadCounter;
	}

	/** 최신순 목록. page 는 0 이상, size 는 1~50, 벗어나면 400 INVALID_PAGE. */
	@Transactional(readOnly = true)
	public PageResponse<NotificationItem> list(long userId, int page, int size, boolean unreadOnly) {
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		List<NotificationItem> content = mapper.findPage(userId, unreadOnly, page * size, size);
		return new PageResponse<>(content, page, size, mapper.countByUser(userId, unreadOnly));
	}

	@Transactional(readOnly = true)
	public UnreadCount unreadCount(long userId) {
		return new UnreadCount(mapper.countUnread(userId));
	}

	/**
	 * 한 건을 읽음 처리하고 처리 뒤 모양을 돌려준다. 이미 읽었으면 read_at 을 그대로 두고 같은 200(멱등)이다.
	 * 본인 행을 먼저 읽어 404 를 가른다: UPDATE 의 영향 행 수는 "이미 읽음"과 "남의 것·없음"을 구분하지 못한다.
	 * READ_COMMITTED: 같은 알림을 다른 요청이 동시에 읽음 처리해도 마지막에 다시 읽은 값이 최신이게 한다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public NotificationItem markRead(long userId, long id) {
		mapper.findItem(userId, id).orElseThrow(NotificationQueryService::notFound);
		mapper.markRead(userId, id);
		NotificationItem item = mapper.findItem(userId, id).orElseThrow(NotificationQueryService::notFound);
		pushUnreadCountAfterCommit(userId);
		return item;
	}

	/** 안 읽은 내 알림 전부를 읽음 처리하고 이번에 바꾼 건수를 돌려준다. 없으면 0. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public ReadAllResult markAllRead(long userId) {
		int updated = mapper.markAllRead(userId);
		pushUnreadCountAfterCommit(userId);
		return new ReadAllResult(updated);
	}

	/** 내가 받은 팀 초대. 남의 알림이거나 초대가 아니면 빈 값이다. */
	@Transactional(readOnly = true)
	public Optional<TeamInvitation> findTeamInvitation(long userId, long id) {
		return mapper.findTeamInvitation(userId, id);
	}

	/** 수락·거절한 팀 초대 알림을 지운다. 지웠으면 true. 안 읽은 초대였을 수 있어 열린 벨에 새 수를 보낸다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public boolean removeTeamInvitation(long userId, long id) {
		boolean removed = mapper.deleteTeamInvitation(userId, id) > 0;
		if (removed) {
			pushUnreadCountAfterCommit(userId);
		}
		return removed;
	}

	/** SSE 연결을 연다. 연결 직후 안 읽은 수가 한 번 간다(벨 숫자 맞추기, 재연결 B안). */
	public SseEmitter subscribe(long userId) {
		return stream.open(userId, () -> mapper.countUnread(userId));
	}

	/**
	 * 안 읽은 수는 커밋 뒤에 센다. 커밋 전에 세면 다른 탭이 동시에 읽음 처리한 값을 못 봐서 둘 다 1 을 보내고
	 * 실제는 0 인 채로 남을 수 있다(Codex 지적). 세기와 보내기는 회원별로 한 줄로 세운다(NotificationStream.refreshUnreadCount).
	 */
	private void pushUnreadCountAfterCommit(long userId) {
		// 연결이 있는지도 커밋 뒤에 본다. 커밋 전에 "없음"으로 건너뛰면 그 사이에 열린 스트림이 고쳐진 수를 못 받는다(Codex 지적).
		AfterCommit.run(() -> {
			if (stream.hasConnections(userId)) {
				stream.refreshUnreadCount(userId, () -> unreadCounter.count(userId));
			}
		});
	}

	private static ApiException notFound() {
		return ApiException.notFound("NOTIFICATION_NOT_FOUND", "알림을 찾을 수 없어요.");
	}
}
