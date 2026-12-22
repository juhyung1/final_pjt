package com.ssafy.jobslab.domain.share.mapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.share.dto.ShareDtos.PublicShareRow;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareLock;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareOwned;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareRow;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareWrite;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.SharedExperienceRow;

/**
 * 멘토 읽기 전용 공유 share_link (JL15). 쿼리는 resources/mapper/share/ShareMapper.xml 에 있다.
 * "lock" 으로 시작하는 메서드는 FOR UPDATE 잠금 읽기다. 잠그는 순서는 ShareService 머리말을 따른다.
 * 원본(experience·analysis_*)을 바꾸는 쿼리는 없다. 공개 조회가 쓰는 쓰기는 recordView 의 열람 횟수 증가뿐이다.
 */
@Mapper
public interface ShareMapper {

	// ---- 내 공유 (회원) ----

	/** 내 공유 행을 잠그고 읽는다. 없거나 남의 것이면 빈 값. */
	Optional<ShareLock> lockShare(@Param("id") long id, @Param("ownerId") long ownerId);

	/** 내 공유의 상태·복사용 값을 잠그고 읽는다(연장). 없거나 남의 것이면 빈 값. */
	Optional<ShareOwned> lockOwned(@Param("id") long id, @Param("ownerId") long ownerId);

	/** 내 공유의 상태·복사용 값을 잠금 없이 읽는다(복사용 주소). 없거나 남의 것이면 빈 값. */
	Optional<ShareOwned> findOwned(@Param("id") long id, @Param("ownerId") long ownerId);

	/** 회수되지 않은 공유의 만료 시각을 바꾼다(연장). 회수된 행은 바꾸지 않고 0 을 돌려준다. */
	int extendIfNotRevoked(@Param("id") long id, @Param("expiresAt") LocalDateTime expiresAt);

	/** 지금 열려 있는(회수 안 됨 + 만료 전) 내 공유 수. */
	int countOpen(@Param("ownerId") long ownerId, @Param("now") LocalDateTime now);

	void insertShare(ShareWrite share);

	/** 열려 있는 공유만 회수한다. 이미 회수·만료된 행은 그대로 두고 0 을 돌려준다. */
	int revokeIfOpen(@Param("id") long id, @Param("now") LocalDateTime now);

	/** 다시 만들기로 대체되는 옛 행을 만료 여부와 상관없이 회수한다(이미 회수된 행은 그대로, 0). */
	int revokeReplaced(@Param("id") long id, @Param("now") LocalDateTime now);

	/** 내 공유 목록, 최근 만든 순. */
	List<ShareRow> findShares(@Param("ownerId") long ownerId, @Param("offset") int offset, @Param("limit") int limit);

	long countShares(@Param("ownerId") long ownerId);

	// ---- 공개 조회 (비회원) ----

	/** 토큰 해시로 공유 행을 찾는다(회수·만료 여부는 호출한 쪽이 본다). */
	Optional<PublicShareRow> findByTokenHash(@Param("tokenHash") String tokenHash);

	/** 열람 횟수를 하나 올리고 마지막 열람 시각을 적는다. */
	int recordView(@Param("id") long id, @Param("now") LocalDateTime now);

	/** 분석의 근거 경험 중 이 직무 핵심 역량 태그가 있는 것. 경험 날짜순. 체크아웃은 읽지 않는다. */
	List<SharedExperienceRow> findSharedExperiences(@Param("snapshotId") long snapshotId, @Param("jobRoleId") long jobRoleId);

}
