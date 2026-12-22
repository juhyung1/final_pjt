package com.ssafy.jobslab.domain.team.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.team.dto.TeamDtos.CompetencyRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.ExperienceLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackWrite;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.MemberRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.SharedRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamWrite;

/**
 * 팀·팀원·공유·피드백 (JL11). 쿼리는 resources/mapper/team/TeamMapper.xml 에 있다.
 * "lock" 으로 시작하는 메서드는 FOR UPDATE 잠금 읽기다. 잠그는 순서는 TeamService 머리말을 따른다.
 */
@Mapper
public interface TeamMapper {

	// ---- 팀·팀원 ----

	/** 이 회원이 들어 있는 팀 id. team_member.user_id 가 UNIQUE 라 많아야 하나. */
	Optional<Long> findTeamIdByUser(long userId);

	Optional<TeamRow> findTeam(long id);

	/** 초대 코드로 팀 행을 잠그고 읽는다. 없으면 빈 값. 합류와 정원 확인이 이 잠금 아래에서 이뤄진다. */
	Optional<TeamRow> lockTeamByCode(String inviteCode);

	/** 팀 행을 잠근다. 없으면 빈 값. */
	Optional<Long> lockTeam(long id);

	int countMembers(long teamId);

	/** 활동 중인 팀원만. 합류 순. */
	List<MemberRow> findMembers(long teamId);

	void insertTeam(TeamWrite team);

	void insertMember(@Param("teamId") long teamId, @Param("userId") long userId);

	void deleteMember(@Param("teamId") long teamId, @Param("userId") long userId);

	/** 이 회원이 이 팀에 공유해 둔 경험의 공유를 모두 취소한다 (팀 나가기). */
	void deleteSharesOfUser(@Param("teamId") long teamId, @Param("userId") long userId);

	/** 마지막 팀원이 나갈 때 팀과 딸린 것을 지운다. 피드백 → 공유 → 팀 순서(FK). */
	void deleteFeedbacksByTeam(long teamId);

	void deleteSharesByTeam(long teamId);

	void deleteTeam(long teamId);

	// ---- 공유 ----

	/** 내 경험 행을 잠근다. 없거나 남의 경험이면 빈 값. */
	Optional<Long> lockOwnedExperience(@Param("id") long id, @Param("userId") long userId);

	int countShare(@Param("teamId") long teamId, @Param("experienceId") long experienceId);

	void insertShare(@Param("teamId") long teamId, @Param("experienceId") long experienceId);

	void deleteShare(@Param("teamId") long teamId, @Param("experienceId") long experienceId);

	/** 팀에 공유된 경험, 최근 공유 순. 체크아웃·결과물 링크는 읽지 않는다. */
	List<SharedRow> findShares(@Param("teamId") long teamId, @Param("offset") int offset, @Param("limit") int limit);

	long countShares(long teamId);

	List<CompetencyRow> findCompetencies(@Param("experienceIds") List<Long> experienceIds);

	// ---- 피드백 ----

	/** 경험 주인 id. 없으면 빈 값 (잠그지 않는 읽기). */
	Optional<Long> findExperienceOwner(long experienceId);

	/** 경험 행을 잠그고 주인·판을 읽는다. 경험 삭제·수정과 겹치면 그쪽이 끝날 때까지 기다린다. */
	Optional<ExperienceLock> lockExperience(long experienceId);

	/** 피드백 행만 잠근다. 경험 행은 잠그지 않는다(경험 삭제가 경험 → 피드백 순으로 잡기 때문). */
	Optional<FeedbackLock> lockFeedback(long id);

	void insertFeedback(FeedbackWrite feedback);

	Optional<FeedbackRow> findFeedback(long id);

	/** teamId 가 null 이면 주인이 보는 전체, 값이 있으면 그 팀에 쓴 것만. 오래된 순. */
	List<FeedbackRow> findFeedbacks(@Param("experienceId") long experienceId, @Param("teamId") Long teamId);

	void adoptFeedback(long id);

	void unadoptFeedback(long id);

	void updateFeedback(@Param("id") long id, @Param("body") String body);

	void deleteFeedback(long id);

}
