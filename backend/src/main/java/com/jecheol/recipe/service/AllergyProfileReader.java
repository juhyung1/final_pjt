package com.jecheol.recipe.service;

import com.jecheol.global.security.LoginUser;
import com.jecheol.member.dto.AllergenRow;
import com.jecheol.member.dto.MemberRow;
import com.jecheol.member.mapper.MemberMapper;
import com.jecheol.recipe.dto.AllergyProfile;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 로그인 회원의 알레르기 설정을 판정용으로 읽는다. 비로그인·미설정이면 AllergyProfile.none().
 * 레시피 목록·상세, AI 검색이 함께 쓴다.
 */
@Component
public class AllergyProfileReader {

    private final MemberMapper memberMapper;

    public AllergyProfileReader(MemberMapper memberMapper) {
        this.memberMapper = memberMapper;
    }

    public AllergyProfile read(LoginUser me) {
        if (me == null) {
            return AllergyProfile.none();
        }
        MemberRow member = memberMapper.findById(me.userId());
        if (member == null || !member.isAllergyConfigured()) {
            return AllergyProfile.none();
        }
        Map<Long, String> names = memberMapper.findAllAllergens().stream()
                .collect(Collectors.toMap(AllergenRow::getAllergenId, AllergenRow::getName));
        return new AllergyProfile(true, new HashSet<>(memberMapper.findAllergenIdsByUser(me.userId())), names);
    }
}
