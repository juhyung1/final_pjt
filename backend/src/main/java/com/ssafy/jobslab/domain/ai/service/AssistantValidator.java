package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import tools.jackson.databind.ObjectMapper;

/** 근거 id는 서버 입력에 포함된 것만 허용하고 링크·원문은 서버가 조립한다. 의미 일치까지 보장하지는 않는다. */
final class AssistantValidator {
    private AssistantValidator() { }

    /** 거절할 때 붙일 화면 안내. 위에서부터 질문에 들어 있는 말이 맞는 것을 최대 2개 고른다. */
    private static final Map<String, List<String>> REFUSAL_RULES = refusalRules();
    private static final int MAX_REFUSAL_GUIDES = 2;
    private static final String DEFAULT_GUIDE = "GUIDE-JOBS";

    private static Map<String, List<String>> refusalRules() {
        Map<String, List<String>> rules = new LinkedHashMap<>(); // 넣은 순서가 우선순위다.
        rules.put("GUIDE-ANALYSIS", List.of("점수", "순위", "분석", "내 기록", "내 경험", "적성", "어울리", "맞는 직무"));
        rules.put("GUIDE-POSTING", List.of("공고", "채용", "합격", "붙을", "지원", "연봉", "회사", "자소서", "자기소개서"));
        rules.put("GUIDE-ACCOUNT", List.of("비밀번호", "비번", "계정"));
        rules.put("GUIDE-COMMUNITY", List.of("신고", "댓글", "게시글", "커뮤니티"));
        rules.put("GUIDE-JOBS", List.of("직무", "역량", "자격증"));
        return rules;
    }

    /** AI 가 아니라 서버가 고른다. 입력에 있는 안내만 그대로 돌려준다. */
    static List<AssistantPrompt.Source> refusalGuides(String question, Map<String, AssistantPrompt.Source> sources) {
        List<String> ids = REFUSAL_RULES.entrySet().stream()
                .filter(rule -> rule.getValue().stream().anyMatch(question::contains))
                .map(Map.Entry::getKey)
                .toList();
        if (ids.isEmpty()) ids = List.of(DEFAULT_GUIDE);
        return ids.stream().map(sources::get).filter(Objects::nonNull).limit(MAX_REFUSAL_GUIDES).toList();
    }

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
                result.put("sources", refusalGuides(input.question(), input.sources()));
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
