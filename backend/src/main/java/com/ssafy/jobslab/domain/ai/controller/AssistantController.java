package com.ssafy.jobslab.domain.ai.controller;

import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.AssistantHistoryResponse;
import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.domain.ai.service.AssistantPrompt;
import com.ssafy.jobslab.global.auth.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;

/** 회원 전용. 키 값은 노출하지 않고 운영자가 켠 기능인지 여부만 제공한다. */
@RestController
public class AssistantController {
    private final AssistantPrompt prompt;
    private final AiJobService aiJobService;
    private final CurrentUser currentUser;
    public AssistantController(AssistantPrompt prompt, AiJobService aiJobService, CurrentUser currentUser) {
        this.prompt = prompt;
        this.aiJobService = aiJobService;
        this.currentUser = currentUser;
    }
    @GetMapping("/api/assistant/config")
    public Map<String, Object> config() {
        return Map.of("enabled", prompt.isEnabled(), "maxQuestionLength", 500);
    }
    @Operation(summary = "챗봇 최근 대화", description = "내가 완료한 챗봇 대화를 최신순으로 준다. size 는 1~20(기본 10), 밖이면 400 INVALID_PAGE. "
            + "beforeId 는 더 오래된 것, afterId 는 더 새로운 것만. latestJobId 는 상태와 상관없는 내 마지막 챗봇 작업 id(없으면 null). AI 를 부르지 않고 하루 한도에 세지 않는다.")
    @GetMapping("/api/assistant/history")
    public AssistantHistoryResponse history(Authentication authentication, @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) Long beforeId, @RequestParam(required = false) Long afterId) {
        return aiJobService.assistantHistory(currentUser.requireId(authentication), size, beforeId, afterId);
    }
}
