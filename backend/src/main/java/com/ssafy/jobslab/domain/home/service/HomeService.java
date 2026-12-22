package com.ssafy.jobslab.domain.home.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.home.dto.HomeDtos.HomeExperiment;
import com.ssafy.jobslab.domain.home.dto.HomeDtos.HomeResponse;
import com.ssafy.jobslab.domain.home.dto.HomeDtos.Notice;
import com.ssafy.jobslab.domain.home.dto.HomeDtos.RecentExperience;
import com.ssafy.jobslab.domain.home.dto.HomeDtos.SavedPosting;
import com.ssafy.jobslab.domain.home.mapper.HomeMapper;

/**
 * 홈(JL12): 경험·체크아웃·실험·스크랩을 한 응답으로 모은다.
 * <p>
 * 실험 분류(제안, 확인 필요): 두 목록이 겹치지 않게 상태 하나에 목록 하나를 둔다.
 * <ul>
 * <li>ongoingExperiments = PLANNED: 아직 시작하지 않아 시작하러 가야 할 실험</li>
 * <li>retroExperiments = IN_PROGRESS: 회고 저장은 IN_PROGRESS 에서만 되므로 회고를 쓸 수 있는 실험</li>
 * </ul>
 * COMPLETED·STOPPED 는 할 일이 없어 홈에 두지 않는다.
 */
@Service
public class HomeService {

	static final int RECENT_EXPERIENCE_LIMIT = 3;
	static final int EXPERIMENT_LIMIT = 5;
	static final int SAVED_POSTING_LIMIT = 3;
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final HomeMapper mapper;
	private final Clock clock;

	@Autowired
	public HomeService(HomeMapper mapper) {
		this(mapper, Clock.system(SEOUL));
	}

	HomeService(HomeMapper mapper, Clock clock) {
		this.mapper = mapper;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public HomeResponse get(long userId) {
		List<RecentExperience> recent = mapper.findRecentExperiences(userId, RECENT_EXPERIENCE_LIMIT);
		List<HomeExperiment> ongoing = mapper.findExperimentsByStatus(userId, "PLANNED", EXPERIMENT_LIMIT);
		List<HomeExperiment> retro = mapper.findExperimentsByStatus(userId, "IN_PROGRESS", EXPERIMENT_LIMIT);
		LocalDate today = LocalDate.now(clock);
		List<SavedPosting> saved = mapper.findRecentScraps(userId, SAVED_POSTING_LIMIT).stream()
				.map(s -> new SavedPosting(s.postingId(), s.title(), s.company(), s.expiresAt(),
						s.expiresAt() != null && s.expiresAt().isBefore(today), s.applicationStatus(),
						s.applicationMemo() == null || s.applicationMemo().isBlank() ? null : s.applicationMemo(),
						s.livePostingId()))
				.toList();
		return new HomeResponse(notices(userId, recent), recent, ongoing, retro, saved);
	}

	/** 기록이 없으면 첫 기록 안내, 있으면 체크아웃이 없는 가장 최근 기록 하나에 체크아웃 안내. */
	private List<Notice> notices(long userId, List<RecentExperience> recent) {
		if (recent.isEmpty()) {
			return List.of(new Notice(Notice.FIRST_EXPERIENCE, null, null, null));
		}
		return mapper.findLatestExperienceWithoutCheckin(userId)
				.map(e -> List.of(new Notice(Notice.NEED_CHECKIN, e.id(), e.title(), e.doneDate())))
				.orElse(List.of());
	}

}
