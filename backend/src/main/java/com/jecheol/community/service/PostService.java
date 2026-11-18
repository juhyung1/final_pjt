package com.jecheol.community.service;

import com.jecheol.challenge.dto.ChallengeRow;
import com.jecheol.challenge.dto.ChallengeStatus;
import com.jecheol.challenge.mapper.ChallengeMapper;
import com.jecheol.community.dto.PostCategory;
import com.jecheol.community.dto.PostCreateRequest;
import com.jecheol.community.dto.PostDetail;
import com.jecheol.community.dto.PostDetailRow;
import com.jecheol.community.dto.PostSummary;
import com.jecheol.community.dto.PostSummaryRow;
import com.jecheol.community.dto.PostUpdateRequest;
import com.jecheol.community.dto.PostWrite;
import com.jecheol.community.mapper.PostMapper;
import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/**
 * 게시글 (docs/api-contract.md 8장).
 * 챌린지 인증 후기: 진행 중인 챌린지 + 참여자만 연결 가능, category는 REVIEW로 강제.
 * 수정은 작성자만, 삭제는 작성자 또는 운영자.
 */
@Service
@Transactional
public class PostService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final PostMapper postMapper;
    private final ChallengeMapper challengeMapper;

    public PostService(PostMapper postMapper, ChallengeMapper challengeMapper) {
        this.postMapper = postMapper;
        this.challengeMapper = challengeMapper;
    }

    @Transactional(readOnly = true)
    public PageResponse<PostSummary> list(PostCategory category, Long authorId, int page, int size) {
        long total = postMapper.count(category, authorId);
        List<PostSummary> items = postMapper.findPage(category, authorId, (page - 1) * size, size).stream()
                .map(PostSummaryRow::toSummary).toList();
        return PageResponse.of(items, page, size, total);
    }

    @Transactional(readOnly = true)
    public PostDetail get(Long postId, LoginUser me) {
        return find(postId).toDetail(me == null ? null : me.userId());
    }

    public PostDetail create(PostCreateRequest req, LoginUser me) {
        PostCategory category = req.category();
        if (req.challengeId() != null) {
            checkChallengeLink(req.challengeId(), me.userId());
            category = PostCategory.REVIEW;
        }
        PostWrite w = new PostWrite();
        w.setUserId(me.userId());
        w.setChallengeId(req.challengeId());
        w.setCategory(category.name());
        w.setTitle(req.title().strip());
        w.setContent(req.content().strip());
        postMapper.insert(w);
        return get(w.getPostId(), me);
    }

    public PostDetail update(Long postId, PostUpdateRequest req, LoginUser me) {
        Long authorId = authorOf(postId);
        if (!authorId.equals(me.userId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "작성자만 수정할 수 있습니다.");
        }
        postMapper.update(postId, strip(req.title()), strip(req.content()));
        return get(postId, me);
    }

    public void delete(Long postId, LoginUser me) {
        Long authorId = authorOf(postId);
        if (!authorId.equals(me.userId()) && !me.isAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "작성자만 삭제할 수 있습니다.");
        }
        postMapper.delete(postId);
    }

    /** 댓글 서비스에서 게시글 존재 확인용 */
    @Transactional(readOnly = true)
    public void requireExists(Long postId) {
        authorOf(postId);
    }

    // ---- 내부 ----

    private void checkChallengeLink(Long challengeId, Long userId) {
        ChallengeRow c = challengeMapper.findById(challengeId, null);
        if (c == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "없는 챌린지입니다.");
        }
        LocalDate today = LocalDate.now(KST);
        if (ChallengeStatus.of(c.getStartDate(), c.getEndDate(), today) != ChallengeStatus.ONGOING) {
            throw new BusinessException(ErrorCode.CHALLENGE_NOT_ACTIVE);
        }
        if (challengeMapper.findJoinedAt(challengeId, userId) == null) {
            throw new BusinessException(ErrorCode.NOT_PARTICIPANT);
        }
    }

    private PostDetailRow find(Long postId) {
        PostDetailRow row = postMapper.findById(postId);
        if (row == null) {
            throw notFound();
        }
        return row;
    }

    private Long authorOf(Long postId) {
        Long authorId = postMapper.findAuthorId(postId);
        if (authorId == null) {
            throw notFound();
        }
        return authorId;
    }

    private static String strip(String s) {
        return s == null ? null : s.strip();
    }

    private static BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, "게시글을 찾을 수 없습니다.");
    }
}
