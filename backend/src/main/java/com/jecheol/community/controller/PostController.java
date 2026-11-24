package com.jecheol.community.controller;

import com.jecheol.community.dto.CommentRequest;
import com.jecheol.community.dto.CommentResponse;
import com.jecheol.community.dto.PostCategory;
import com.jecheol.community.dto.PostCreateRequest;
import com.jecheol.community.dto.PostDetail;
import com.jecheol.community.dto.PostSummary;
import com.jecheol.community.dto.PostUpdateRequest;
import com.jecheol.community.service.CommentService;
import com.jecheol.community.service.PostService;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 게시글·게시글의 댓글 (docs/api-contract.md 8장). 조회 공개, 쓰기는 로그인 */
@RestController
@RequestMapping("/api/posts")
public class PostController {

    private final PostService postService;
    private final CommentService commentService;

    public PostController(PostService postService, CommentService commentService) {
        this.postService = postService;
        this.commentService = commentService;
    }

    @GetMapping
    public PageResponse<PostSummary> list(
            @RequestParam(required = false) PostCategory category,
            @RequestParam(required = false) Long authorId,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size) {
        return postService.list(category, authorId, page, size);
    }

    @GetMapping("/{id}")
    public PostDetail get(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        return postService.get(id, me);
    }

    @PostMapping
    public ResponseEntity<PostDetail> create(@Valid @RequestBody PostCreateRequest req,
                                             @AuthenticationPrincipal LoginUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(postService.create(req, me));
    }

    @PatchMapping("/{id}")
    public PostDetail update(@PathVariable Long id, @Valid @RequestBody PostUpdateRequest req,
                             @AuthenticationPrincipal LoginUser me) {
        return postService.update(id, req, me);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        postService.delete(id, me);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/comments")
    public PageResponse<CommentResponse> comments(
            @PathVariable Long id,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size,
            @AuthenticationPrincipal LoginUser me) {
        return commentService.list(id, page, size, me);
    }

    @PostMapping("/{id}/comments")
    public ResponseEntity<CommentResponse> createComment(@PathVariable Long id, @Valid @RequestBody CommentRequest req,
                                                         @AuthenticationPrincipal LoginUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(commentService.create(id, req.content(), me));
    }
}
