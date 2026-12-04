package com.ssafy.jobslab.domain.share.service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.domain.share.dto.ShareDtos;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.CreatedShare;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareItem;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareJobRole;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareListResponse;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareLock;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareRequest;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareRow;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareWrite;
import com.ssafy.jobslab.domain.share.mapper.ShareMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL15 멘토 읽기 전용 공유를 만들고 회수하고 다시 만드는 쪽 (WD-01, 회원 전용). 공개 조회는 SharedViewService.
 * <p>
 * 토큰 원문은 만들 때 한 번 응답에 실리고 서버에는 SHA-256 해시만 남는다(ShareTokens). 그래서 링크를 다시 복사할 수 없고,
 * 잃어버리면 renew 로 옛 링크를 회수하고 같은 설정으로 새 링크를 만든다(설계 결정 3번).
 * <p>
 * 잠금 순서는 모든 변경 요청이 같다: users 행(AnalysisInputLock, 팔로우·탈퇴와 같은 FOR UPDATE + ACTIVE 재확인)
 * → share_link 행. 탈퇴(WithdrawalService)도 users 를 먼저 잠그고 share_link 를 지우므로 거꾸로 잡는 곳이 없다.
 * 이 잠금 덕에 탈퇴와 겹쳐도 지워진 뒤에 공유 행이 되살아나지 않고(만들기는 탈퇴가 끝난 뒤 401), 같은 사람이 동시에
 * 만들어도 열린 개수 5개 검사가 어긋나지 않는다. 공개 조회는 이 잠금에 끼지 않는다(share_link 한 행의 열람 횟수만 올린다).
 * 변경 요청은 잠근 뒤의 값을 봐야 하므로 READ_COMMITTED 다(MySQL 기본 REPEATABLE READ 는 먼저 읽은 스냅샷을 끝까지 쓴다. 팀·팔로우와 같은 이유).
 */
