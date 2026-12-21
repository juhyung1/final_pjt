package com.ssafy.jobslab.domain.ai.service;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper;
import com.ssafy.jobslab.domain.job.mapper.JobRoleMapper;
import com.ssafy.jobslab.global.client.ai.AiProperties;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.ObjectMapper;

/** 공개 직무 자료와 서버가 작성한 이용 안내만 사용한다. 개인 기록·대화 이력은 조회하지 않는다. */
@Component
public class AssistantPrompt {

    /** 평가 실험실의 grounded-v3 프롬프트(experiments/assistant_eval/prompts.json)와 같은 문장이다. */
    public static final String VERSION = "assistant-v2";
    static final int MAX_QUESTION = 500;
    static final String RESOURCE = "ai/assistant-prompt-v2.txt";
    public static final String SYSTEM = load();

    private static String load() {
        try (InputStream in = new ClassPathResource(RESOURCE).getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).strip();
        } catch (IOException e) {
            throw new UncheckedIOException("도우미 프롬프트를 읽지 못했다: " + RESOURCE, e);
        }
    }

    public record Source(String id, String label, String text, String to) { }
    record Input(String question, String inputJson, Map<String, Source> sources) { }

    private final JobRoleMapper roles;
    private final JobCompareMapper evidence;
    private final AssistantPostingSearch postings;
    private final ObjectMapper json;
    private final AssistantSettingService settings;
    private final AiProperties properties;

    public AssistantPrompt(JobRoleMapper roles, JobCompareMapper evidence, AssistantPostingSearch postings, ObjectMapper json,
            AssistantSettingService settings, AiProperties properties) {
        this.roles = roles;
        this.evidence = evidence;
        this.postings = postings;
        this.json = json;
        this.settings = settings;
        this.properties = properties;
    }

    /** 준비 게이트: 운영자 스위치 ON + AI 키 설정 + 환경 차단막 해제일 때만 연다(AssistantSettingService). 요청마다 읽는다. */
    public boolean isEnabled() { return settings.isEnabled(); }

    static String normalize(String question) {
        if (question == null || question.isBlank() || question.length() > MAX_QUESTION) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "ASSISTANT_QUESTION_INVALID", "질문을 1~500자로 적어 주세요.");
        }
        return question.strip();
    }

    Input build(String question) {
        String normalized = normalize(question);
        Map<String, Source> sources = new LinkedHashMap<>();
        for (Source source : guides(properties.dailyLimit())) sources.put(source.id(), source);
        // 현재 서비스의 공개 직무 목록. 범위를 제한해 질문 길이와 무관하게 입력이 무한히 커지지 않는다.
        var publicRoles = roles.findJobRoles(null).stream().limit(8).toList();
        var named = publicRoles.stream().filter(r -> normalized.replace(" ", "").contains(r.name().replace(" ", ""))).toList();
        // 공고 질문(기술·회사·직무별 공고 수)은 기술 사전과 SQL 로 센 값을 근거로 먼저 넣는다. 같은 id 는 먼저 들어간 것이 남는다.
        var posting = postings.search(normalized, named);
        for (Source source : posting.sources()) put(sources, new Source(source.id(), source.label(), cut(source.text()), source.to()));
        // 직무를 말하지 않아도 기술·회사를 찾았으면 기본 직무 묶음을 넣지 않는다(입력을 질문에 맞춰 좁힌다).
        var selected = named.isEmpty() && !posting.focused() ? publicRoles : named;
        for (var role : selected) {
            String link = "/jobs/" + role.id();
            put(sources, new Source("ROLE-" + role.id(), role.name(), cut(role.description()), link));
            for (var row : evidence.findNcsUnits(role.id(), 3)) {
                put(sources, new Source("NCS-" + row.id(), role.name() + " · " + row.unitName(), cut(row.definition()), link));
            }
            for (var row : evidence.findBaselines(role.id(), 3)) {
                put(sources, new Source("BASE-" + row.id(), role.name() + " · " + row.unitName(), cut(row.elementName()), link));
            }
            // 승인·수정 완료된 요구만, 평가 공고 제외. 기존 D4 쿼리의 공개 자료 정책을 재사용한다.
            for (var row : evidence.findRequirements(role.id(), 3)) {
                put(sources, new Source("REQ-" + row.id(), role.name() + " · " + row.skillName(), cut(row.quote()), "/postings/" + row.postingId()));
            }
        }
        String input = json.writeValueAsString(Map.of("question", normalized, "sources", new ArrayList<>(sources.values())));
        return new Input(normalized, input, sources);
    }

    private static void put(Map<String, Source> sources, Source source) {
        if (!source.text().isBlank()) sources.putIfAbsent(source.id(), source);
    }

    private static String cut(String text) {
        if (text == null) return "";
        return text.substring(0, Math.min(300, text.length()));
    }

    /** 일일 한도는 AiJobService 와 같은 AiProperties.dailyLimit() 에서 가져와 안내와 실제 한도가 어긋나지 않게 한다. */
    static List<Source> guides(int dailyLimit) {
        return List.of(
                new Source("GUIDE-RECORD", "경험 기록 안내", "경험 기록에서 날짜·종류·한 일과 역량 태그를 저장한다. 저장한 경험에 1분 체크인으로 선호를 남길 수 있다.", "/experiences"),
                new Source("GUIDE-ANALYSIS", "직무 분석 안내", "직무 분석에서 기간을 고르고 분석하면 경험·선호 점수와 근거를 본다. 점수는 서버가 계산하며 AI 브리핑은 점수를 바꾸지 않는다.", "/analysis"),
                new Source("GUIDE-EXPERIMENT", "실험 안내", "실험실에서 직무별 AI 제안을 받거나 직접 실험을 작성한다. 실험을 시작한 뒤 회고를 저장하면 완료되며 전후 분석을 비교한다.", "/experiments"),
                new Source("GUIDE-POSTING", "공고·자소서 안내", "채용 공고에서 상세·요구 역량을 보고 관심 공고로 저장한다. 공고 도우미와 자소서 초안·첨삭은 AI 기능이다. 평가용 공고의 AI 기능은 제한된다.", "/postings"),
                new Source("GUIDE-LIMIT", "AI 이용 한도", "로그인한 회원은 하루 AI 작업 " + dailyLimit + "회 한도를 공유한다. 운영자 공고 추출은 제외한다. 같은 요청 키의 재조회는 새 작업을 만들지 않는다. 실패해도 규칙 점수와 근거는 볼 수 있다.", "/analysis"),
                new Source("GUIDE-JOBS", "직무 정보 안내", "직무 목록과 상세에서 하는 일·역량·기준선 정보를 본다. 챗봇은 공개 자료로 이용법과 직무 정보를 안내하며 개인 기록·분석을 조회하지 않는다.", "/jobs"));
    }
}
