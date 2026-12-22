package com.ssafy.jobslab.domain.challenge.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ActivityRow;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.CertificationRequest;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeDetail;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeInsert;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeRow;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeSummary;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.Participation;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ParticipationRow;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.Progress;
import com.ssafy.jobslab.domain.challenge.mapper.ChallengeMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * F1312 챌린지 등록·이미지 교체·삭제·조회, F1313 참여·인증 (API 명세 2.11).
 * <ul>
 * <li>기간 상태는 오늘(Asia/Seoul) 기준 UPCOMING·ONGOING·ENDED. 참여는 끝나기 전까지, 인증·인증 취소는 진행 중에만.</li>
 * <li>참여 취소는 행을 지우지 않고 CANCELED 로 둔다. 다시 참여하면 이전 인증이 되살아난다.</li>
 * <li>인증은 내 활동만: 체크아웃은 그 날짜가, 실험은 완료(회고 저장)일이 챌린지 기간 안이어야 한다. 같은 활동은 한 번만.</li>
 * <li>달성 수는 지금도 남아 있는 활동의 인증만 센다 (활동을 지우면 빠진다).</li>
 * <li>같은 챌린지의 참여·인증 변경은 챌린지 행을 잠가 한 줄로 처리한다.</li>
 * </ul>
 */
@Service
@Transactional(readOnly = true)
public class ChallengeService {

	static final ZoneId ZONE = ZoneId.of("Asia/Seoul");
	static final Set<String> ACTIVITY_TYPES = Set.of("CHECKIN", "EXPERIMENT");
	static final int MAX_TITLE = 255;
	static final int MAX_DESCRIPTION = 2000;
	static final int MAX_TARGET = 365;

	private final ChallengeMapper mapper;
	private final ChallengeImageStore imageStore;

	public ChallengeService(ChallengeMapper mapper, ChallengeImageStore imageStore) {
		this.mapper = mapper;
		this.imageStore = imageStore;
	}

	/** 등록 입력 (multipart 칸). */
	public record CreateForm(String title, String description, Long jobRoleId, LocalDate startDate,
			LocalDate endDate, Integer targetCount) {
	}

	// --- 조회 ---

	/** 진행 중(끝나는 날 가까운 순) → 시작 전(시작 가까운 순) → 끝남(최근에 끝난 순). */
	public List<ChallengeSummary> list(long userId) {
		LocalDate today = today();
		Map<Long, ParticipationRow> mine = mapper.findMyParticipations(userId, today).stream()
				.collect(Collectors.toMap(ParticipationRow::challengeId, Function.identity()));
		return mapper.findChallenges().stream()
				.sorted(Comparator.comparingInt((ChallengeRow c) -> order(period(c, today)))
						.thenComparing(c -> sortDate(c, today)))
				.map(c -> {
					ParticipationRow p = mine.get(c.id());
					boolean joined = p != null && "JOINED".equals(p.status());
					return new ChallengeSummary(c.id(), c.title(), c.jobRoleId(), c.jobRoleName(),
							ChallengeImageStore.url(c.imagePath()), c.startDate(), c.endDate(), c.targetCount(),
							period(c, today), joined, joined ? p.achieved() : 0);
				})
				.toList();
	}

	public ChallengeDetail get(long id, long userId) {
		return detail(findChallenge(id), userId);
	}

	// --- 운영자 ---

	@Transactional
	public ChallengeDetail create(long adminId, CreateForm form, MultipartFile image) {
		validate(form);
		if (!mapper.existsJobRole(form.jobRoleId())) {
			throw unknownJobRole();
		}
		String imagePath = imageStore.save(image);
		try {
			ChallengeInsert insert = new ChallengeInsert(form.jobRoleId(), form.title().strip(),
					blankToNull(form.description()), imagePath, form.startDate(), form.endDate(), form.targetCount(),
					adminId);
			mapper.insertChallenge(insert);
			return detail(findChallenge(insert.getId()), adminId);
		} catch (RuntimeException e) {
			imageStore.deleteQuietly(imagePath);
			throw e;
		}
	}

	/**
	 * 이미지만 바꾼다. 지우고 다시 만들면 참여·인증이 사라져서 따로 둔다.
	 * 챌린지 행을 잠근 뒤 읽으므로, 겹쳐 들어온 교체도 앞 요청이 넣은 파일을 옛 파일로 보고 정리한다.
	 */
	@Transactional
	public ChallengeDetail replaceImage(long id, long adminId, MultipartFile image) {
		ChallengeRow before = lock(id);
		String imagePath = imageStore.save(image);
		if (imagePath == null) {
			throw badRequest("IMAGE_REQUIRED", "올릴 이미지를 골라 주세요.");
		}
		cleanUpImageAfterTransaction(before.imagePath(), imagePath);
		mapper.updateChallengeImage(id, imagePath);
		return detail(findChallenge(id), adminId);
	}

