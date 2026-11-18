package com.jecheol.member.mapper;

import com.jecheol.member.dto.MemberSummaryRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/** follows 테이블. 수·목록은 탈퇴하지 않은 회원만 센다 */
@Mapper
public interface FollowMapper {

    /** 이미 팔로우 중이면 0 (INSERT IGNORE) */
    int insert(@Param("followerId") Long followerId, @Param("followingId") Long followingId);

    int delete(@Param("followerId") Long followerId, @Param("followingId") Long followingId);

    boolean exists(@Param("followerId") Long followerId, @Param("followingId") Long followingId);

    long countFollowers(@Param("userId") Long userId);

    long countFollowing(@Param("userId") Long userId);

    /** 최근 팔로우한 순 */
    List<MemberSummaryRow> findFollowers(@Param("userId") Long userId, @Param("offset") int offset, @Param("size") int size);

    List<MemberSummaryRow> findFollowing(@Param("userId") Long userId, @Param("offset") int offset, @Param("size") int size);
}
