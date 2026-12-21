package com.ssafy.jobslab.domain.mentor.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.AdminItem;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.MyApplication;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.Target;

/** 멘토 신청 쿼리(WT-07). 쿼리는 resources/mapper/mentor/MentorApplyMapper.xml 에 있다. */
@Mapper
public interface MentorApplyMapper {

	/** 활성 회원 행을 잠그고 역할을 읽는다. 같은 회원의 동시 신청이 한 줄로 서게 한다. 없거나 탈퇴면 비어 있다. */
	Optional<String> lockActiveUserRole(long userId);

	int countPending(long userId);

	/** 새 신청(PENDING)을 저장한다. 호출 쪽이 findLatestByUser 로 저장된 행을 읽는다. */
	void insert(@Param("userId") long userId, @Param("field") String field, @Param("career") String career, @Param("intro") String intro);

	Optional<MyApplication> findLatestByUser(long userId);

	List<AdminItem> findForAdmin(@Param("status") String status, @Param("offset") int offset, @Param("limit") int limit);

	long countForAdmin(@Param("status") String status);

	Optional<Target> findTarget(long id);

	/** PENDING 일 때만 상태를 바꾼다. 바뀐 행 수(0 이면 이미 처리됐거나 없음)를 돌려준다. */
	int review(@Param("id") long id, @Param("status") String status, @Param("reviewerId") long reviewerId,
			@Param("reason") String reason);
}
