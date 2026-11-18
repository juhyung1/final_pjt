package com.jecheol.challenge.service;

import com.jecheol.challenge.dto.ChallengeCreateRequest;
import com.jecheol.challenge.dto.ChallengeResponses;
import com.jecheol.challenge.dto.ChallengeRow;
import com.jecheol.challenge.dto.ChallengeStatus;
import com.jecheol.challenge.dto.ChallengeWrite;
import com.jecheol.challenge.mapper.ChallengeMapper;
import com.jecheol.community.dto.PostSummary;
import com.jecheol.community.dto.PostSummaryRow;
import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

/**
 * 챌린지 운영(목록·상세·등록·삭제)과 참여·달성도 (docs/api-contract.md 7장).
 * 날짜 판단은 모두 한국 날짜 기준.
 */
@Service
@Transactional
public class ChallengeService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final ChallengeMapper challengeMapper;
    private final Clock clock;

    @Autowired
    public ChallengeService(ChallengeMapper challengeMapper) {
        this(challengeMapper, Clock.system(KST));
    }

    /** 테스트에서 날짜 고정용 */
    ChallengeService(ChallengeMapper challengeMapper, Clock clock) {
        this.challengeMapper = challengeMapper;
        this.clock = clock;
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(KST));
    }

    @Transactional(readOnly = true)
    public PageResponse<ChallengeResponses.Summary> list(ChallengeStatus status, int page, int size) {
        LocalDate today = today();
        long total = challengeMapper.count(status, today);
        List<ChallengeResponses.Summary> items = challengeMapper.findPage(status, today, (page - 1) * size, size)
                .stream().map(r -> ChallengeResponses.Summary.of(r, today)).toList();
        return PageResponse.of(items, page, size, total);
    }

    @Transactional(readOnly = true)
    public ChallengeResponses.Detail detail(Long challengeId, LoginUser me) {
        return ChallengeResponses.Detail.of(find(challengeId, me), today());
    }

    public ChallengeResponses.Detail create(ChallengeCreateRequest req, LoginUser admin) {
        if (req.ingredientId() != null && !challengeMapper.ingredientExists(req.ingredientId())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "없는 재료입니다.");
        }
        ChallengeWrite w = new ChallengeWrite();
        w.setTitle(req.title().strip());
        w.setDescription(blankToNull(req.description()));
        w.setIngredientId(req.ingredientId());
        w.setStartDate(req.startDate());
        w.setEndDate(req.endDate());
        w.setTargetCount(req.targetCount());
        w.setImageUrl(blankToNull(req.imageUrl()));
        w.setCreatedBy(admin.userId());
        challengeMapper.insert(w);
        return detail(w.getChallengeId(), admin);
    }

    public void delete(Long challengeId) {
        if (challengeMapper.delete(challengeId) == 0) {
            throw notFound();
        }
    }

    /** 진행 중일 때만 참여. 이미 참여했으면 그대로 200 */
    public ChallengeResponses.Progress join(Long challengeId, LoginUser me) {
        ChallengeRow c = find(challengeId, me);
        if (ChallengeStatus.of(c.getStartDate(), c.getEndDate(), today()) != ChallengeStatus.ONGOING) {
            throw new BusinessException(ErrorCode.CHALLENGE_NOT_ACTIVE);
        }
        challengeMapper.insertMember(challengeId, me.userId());
        return progressOf(c, me);
    }

    @Transactional(readOnly = true)
    public ChallengeResponses.Progress progress(Long challengeId, LoginUser me) {
        return progressOf(find(challengeId, me), me);
    }

    @Transactional(readOnly = true)
    public PageResponse<PostSummary> posts(Long challengeId, int page, int size) {
        find(challengeId, null);
        long total = challengeMapper.countPosts(challengeId);
        List<PostSummary> items = challengeMapper.findPosts(challengeId, (page - 1) * size, size).stream()
                .map(PostSummaryRow::toSummary).toList();
        return PageResponse.of(items, page, size, total);
    }

    // ---- 내부 ----

    private ChallengeRow find(Long challengeId, LoginUser me) {
        ChallengeRow row = challengeMapper.findById(challengeId, me == null ? null : me.userId());
        if (row == null) {
            throw notFound();
        }
        return row;
    }

    private ChallengeResponses.Progress progressOf(ChallengeRow c, LoginUser me) {
        LocalDateTime joinedAt = challengeMapper.findJoinedAt(c.getChallengeId(), me.userId());
        if (joinedAt == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "참여하지 않은 챌린지입니다.");
        }
        int current = challengeMapper.countCertifiedDays(c.getChallengeId(), me.userId(), joinedAt,
                c.getStartDate(), c.getEndDate());
        return new ChallengeResponses.Progress(c.getChallengeId(), joinedAt, current, c.getTargetCount(),
                current >= c.getTargetCount());
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    private static BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, "챌린지를 찾을 수 없습니다.");
    }
}
