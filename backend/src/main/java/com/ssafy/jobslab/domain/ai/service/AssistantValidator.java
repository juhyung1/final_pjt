package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import tools.jackson.databind.ObjectMapper;

/** 근거 id는 서버 입력에 포함된 것만 허용하고 링크·원문은 서버가 조립한다. 의미 일치까지 보장하지는 않는다. */
final class AssistantValidator {
    private AssistantValidator() { }

    static ValidationResult validate(ObjectMapper json, String raw, AssistantPrompt.Input input) {
        try {
            var root = json.readTree(raw);
            String status = root.path("status").asString();
            var claims = root.path("claims");
            if (!Set.of("ANSWERED", "OUT_OF_SCOPE", "INSUFFICIENT_EVIDENCE").contains(status) || !claims.isArray()) {
                return ValidationResult.fail("ASSISTANT_INVALID_FORMAT");
            }
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("status", status);
            result.put("question", input.question()); // 성공 뒤 같은 키의 다른 질문을 구분한다.
            result.put("promptVersion", AssistantPrompt.VERSION);
            if (!"ANSWERED".equals(status)) {
                if (!claims.isEmpty()) return ValidationResult.fail("ASSISTANT_INVALID_REFUSAL");
                result.put("text", "OUT_OF_SCOPE".equals(status)
                        ? "서비스 이용법과 직무 정보에 관한 질문만 답할 수 있어요. 개인 기록이나 채용 가능성은 판단하지 않아요."
                        : "현재 공개 자료로는 답할 근거가 부족해요. 직무 이름이나 궁금한 내용을 더 구체적으로 적어 주세요.");
                result.put("sources", List.of());
                return new ValidationResult(result, null);
            }
            if (claims.isEmpty() || claims.size() > 5) return ValidationResult.fail("ASSISTANT_INVALID_CLAIMS");
            List<String> texts = new ArrayList<>();
            Set<String> ids = new LinkedHashSet<>();
            List<Map<String, Object>> savedClaims = new ArrayList<>();
            for (var claim : claims) {
                var textNode = claim.path("text");
                String text = textNode.asString();
                var refs = claim.path("evidenceIds");
                if (!textNode.isString() || text.isBlank() || text.length() > 500 || text.contains("://")
                        || !refs.isArray() || refs.isEmpty() || refs.size() > 3) {
                    return ValidationResult.fail("ASSISTANT_INVALID_CLAIMS");
                }
                List<String> claimIds = new ArrayList<>();
                for (var ref : refs) {
                    if (!ref.isString() || !input.sources().containsKey(ref.asString())) {
                        return ValidationResult.fail("EVIDENCE_NOT_IN_INPUT");
                    }
                    ids.add(ref.asString());
                    claimIds.add(ref.asString());
                }
                String citedText = String.join(" ", claimIds.stream().map(id -> input.sources().get(id).text()).toList());
                if (NumericClaims.hasUnsupportedNumber(text, NumericClaims.numbersIn(citedText))) {
                    return ValidationResult.fail("NUMBER_NOT_IN_INPUT");
                }
                texts.add(text);
                savedClaims.add(Map.of("text", text, "evidenceIds", claimIds));
            }
            result.put("text", String.join("\n\n", texts));
            result.put("claims", savedClaims);
            result.put("sources", ids.stream().map(input.sources()::get).toList());
            return new ValidationResult(result, null);
        } catch (RuntimeException e) {
            return ValidationResult.fail("ASSISTANT_INVALID_JSON");
        }
    }
}