@Service
@Transactional
public class ShareService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final ShareMapper mapper;
	private final AnalysisInputLock userLock;
	private final AnalysisService analyses;

	public ShareService(ShareMapper mapper, AnalysisInputLock userLock, AnalysisService analyses) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.analyses = analyses;
	}

	/**
	 * 내 분석 한 건의 직무 하나를 공유한다. 남의 분석·없는 분석은 404 ANALYSIS_NOT_FOUND, 그 분석에 없는 직무는 404 JOB_ROLE_NOT_FOUND,
	 * 근거가 지워진 분석은 409 ANALYSIS_INVALIDATED, 열려 있는 공유가 이미 5개면 409 SHARE_LIMIT.
	 * 근거가 고쳐진 분석(STALE)은 공유할 수 있다(멘토 화면이 "작성 뒤 기록이 바뀌었어요"를 보인다).
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public CreatedShare create(long userId, ShareRequest request) {
		int days = expiryDays(request.expiresInDays());
		userLock.lock(userId);
		AnalysisResponse analysis = analyses.getAnalysis(userId, request.analysisId());
		requireShareable(analysis, request.jobRoleId());
		LocalDateTime now = now();
		requireRoom(userId, now);
		return insert(userId, analysis.id(), request.jobRoleId(), Boolean.TRUE.equals(request.includeExperiences()),
				Boolean.TRUE.equals(request.showNickname()), days, now);
	}

	/**
	 * 옛 링크를 회수하고 같은 설정(분석·직무·근거 경험·닉네임)으로 새 링크를 한 트랜잭션에서 만든다.
	 * 이미 회수·만료된 행도 새 링크가 만들어진다(그 행은 그대로 둔다). 열린 개수는 옛 행을 회수한 뒤 세므로
	 * 열린 5개 중 하나를 다시 만드는 것은 SHARE_LIMIT 가 아니다. 새 링크를 못 만들면(409) 옛 링크 회수도 되돌아간다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public CreatedShare renew(long userId, long id, Integer expiresInDays) {
		int days = expiryDays(expiresInDays);
		userLock.lock(userId);
		ShareLock old = mapper.lockShare(id, userId).orElseThrow(ShareService::shareNotFound);
		AnalysisResponse analysis = analyses.getAnalysis(userId, old.snapshotId());
		requireShareable(analysis, old.jobRoleId());
		LocalDateTime now = now();
		mapper.revokeIfOpen(id, now);
		requireRoom(userId, now);
		return insert(userId, old.snapshotId(), old.jobRoleId(), old.includeExperiences(), old.showNickname(), days, now);
	}

	/** 내 공유를 회수한다. 이미 회수·만료돼도 204 (그대로 둔다). 남의 것·없는 것은 404 SHARE_NOT_FOUND. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void revoke(long userId, long id) {
		userLock.lock(userId);
		mapper.lockShare(id, userId).orElseThrow(ShareService::shareNotFound);
		mapper.revokeIfOpen(id, now());
	}

	/** 내 공유 목록. 토큰·분석 id 는 담지 않는다. openCount 는 쪽과 상관없이 열려 있는 공유 전체 수다(한도 검사와 같은 조건). */
	@Transactional(readOnly = true)
	public ShareListResponse list(long userId, int page, int size) {
		if (page < 0 || size < 1 || size > ShareDtos.MAX_PAGE_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE",
					"page 는 0 이상, size 는 1~" + ShareDtos.MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		LocalDateTime now = now();
		List<ShareItem> content = mapper.findShares(userId, page * size, size).stream().map(row -> item(row, now)).toList();
		return new ShareListResponse(content, page, size, mapper.countShares(userId), mapper.countOpen(userId, now));
	}

	// ---- 규칙 ----

	/** 만료 일수: 비우면 7, 1·7·30 말고는 400 INVALID_EXPIRY. 최대 30일이고 연장은 없다. */
	static int expiryDays(Integer requested) {
		if (requested == null) {
			return ShareDtos.DEFAULT_EXPIRY_DAYS;
		}
		if (!ShareDtos.EXPIRY_DAYS.contains(requested)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EXPIRY", "만료는 1일, 7일, 30일 중에서 골라 주세요.");
		}
		return requested;
	}

	/** 공유할 수 있는 분석인지: 직무가 그 분석에 있고, 근거 원본이 지워지지 않았다. */
	private static void requireShareable(AnalysisResponse analysis, long jobRoleId) {
		if (analysis.scores().stream().noneMatch(s -> s.jobRoleId() == jobRoleId)) {
			throw ApiException.notFound("JOB_ROLE_NOT_FOUND", "이 분석에 없는 직무예요.");
		}
		if ("INVALIDATED".equals(analysis.status())) {
			throw new ApiException(HttpStatus.CONFLICT, "ANALYSIS_INVALIDATED",
					"근거로 쓴 기록이 지워져서 이 분석은 공유할 수 없어요. 다시 분석해 주세요.");
		}
	}

	private void requireRoom(long userId, LocalDateTime now) {
		if (mapper.countOpen(userId, now) >= ShareDtos.MAX_OPEN_SHARES) {
			throw new ApiException(HttpStatus.CONFLICT, "SHARE_LIMIT",
					"열려 있는 공유는 " + ShareDtos.MAX_OPEN_SHARES + "개까지예요. 쓰지 않는 링크를 회수한 뒤 다시 만들어 주세요.");
		}
	}

	private CreatedShare insert(long userId, long snapshotId, long jobRoleId, boolean includeExperiences, boolean showNickname,
			int days, LocalDateTime now) {
		String token = ShareTokens.generate();
		LocalDateTime expiresAt = now.plusDays(days);
		ShareWrite write = new ShareWrite(userId, snapshotId, jobRoleId, includeExperiences, showNickname,
				ShareTokens.hash(token), expiresAt, now);
		mapper.insertShare(write);
		return new CreatedShare(write.getId(), token, ShareDtos.SHARE_PATH_PREFIX + token, expiresAt);
	}

	private static ShareItem item(ShareRow r, LocalDateTime now) {
		return new ShareItem(r.id(), new ShareJobRole(r.jobRoleId(), r.jobRoleName()), status(r, now), r.expiresAt(),
				r.createdAt(), r.lastViewedAt(), r.viewCount(), r.includeExperiences(), r.showNickname());
	}

	/** 회수가 만료보다 앞선다: 회수한 링크는 만료 뒤에도 REVOKED 로 보인다. */
	static String status(ShareRow r, LocalDateTime now) {
		if (r.revokedAt() != null) {
			return ShareDtos.STATUS_REVOKED;
		}
		return r.expiresAt().isAfter(now) ? ShareDtos.STATUS_OPEN : ShareDtos.STATUS_EXPIRED;
	}

	static LocalDateTime now() {
		return LocalDateTime.now(SEOUL);
	}

	static ApiException shareNotFound() {
		return ApiException.notFound("SHARE_NOT_FOUND", "공유 링크를 찾을 수 없어요.");
	}

}
