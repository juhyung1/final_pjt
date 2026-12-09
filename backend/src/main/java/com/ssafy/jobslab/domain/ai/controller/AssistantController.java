package com.ssafy.jobslab.domain.ai.controller;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import com.ssafy.jobslab.domain.ai.service.AssistantPrompt;

/** 회원 전용. 키 값은 노출하지 않고 운영자가 켠 기능인지 여부만 제공한다. */
@RestController
public class AssistantController {
    private final AssistantPrompt prompt;
    public AssistantController(AssistantPrompt prompt) { this.prompt = prompt; }
    @GetMapping("/api/assistant/config")
    public Map<String, Object> config() {
        return Map.of("enabled", prompt.isEnabled(), "maxQuestionLength", 500);
    }
}