	/** 소프트 삭제. 이미지와 참여·인증 기록은 남긴다. */
	@Transactional
	public void delete(long id) {
		if (mapper.softDeleteChallenge(id) == 0) {
			throw notFound();
		}
	}

	// --- 참여 ---

	@Transactional
	public ChallengeDetail join(long id, long userId) {
		ChallengeRow challenge = lock(id);
		if ("ENDED".equals(period(challenge, today()))) {
			throw conflict("CHALLENGE_ENDED", "끝난 챌린지에는 참여할 수 없어요.");
		}
		Optional<ParticipationRow> existing = mapper.findParticipation(id, userId, today());
		if (existing.isPresent()) {
			if ("JOINED".equals(existing.get().status())) {
				throw conflict("ALREADY_JOINED", "이미 참여 중인 챌린지예요.");
			}
			mapper.updateParticipationStatus(existing.get().id(), "JOINED");
		} else {
			mapper.insertParticipation(id, userId);
		}
		return detail(challenge, userId);
	}

	@Transactional
	public void leave(long id, long userId) {
		lock(id);
		ParticipationRow p = joined(id, userId).orElseThrow(
				() -> ApiException.notFound("NOT_JOINED", "참여 중인 챌린지가 아니에요."));
		mapper.updateParticipationStatus(p.id(), "CANCELED");
	}

	// --- 인증 ---

	@Transactional
	public Progress certify(long id, long userId, CertificationRequest request) {
		String type = activityType(request.activityType());
		ChallengeRow challenge = lock(id);
		ParticipationRow p = requireJoinedAndOngoing(challenge, userId);
		ActivityRow activity = ("CHECKIN".equals(type) ? mapper.findMyCheckin(request.activityId(), userId)
				: mapper.findMyExperiment(request.activityId(), userId))
				.orElseThrow(() -> ApiException.notFound("ACTIVITY_NOT_FOUND", "인증할 활동을 찾을 수 없어요."));
		if ("EXPERIMENT".equals(type) && (!"COMPLETED".equals(activity.status()) || activity.date() == null)) {
			throw conflict("EXPERIMENT_NOT_COMPLETED", "회고까지 마친(완료한) 실험만 인증할 수 있어요.");
		}
		if (activity.date().isBefore(challenge.startDate()) || activity.date().isAfter(challenge.endDate())) {
			throw conflict("ACTIVITY_OUT_OF_PERIOD", "챌린지 기간 안에 한 활동만 인증할 수 있어요.");
		}
		// 체크아웃은 미래 날짜도 저장된다. 미래 활동으로 목표를 미리 채우지 못하게 한다 (12/03 W3-03).
		if (activity.date().isAfter(today())) {
			throw conflict("ACTIVITY_IN_FUTURE", "오늘 이후 날짜의 활동은 그날이 된 뒤에 인증할 수 있어요.");
		}
		try {
			mapper.insertCertification(p.id(), type, request.activityId());
		} catch (DuplicateKeyException e) {
			throw conflict("ALREADY_CERTIFIED", "이미 인증한 활동이에요.");
		}
		return progress(mapper.findParticipation(id, userId, today()).orElseThrow(), challenge.targetCount());
	}

	@Transactional
	public void uncertify(long id, long userId, String activityType, long activityId) {
		String type = activityType(activityType);
		ChallengeRow challenge = lock(id);
		ParticipationRow p = requireJoinedAndOngoing(challenge, userId);
		if (mapper.deleteCertification(p.id(), type, activityId) == 0) {
			throw ApiException.notFound("CERTIFICATION_NOT_FOUND", "인증 내역을 찾을 수 없어요.");
		}
	}

	// --- 내부 ---

