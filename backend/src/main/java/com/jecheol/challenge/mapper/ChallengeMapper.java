package com.jecheol.challenge.mapper;

import com.jecheol.challenge.dto.ChallengeRow;
import com.jecheol.challenge.dto.ChallengeStatus;
import com.jecheol.challenge.dto.ChallengeWrite;
import com.jecheol.community.dto.PostSummaryRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** SQL: resources/mappers/challenge/ChallengeMapper.xml */
@Mapper
public interface ChallengeMapper {

    /** status null = 전체 */
    long count(@Param("status") ChallengeStatus status, @Param("today") LocalDate today);

    /** 진행 중 → 예정 → 종료, 그 안에서 종료일 가까운 순(종료는 최근 종료 순) */
    List<ChallengeRow> findPage(@Param("status") ChallengeStatus status, @Param("today") LocalDate today,
                                @Param("offset") int offset, @Param("size") int size);

    /** userId null 이면 joinedByMe = false */
    ChallengeRow findById(@Param("challengeId") Long challengeId, @Param("userId") Long userId);

    boolean ingredientExists(@Param("ingredientId") Long ingredientId);

    int insert(@Param("w") ChallengeWrite w);

    int delete(@Param("challengeId") Long challengeId);

    /** 이미 참여 중이면 0 (INSERT IGNORE) */
    int insertMember(@Param("challengeId") Long challengeId, @Param("userId") Long userId);

    LocalDateTime findJoinedAt(@Param("challengeId") Long challengeId, @Param("userId") Long userId);

    /** 참여 이후·기간 내 연결 후기의 서로 다른 날짜 수 */
    int countCertifiedDays(@Param("challengeId") Long challengeId, @Param("userId") Long userId,
                           @Param("joinedAt") LocalDateTime joinedAt,
                           @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    long countPosts(@Param("challengeId") Long challengeId);

    /** 인증 후기 최신순 */
    List<PostSummaryRow> findPosts(@Param("challengeId") Long challengeId,
                                   @Param("offset") int offset, @Param("size") int size);
}
