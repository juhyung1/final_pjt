package com.jecheol.community.controller;

import com.jecheol.community.dto.CommentRequest;
import com.jecheol.community.dto.CommentResponse;
import com.jecheol.community.service.CommentService;
import com.jecheol.global.security.LoginUser;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 댓글 수정·삭제 (docs/api-contract.md 8장) */
@RestController
@RequestMapping("/api/comments")
public class CommentController {

    private final CommentService commentService;

    public CommentController(CommentService commentService) {
        this.commentService = commentService;
    }

    @PatchMapping("/{id}")
    public CommentResponse update(@PathVariable Long id, @Valid @RequestBody CommentRequest req,
                                  @AuthenticationPrincipal LoginUser me) {
        return commentService.update(id, req.content(), me);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        commentService.delete(id, me);
        return ResponseEntity.noContent().build();
    }
}