	/**
	 * 트랜잭션이 끝난 뒤에 쓰지 않는 파일을 지운다. 커밋되면 옛 파일, 되돌려지면 새 파일이다.
	 * 커밋 전에 옛 파일을 지우면 커밋이 실패했을 때 DB 가 없는 파일을 가리킨다.
	 * 커밋 여부를 알 수 없으면(STATUS_UNKNOWN) 둘 다 남긴다.
	 */
	private void cleanUpImageAfterTransaction(String oldPath, String newPath) {
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCompletion(int status) {
				if (status == STATUS_COMMITTED) {
					imageStore.deleteQuietly(oldPath);
				} else if (status == STATUS_ROLLED_BACK) {
					imageStore.deleteQuietly(newPath);
				}
			}
		});
	}

	private ChallengeDetail detail(ChallengeRow c, long userId) {
		Participation participation = joined(c.id(), userId)
				.map(p -> new Participation(p.joinedAt(), progress(p, c.targetCount()),
						mapper.findCertifications(p.id(), today())))
				.orElse(null);
		return new ChallengeDetail(c.id(), c.title(), c.description(), c.jobRoleId(), c.jobRoleName(),
				ChallengeImageStore.url(c.imagePath()), c.startDate(), c.endDate(), c.targetCount(),
				period(c, today()), participation);
	}

	private Optional<ParticipationRow> joined(long challengeId, long userId) {
		return mapper.findParticipation(challengeId, userId, today()).filter(p -> "JOINED".equals(p.status()));
	}

	private ParticipationRow requireJoinedAndOngoing(ChallengeRow challenge, long userId) {
		ParticipationRow p = joined(challenge.id(), userId)
				.orElseThrow(() -> conflict("NOT_JOINED", "챌린지에 참여한 뒤 인증할 수 있어요."));
		if (!"ONGOING".equals(period(challenge, today()))) {
			throw conflict("CHALLENGE_NOT_ONGOING", "진행 중인 챌린지에서만 인증하거나 취소할 수 있어요.");
		}
		return p;
	}

	private ChallengeRow lock(long id) {
		mapper.lockChallenge(id).orElseThrow(ChallengeService::notFound);
		return findChallenge(id);
	}

	private ChallengeRow findChallenge(long id) {
		return mapper.findChallenge(id).orElseThrow(ChallengeService::notFound);
	}

	static Progress progress(ParticipationRow p, int target) {
		int rate = target <= 0 ? 0 : Math.min(100, p.achieved() * 100 / target);
		return new Progress(p.achieved(), target, rate);
	}

	static String period(ChallengeRow c, LocalDate today) {
		if (today.isBefore(c.startDate())) {
			return "UPCOMING";
		}
		return today.isAfter(c.endDate()) ? "ENDED" : "ONGOING";
	}

	private static int order(String period) {
		return switch (period) {
		case "ONGOING" -> 0;
		case "UPCOMING" -> 1;
		default -> 2;
		};
	}

	/** 같은 기간 상태 안의 정렬 값. 끝난 챌린지는 최근에 끝난 것을 먼저 두려고 날짜를 뒤집는다. */
	private static long sortDate(ChallengeRow c, LocalDate today) {
		return switch (period(c, today)) {
		case "ONGOING" -> c.endDate().toEpochDay();
		case "UPCOMING" -> c.startDate().toEpochDay();
		default -> -c.endDate().toEpochDay();
		};
	}

	private static String activityType(String value) {
		String type = value == null ? "" : value.strip().toUpperCase();
		if (!ACTIVITY_TYPES.contains(type)) {
			throw badRequest("INVALID_ACTIVITY_TYPE", "activityType 은 CHECKIN·EXPERIMENT 중 하나로 주세요.");
		}
		return type;
	}

	/** 제목·설명·직무 칸 검사. 등록과 이미지 시안이 같은 코드·문구를 쓴다. */
	static void validateContent(String title, String description, Long jobRoleId) {
		if (title == null || title.isBlank() || title.strip().length() > MAX_TITLE) {
			throw badRequest("INVALID_TITLE", "제목은 1~255자로 입력해 주세요.");
		}
		if (description != null && description.length() > MAX_DESCRIPTION) {
			throw badRequest("INVALID_DESCRIPTION", "설명은 2,000자 이하로 입력해 주세요.");
		}
		if (jobRoleId == null) {
			throw badRequest("JOB_ROLE_NOT_FOUND", "직무를 골라 주세요.");
		}
	}

	static ApiException unknownJobRole() {
		return badRequest("JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요.");
	}

	private static void validate(CreateForm f) {
		validateContent(f.title(), f.description(), f.jobRoleId());
		if (f.startDate() == null || f.endDate() == null || f.endDate().isBefore(f.startDate())) {
			throw badRequest("INVALID_PERIOD", "시작일과 종료일을 확인해 주세요 (종료일은 시작일과 같거나 뒤).");
		}
		if (f.targetCount() == null || f.targetCount() < 1 || f.targetCount() > MAX_TARGET) {
			throw badRequest("INVALID_TARGET_COUNT", "목표 횟수는 1~365 사이로 입력해 주세요.");
		}
	}

	private static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.strip();
	}

	static LocalDate today() {
		return LocalDate.now(ZONE);
	}

	private static ApiException notFound() {
		return ApiException.notFound("CHALLENGE_NOT_FOUND", "챌린지를 찾을 수 없어요.");
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

	private static ApiException conflict(String code, String message) {
		return new ApiException(HttpStatus.CONFLICT, code, message);
	}

}
