package com.ssafy.jobslab.domain.github.service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.github.dto.GithubConnectionDtos.AccountRow;
import com.ssafy.jobslab.domain.github.dto.GithubConnectionDtos.AccountWrite;
import com.ssafy.jobslab.domain.github.mapper.GithubConnectionMapper;
import com.ssafy.jobslab.global.client.github.GithubAccount;

/**
 * JL16b GitHub 계정 연결의 DB 쪽: 상태 읽기, 연결 저장, 해제 (WD-01, 회원 전용). 저장하는 것은 GitHub 숫자 id·로그인 이름뿐이다(토큰 없음).
 * GitHub 를 부르는 일(상태 값·토큰 교환)은 GithubOAuthService 가 이 클래스 밖에서 끝내고, 여기서는 DB 문장만 실행한다.
 * 그래서 users 행 잠금이 GitHub 응답을 기다리는 동안 잡혀 있지 않다.
 * <p>
 * 잠금 순서: 변경 요청(연결 저장·해제)은 users 행(AnalysisInputLock, 탈퇴·팔로우·링크 붙이기와 같은 FOR UPDATE + ACTIVE 재확인)
 * → oauth_account 행이다. 탈퇴(WithdrawalService)도 users 를 먼저 잠그고 oauth_account 를 지우므로 거꾸로 잡는 곳이 없고,
 * 탈퇴와 겹쳐도 지워진 회원에게 연결이 되살아나지 않는다(저장은 탈퇴가 끝난 뒤 401). 변경 요청은 잠근 뒤의 값을 봐야 하므로
 * READ_COMMITTED 다(MySQL 기본 REPEATABLE READ 는 먼저 읽은 스냅샷을 끝까지 쓴다).
 * <p>
 * 한 GitHub 계정은 한 회원에게만 붙는다(UNIQUE(provider, provider_user_id)). 서로 다른 두 회원이 같은 계정을 동시에 연결하면 users 잠금은
 * 서로 다른 행이라 겹치지 않으므로 둘 다 "아직 아무도 안 씀"을 읽고 INSERT 한다. 늦은 쪽이 UNIQUE 위반을 받으면 500 이 아니라
 * ACCOUNT_IN_USE 로 돌려준다.
 */
@Service
@Transactional
public class GithubConnectionService {

	/** 연결 저장의 결과. 오류 응답이 아니라 값으로 돌려줘 콜백이 화면 이동 주소로 바꾼다. */
	public enum SaveOutcome {
		/** 연결됐다(이미 같은 GitHub 계정이 붙어 있었어도 같다). */
		CONNECTED,
		/** 다른 회원이 이 GitHub 계정을 쓰고 있다. */
		ACCOUNT_IN_USE,
		/** 나는 이미 다른 GitHub 계정에 연결돼 있다. 먼저 해제해야 한다. */
		ALREADY_CONNECTED
	}

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final GithubConnectionMapper mapper;
	private final AnalysisInputLock userLock;

	public GithubConnectionService(GithubConnectionMapper mapper, AnalysisInputLock userLock) {
		this.mapper = mapper;
		this.userLock = userLock;
	}

	/** 내 연결. 연결이 없으면 빈 값. */
	@Transactional(readOnly = true)
	public Optional<AccountRow> find(long userId) {
		return mapper.findByUser(userId);
	}

	/**
	 * GitHub 계정을 내 회원에 붙인다. 내가 이미 다른 계정에 연결돼 있으면 ALREADY_CONNECTED(바꾸지 않는다: 설계 3.6 의 start 409 와 같은 규칙),
	 * 같은 계정이면 그대로 CONNECTED, 다른 회원이 쓰는 계정이면 ACCOUNT_IN_USE. 탈퇴한 회원은 401 이다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public SaveOutcome connect(long userId, GithubAccount account) {
		userLock.lock(userId);
		Optional<AccountRow> mine = mapper.findByUser(userId);
		if (mine.isPresent()) {
			return mine.get().providerUserId().equals(account.providerUserId()) ? SaveOutcome.CONNECTED : SaveOutcome.ALREADY_CONNECTED;
		}
		Optional<Long> owner = mapper.findOwnerOfAccount(account.providerUserId());
		if (owner.isPresent() && owner.get() != userId) {
			return SaveOutcome.ACCOUNT_IN_USE;
		}
		try {
			mapper.insertAccount(new AccountWrite(userId, account.providerUserId(), account.login(), LocalDateTime.now(SEOUL)));
			return SaveOutcome.CONNECTED;
		} catch (DataIntegrityViolationException e) {
			// 위 확인 뒤 다른 회원이 같은 계정을 먼저 커밋했다(UNIQUE). 그 회원이 쓰는 것을 다시 읽어 확인하고, 원인이 다르면 그대로 던진다.
			Optional<Long> winner = mapper.findOwnerOfAccount(account.providerUserId());
			if (winner.isPresent() && winner.get() != userId) {
				return SaveOutcome.ACCOUNT_IN_USE;
			}
			throw e;
		}
	}

	/** 연결을 푼다. 연결이 없어도 아무 일 없이 끝난다(204 멱등). 붙여 둔 링크(evidence_link)는 건드리지 않는다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void disconnect(long userId) {
		userLock.lock(userId);
		mapper.deleteByUser(userId);
	}

}
