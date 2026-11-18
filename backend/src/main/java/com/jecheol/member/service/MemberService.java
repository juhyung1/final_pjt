package com.jecheol.member.service;

import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.security.AuthCookies;
import com.jecheol.member.dto.AllergenRow;
import com.jecheol.member.dto.MeResponse;
import com.jecheol.member.dto.MemberRow;
import com.jecheol.member.dto.MyAllergensResponse;
import com.jecheol.member.dto.SignupRequest;
import com.jecheol.member.dto.UpdateMeRequest;
import com.jecheol.member.mapper.MemberMapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/** 회원 가입·조회·수정·탈퇴, 알레르기 설정 (F1306~F1309, ALL-01). */
@Service
public class MemberService {

    private final MemberMapper memberMapper;
    private final PasswordEncoder passwordEncoder;
    private final AuthCookies authCookies;

    public MemberService(MemberMapper memberMapper, PasswordEncoder passwordEncoder, AuthCookies authCookies) {
        this.memberMapper = memberMapper;
        this.passwordEncoder = passwordEncoder;
        this.authCookies = authCookies;
    }

    /** 가입하면 바로 로그인 상태가 되도록 쿠키도 발급한다. */
    @Transactional
    public MeResponse signup(SignupRequest req, HttpServletResponse res) {
        if (memberMapper.existsByLoginId(req.loginId())) {
            throw new BusinessException(ErrorCode.DUPLICATE_LOGIN_ID);
        }
        Set<Long> allergenIds = validAllergenIds(req.allergenIds());

        MemberRow row = new MemberRow();
        row.setLoginId(req.loginId());
        row.setPasswordHash(passwordEncoder.encode(req.password()));
        row.setName(req.name().strip());
        row.setNickname(req.nickname().strip());
        row.setAllergyConfigured(!allergenIds.isEmpty());
        try {
            memberMapper.insert(row);
        } catch (DuplicateKeyException e) { // 동시에 같은 아이디로 가입한 경우
            throw new BusinessException(ErrorCode.DUPLICATE_LOGIN_ID);
        }
        if (!allergenIds.isEmpty()) {
            memberMapper.insertUserAllergens(row.getUserId(), allergenIds);
        }

        MemberRow saved = memberMapper.findById(row.getUserId());
        authCookies.issue(res, saved.getUserId(), saved.getRole(), saved.getTokenVersion());
        return MeResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public MeResponse me(Long userId) {
        return MeResponse.from(activeUser(userId));
    }

    /** 닉네임·비밀번호 변경. 비밀번호를 바꾸면 기존 토큰이 모두 무효가 되고 쿠키도 지운다(다시 로그인). */
    @Transactional
    public MeResponse updateMe(Long userId, UpdateMeRequest req, HttpServletResponse res) {
        MemberRow user = activeUser(userId);
        if (req.nickname() != null && !req.nickname().isBlank()) {
            memberMapper.updateNickname(userId, req.nickname().strip());
        }
        if (req.newPassword() != null && !req.newPassword().isBlank()) {
            checkPassword(user, req.currentPassword(), "현재 비밀번호가 올바르지 않습니다.");
            memberMapper.updatePassword(userId, passwordEncoder.encode(req.newPassword()));
            authCookies.clear(res);
        }
        return MeResponse.from(memberMapper.findById(userId));
    }

    /** 비활성화 탈퇴. 작성한 글·댓글은 남고, 기존 토큰과 재로그인은 막힌다. */
    @Transactional
    public void withdraw(Long userId, String password, HttpServletResponse res) {
        MemberRow user = activeUser(userId);
        checkPassword(user, password, "비밀번호가 올바르지 않습니다.");
        memberMapper.withdraw(userId);
        authCookies.clear(res);
    }

    // ---- 알레르기 ----

    @Transactional(readOnly = true)
    public List<AllergenRow> allergens() {
        return memberMapper.findAllAllergens();
    }

    @Transactional(readOnly = true)
    public MyAllergensResponse myAllergens(Long userId) {
        MemberRow user = activeUser(userId);
        return new MyAllergensResponse(user.isAllergyConfigured(), memberMapper.findAllergenIdsByUser(userId));
    }

    /** 통째로 바꾼다. 빈 배열이면 전체 해제지만 '설정함'(configured=true)으로 남는다. */
    @Transactional
    public MyAllergensResponse replaceMyAllergens(Long userId, List<Long> ids) {
        activeUser(userId);
        Set<Long> allergenIds = validAllergenIds(ids);
        memberMapper.deleteUserAllergens(userId);
        if (!allergenIds.isEmpty()) {
            memberMapper.insertUserAllergens(userId, allergenIds);
        }
        memberMapper.updateAllergyConfigured(userId, true);
        return new MyAllergensResponse(true, memberMapper.findAllergenIdsByUser(userId));
    }

    // ---- 내부 ----

    private MemberRow activeUser(Long userId) {
        MemberRow user = memberMapper.findById(userId);
        if (user == null || !user.isActive()) {
            throw new BusinessException(ErrorCode.UNAUTHENTICATED);
        }
        return user;
    }

    private void checkPassword(MemberRow user, String raw, String message) {
        if (raw == null || !passwordEncoder.matches(raw, user.getPasswordHash())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, message);
        }
    }

    /** 중복 제거 후, 하나라도 없는 ID가 있으면 400. null → 빈 집합. */
    private Set<Long> validAllergenIds(List<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return Set.of();
        }
        Set<Long> unique = new LinkedHashSet<>(ids.stream().filter(Objects::nonNull).toList());
        if (unique.size() != ids.size() || memberMapper.countAllergens(unique) != unique.size()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "지원하지 않는 알레르기 항목이 있습니다.");
        }
        return unique;
    }
}
