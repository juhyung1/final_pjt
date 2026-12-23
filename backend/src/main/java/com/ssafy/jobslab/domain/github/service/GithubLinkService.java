package com.ssafy.jobslab.domain.github.service;

import java.time.LocalDateTime;
import java.time.ZoneId;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.AddRequest;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkItem;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkListResponse;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkRow;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkWrite;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.MyGithubLinksResponse;
import com.ssafy.jobslab.domain.github.mapper.GithubLinkMapper;
import com.ssafy.jobslab.domain.github.service.GithubLinkUrl.Parsed;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL16a 경험 기록에 GitHub 저장소·PR 링크를 붙이고 떼고 보는 쪽 (WD-01, 회원 전용). OAuth 연결은 없다.
 * <p>
 * 링크는 S-08 에 표시만 한다. 분석·AI 브리핑·공유 코드는 evidence_link 를 읽지 않는다(결정 5번, 테스트가 지킨다).
 * 서버가 주소를 열지 않으므로 외부 호출이 없다.
 * <p>
 * 잠금 순서는 변경 요청이 모두 같다: users 행(AnalysisInputLock, 팔로우·탈퇴·경험 쓰기와 같은 FOR UPDATE + ACTIVE 재확인)
 * → experience 행(붙이기) 또는 evidence_link 행(떼기). 경험 삭제(ExperienceService)와 탈퇴(WithdrawalService)도 users 를 먼저
 * 잠그고 evidence_link 를 지우므로 거꾸로 잡는 곳이 없다. 이 잠금 덕에 탈퇴·경험 삭제와 겹쳐도 지워진 뒤에 링크가 되살아나지 않고
 * (붙이기는 탈퇴가 끝난 뒤 401, 경험 삭제가 끝난 뒤 404), 같은 사람이 같은 경험에 동시에 붙여도 10개 한도와 중복 검사가 어긋나지 않는다.
 * 변경 요청은 잠근 뒤의 값을 봐야 하므로 READ_COMMITTED 다(MySQL 기본 REPEATABLE READ 는 먼저 읽은 스냅샷을 끝까지 쓴다. 공유·팀과 같은 이유).
 */
@Service
@Transactional
public class GithubLinkService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final GithubLinkMapper mapper;
	private final AnalysisInputLock userLock;

	public GithubLinkService(GithubLinkMapper mapper, AnalysisInputLock userLock) {
		this.mapper = mapper;
		this.userLock = userLock;
	}

	/** 내 경험의 링크 목록, 붙인 순서. 남의 경험·없는 경험은 404 EXPERIENCE_NOT_FOUND. */
	@Transactional(readOnly = true)
	public GithubLinkListResponse list(long userId, long experienceId) {
		if (!mapper.experienceExists(experienceId, userId)) {
			throw experienceNotFound();
		}
		return new GithubLinkListResponse(mapper.findByExperience(experienceId).stream().map(GithubLinkService::item).toList());
	}

	/** 내 모든 경험에 붙인 링크, 최근에 붙인 순 (WT-07 링크 모음). */
	@Transactional(readOnly = true)
	public MyGithubLinksResponse listMine(long userId) {
		return new MyGithubLinksResponse(mapper.findByUser(userId));
	}

	/**
	 * 링크를 붙인다. 규칙에 안 맞는 주소는 400 INVALID_GITHUB_URL, 남의 경험·없는 경험은 404 EXPERIENCE_NOT_FOUND,
	 * 같은 주소가 이미 있으면 409 ALREADY_LINKED(대소문자 무시), 이미 10개면 409 LINK_LIMIT.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public GithubLinkItem add(long userId, long experienceId, AddRequest request) {
		Parsed parsed = GithubLinkUrl.parse(request.url()).orElseThrow(GithubLinkService::invalidUrl);
		userLock.lock(userId);
		mapper.lockExperience(experienceId, userId).orElseThrow(GithubLinkService::experienceNotFound);
		if (mapper.existsUrl(experienceId, parsed.url())) {
			throw new ApiException(HttpStatus.CONFLICT, "ALREADY_LINKED", "이미 붙인 링크예요.");
		}
		if (mapper.countByExperience(experienceId) >= GithubLinkDtos.MAX_LINKS_PER_EXPERIENCE) {
			throw new ApiException(HttpStatus.CONFLICT, "LINK_LIMIT",
					"링크는 " + GithubLinkDtos.MAX_LINKS_PER_EXPERIENCE + "개까지 붙일 수 있어요. 쓰지 않는 링크를 뗀 뒤 다시 붙여 주세요.");
		}
		GithubLinkWrite write = new GithubLinkWrite(experienceId, userId, parsed.kind(), parsed.url(), parsed.owner(),
				parsed.repo(), parsed.number(), LocalDateTime.now(SEOUL));
		mapper.insertLink(write);
		return new GithubLinkItem(write.getId(), parsed.kind(), parsed.owner(), parsed.repo(), parsed.number(), parsed.url());
	}

	/** 링크를 뗀다. 남의 것·없는 것은 404 GITHUB_LINK_NOT_FOUND. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void remove(long userId, long linkId) {
		userLock.lock(userId);
		mapper.lockLink(linkId, userId).orElseThrow(() -> ApiException.notFound("GITHUB_LINK_NOT_FOUND", "링크를 찾을 수 없어요."));
		mapper.deleteLink(linkId);
	}

	private static GithubLinkItem item(GithubLinkRow r) {
		return new GithubLinkItem(r.id(), r.kind(), r.owner(), r.repo(), r.prNumber(), r.url());
	}

	private static ApiException invalidUrl() {
		return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_GITHUB_URL", "GitHub 저장소 또는 PR 주소만 붙일 수 있어요.");
	}

	private static ApiException experienceNotFound() {
		return ApiException.notFound("EXPERIENCE_NOT_FOUND", "경험 기록을 찾을 수 없어요.");
	}

}
