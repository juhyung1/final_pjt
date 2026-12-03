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

	void insertChallenge(ChallengeInsert challenge);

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

	Optional<ActivityRow> findMyExperiment(@Param("id") long id, @Param("userId") long userId);

	void insertCertification(@Param("participationId") long participationId,
			@Param("activityType") String activityType, @Param("activityId") long activityId);

	int deleteCertification(@Param("participationId") long participationId,
			@Param("activityType") String activityType, @Param("activityId") long activityId);

}
