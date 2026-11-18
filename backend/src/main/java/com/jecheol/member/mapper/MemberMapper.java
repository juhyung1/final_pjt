package com.jecheol.member.mapper;

import com.jecheol.member.dto.AllergenRow;
import com.jecheol.member.dto.MemberRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

/** SQL: resources/mappers/member/MemberMapper.xml */
@Mapper
public interface MemberMapper {

    MemberRow findById(@Param("userId") Long userId);

    MemberRow findByLoginId(@Param("loginId") String loginId);

    boolean existsByLoginId(@Param("loginId") String loginId);

    /** userId 는 생성 후 row에 채워진다. */
    int insert(MemberRow row);

    int increaseTokenVersion(@Param("userId") Long userId);

    int updateNickname(@Param("userId") Long userId, @Param("nickname") String nickname);

    /** 비밀번호를 바꾸고 token_version도 올린다(기존 토큰 무효). */
    int updatePassword(@Param("userId") Long userId, @Param("passwordHash") String passwordHash);

    /** 비활성화 탈퇴: status=WITHDRAWN, token_version+1. 행은 지우지 않는다. */
    int withdraw(@Param("userId") Long userId);

    // ---- 알레르기 ----

    List<AllergenRow> findAllAllergens();

    int countAllergens(@Param("ids") Collection<Long> ids);

    List<Long> findAllergenIdsByUser(@Param("userId") Long userId);

    int deleteUserAllergens(@Param("userId") Long userId);

    int insertUserAllergens(@Param("userId") Long userId, @Param("ids") Collection<Long> ids);

    int updateAllergyConfigured(@Param("userId") Long userId, @Param("configured") boolean configured);
}
