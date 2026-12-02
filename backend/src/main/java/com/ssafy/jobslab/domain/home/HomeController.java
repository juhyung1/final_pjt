package com.ssafy.jobslab.domain.home;

import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.ssafy.jobslab.domain.auth.AuthController;

/**
 * JL12 개인화된 홈 (S-05). 회원 전용. 화면 api/home.js 의 normalizeHome 이 가정한 모양으로 준다.
 * - recentExperiences: 최근 기록 3건 (한 날짜 최신순)
 * - ongoingExperiments: 계획·진행 중 실험 (최근 5건)
 * - retroExperiments: 회고를 쓰면 끝나는 진행 중 실험 (최근 5건). 화면은 두 목록에 같이 있으면 회고 쪽에만 둔다.
 * - savedPostings: 최근 저장 공고 3건. expired 는 서버 날짜(Asia/Seoul) 기준
 * - notices: 기록이 없으면 FIRST_EXPERIENCE, 체크인 없는 가장 최근 기록이 있으면 NEED_CHECKIN(experienceId)
 */
@RestController
@RequestMapping("/api/home")
public class HomeController {

	private static final int RECENT = 3;
	private static final int EXPERIMENTS = 5;

	public record Notice(String code, Long experienceId) {}
	public record ExperienceItem(long id, LocalDate doneDate, String type, String task) {}
	public record ExperimentItem(long id, String task, String status, String jobRoleName, int budgetMinutes) {}
	public record PostingItem(long postingId, String title, String company, LocalDate expiresAt, boolean expired) {}
	public record HomeResponse(List<Notice> notices, List<ExperienceItem> recentExperiences,
			List<ExperimentItem> ongoingExperiments, List<ExperimentItem> retroExperiments, List<PostingItem> savedPostings) {}

	private final JdbcTemplate db;
	private final Clock clock;

	@Autowired
	public HomeController(JdbcTemplate db) {
		this(db, Clock.system(ZoneId.of("Asia/Seoul")));
	}

	HomeController(JdbcTemplate db, Clock clock) {
		this.db = db;
		this.clock = clock;
	}

	@GetMapping
	public HomeResponse home(@AuthenticationPrincipal AuthController.UserResponse user) {
		long userId = user.id();
		List<ExperienceItem> recent = db.query(
				"SELECT id, done_date, type, task FROM experience WHERE user_id = ? ORDER BY done_date DESC, id DESC LIMIT " + RECENT,
				(rs, i) -> new ExperienceItem(rs.getLong("id"), rs.getDate("done_date").toLocalDate(), rs.getString("type"), rs.getString("task")),
				userId);
		List<ExperimentItem> ongoing = experiments(userId, "e.status IN ('PLANNED','IN_PROGRESS')");
		List<ExperimentItem> retro = experiments(userId, "e.status = 'IN_PROGRESS'");
		LocalDate today = LocalDate.now(clock);
		// 공고가 지워지지 않으므로 현재 공고 값을 쓰고, 없으면 저장 때 값을 쓴다.
		List<PostingItem> saved = db.query(
				"SELECT s.posting_id, COALESCE(p.title, s.title_snapshot) AS title, COALESCE(p.company, s.company_snapshot) AS company,"
						+ " COALESCE(p.expires_at, s.expires_at_snapshot) AS expires_at"
						+ " FROM scrap s LEFT JOIN job_posting p ON p.id = s.posting_id WHERE s.user_id = ? ORDER BY s.saved_at DESC, s.id DESC LIMIT " + RECENT,
				(rs, i) -> {
					Date d = rs.getDate("expires_at");
					LocalDate expiresAt = d == null ? null : d.toLocalDate();
					return new PostingItem(rs.getLong("posting_id"), rs.getString("title"), rs.getString("company"), expiresAt,
							expiresAt != null && expiresAt.isBefore(today));
				},
				userId);

		List<Notice> notices = new ArrayList<>();
		if (recent.isEmpty()) {
			notices.add(new Notice("FIRST_EXPERIENCE", null));
		} else {
			List<Long> noCheckin = db.queryForList(
					"SELECT e.id FROM experience e WHERE e.user_id = ? AND NOT EXISTS (SELECT 1 FROM checkin c WHERE c.experience_id = e.id)"
							+ " ORDER BY e.done_date DESC, e.id DESC LIMIT 1",
					Long.class, userId);
			if (!noCheckin.isEmpty()) notices.add(new Notice("NEED_CHECKIN", noCheckin.get(0)));
		}
		return new HomeResponse(notices, recent, ongoing, retro, saved);
	}

	private List<ExperimentItem> experiments(long userId, String condition) {
		return db.query(
				"SELECT e.id, e.task, e.status, r.name AS job_role_name, e.budget_minutes FROM experiment e JOIN job_role r ON r.id = e.job_role_id"
						+ " WHERE e.owner_id = ? AND " + condition + " ORDER BY e.updated_at DESC, e.id DESC LIMIT " + EXPERIMENTS,
				(rs, i) -> new ExperimentItem(rs.getLong("id"), rs.getString("task"), rs.getString("status"), rs.getString("job_role_name"),
						rs.getInt("budget_minutes")),
				userId);
	}

}
