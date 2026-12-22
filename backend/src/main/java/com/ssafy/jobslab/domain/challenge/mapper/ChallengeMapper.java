package com.ssafy.jobslab.domain.challenge.mapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ActivityRow;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.Certification;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeInsert;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ChallengeRow;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.CheckinDeletionImpact;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.ParticipationRow;

/** 챌린지·참여·인증 (ERD ⑦ challenge·participation·certification). 쿼리는 resources/mapper/challenge 에 있다. */
@Mapper
public interface ChallengeMapper {

	/** 삭제하지 않은 챌린지 전부. 정렬은 서비스가 기간 상태로 한다. */
	List<ChallengeRow> findChallenges();

	/** 삭제한 챌린지는 없는 것으로 본다. */
	Optional<ChallengeRow> findChallenge(long id);

	/** 같은 챌린지의 참여·인증 변경을 한 줄로 세운다 (참여·취소·인증이 겹칠 때). */
	Optional<Long> lockChallenge(long id);

	boolean existsJobRole(long id);

	/** 직무 이름. 없는 직무면 비어 있다. */
	Optional<String> findJobRoleName(long id);

	void insertChallenge(ChallengeInsert challenge);

	/** 이미지 저장 이름만 바꾼다. */
	int updateChallengeImage(@Param("id") long id, @Param("imagePath") String imagePath);

	int softDeleteChallenge(long id);

	/** 내 참여 전부 (취소 포함). 목록의 참여 중 배지·달성 수에 쓴다. */
	List<ParticipationRow> findMyParticipations(@Param("userId") long userId, @Param("today") LocalDate today);

	Optional<ParticipationRow> findParticipation(@Param("challengeId") long challengeId, @Param("userId") long userId,
			@Param("today") LocalDate today);

	void insertParticipation(@Param("challengeId") long challengeId, @Param("userId") long userId);

	/** 다시 참여하면 joined_at 을 지금으로 바꾼다. */
	void updateParticipationStatus(@Param("id") long id, @Param("status") String status);

	/** 지금도 남아 있는 활동의 인증만, 최근 인증 먼저. */
	List<Certification> findCertifications(@Param("participationId") long participationId, @Param("today") LocalDate today);

	Optional<ActivityRow> findMyCheckin(@Param("id") long id, @Param("userId") long userId);

	/**
	 * 체크아웃을 지우면 달성도에서 함께 빠질 유효 인증 수와 챌린지 수. experienceId(그 경험의 체크아웃 전부)나 checkinId(하나) 중 하나로 범위를 정한다.
	 * 달성도와 같은 조건(validCertification)으로 세므로 인증 날짜 기준이 바뀌어도 함께 따라간다 (QA D-30).
	 */
	CheckinDeletionImpact countCheckinDeletionImpact(@Param("userId") long userId, @Param("experienceId") Long experienceId,
			@Param("checkinId") Long checkinId, @Param("today") LocalDate today);

	Optional<ActivityRow> findMyExperiment(@Param("id") long id, @Param("userId") long userId);

	void insertCertification(@Param("participationId") long participationId,
			@Param("activityType") String activityType, @Param("activityId") long activityId);

	int deleteCertification(@Param("participationId") long participationId,
			@Param("activityType") String activityType, @Param("activityId") long activityId);

}
