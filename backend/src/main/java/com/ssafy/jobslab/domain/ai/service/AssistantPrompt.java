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

/**
 * 공개 직무 자료와 서버가 작성한 이용 안내만 사용한다. AI 입력에는 개인 기록과 지난 대화 글을 넣지 않는다.
 * 이어 묻는 질문이면 서버가 앞 질문에서 고른 조건(기술·회사·직무·경력 이름)만 덧붙인다(AssistantConditions).
 */
@Component
public class AssistantPrompt {

    /** 평가 실험실의 grounded-v3 프롬프트(experiments/assistant_eval/prompts.json)와 같은 문장이다. */
    public static final String VERSION = "assistant-v2";
    static final int MAX_QUESTION = 500;
    /** 조건을 이어받으려고 보는 앞 질문 수. */
    static final int MAX_PREVIOUS = 3;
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
        return build(question, List.of());
    }

    /** previous 는 같은 대화에서 본인이 한 앞 질문(오래된 것부터). 글은 AI 입력에 넣지 않는다. */
    Input build(String question, List<String> previous) {
        String normalized = normalize(question);
        Map<String, Source> sources = new LinkedHashMap<>();
        for (Source source : guides(properties.dailyLimit())) sources.put(source.id(), source);
        // 현재 서비스의 공개 직무 목록. 범위를 제한해 질문 길이와 무관하게 입력이 무한히 커지지 않는다.
        var publicRoles = roles.findJobRoles(null).stream().limit(8).toList();
        var conditions = postings.conditions(previous, normalized, publicRoles);
        var named = conditions.roles();
        // 공고 질문(기술·회사·직무별 공고 수)은 기술 사전과 SQL 로 센 값을 근거로 먼저 넣는다. 같은 id 는 먼저 들어간 것이 남는다.
        var posting = postings.search(conditions);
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
        String input = json.writeValueAsString(Map.of("question", asked(normalized, conditions), "sources", new ArrayList<>(sources.values())));
        return new Input(normalized, input, sources);
    }

    /** AI 에 보내는 질문 글. 이어받은 조건이 있으면 질문 뒤에 덧붙인다. */
    static String asked(String question, AssistantConditions conditions) {
        return conditions.describe().map(c -> question + " (앞 질문에 이어 묻는 조건: " + c + ")").orElse(question);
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
                new Source("GUIDE-RECORD", "경험 기록 안내", "경험 기록에서 날짜·종류·한 일과 역량 태그를 저장하고, 같은 화면의 1분 체크아웃에 다시 하고 싶은 정도와 몰입도를 함께 남긴다. 체크아웃이 없는 예전 기록에는 기록 상세에서 추가할 수 있다.", "/experiences"),
                new Source("GUIDE-ANALYSIS", "직무 분석 안내", "직무 분석에서 기간을 고르고 분석하면 경험·선호 점수와 근거를 본다. 점수는 AI가 아니라 서버가 정해진 규칙으로 계산한다. AI 브리핑은 점수를 설명할 뿐 바꾸지 않는다.", "/analysis"),
                new Source("GUIDE-EXPERIMENT", "실험 안내", "실험실에서 직무별 AI 제안을 받거나 직접 실험을 작성한다. 실험을 시작한 뒤 회고를 저장하면 완료되며 전후 분석을 비교한다.", "/experiments"),
                new Source("GUIDE-POSTING", "공고·자소서 안내", "채용 공고에서 상세·요구 역량을 보고 관심 공고로 저장한다. 공고 도우미와 자소서 초안·첨삭은 AI 기능이다. 평가용 공고의 AI 기능은 제한된다.", "/postings"),
                new Source("GUIDE-LIMIT", "AI 이용 한도", "로그인한 회원은 하루 AI 작업 " + dailyLimit + "회 한도를 공유한다. 운영자 계정은 한도가 없다. 같은 요청 키의 재조회는 새 작업을 만들지 않는다. 실패해도 규칙 점수와 근거는 볼 수 있다.", "/analysis"),
                new Source("GUIDE-JOBS", "직무 정보 안내", "직무 비교 화면과 직무 상세에서 하는 일·역량·기준선 정보를 본다. 챗봇은 공개 자료로 이용법과 직무 정보를 안내하며 개인 기록·분석을 조회하지 않는다.", "/jobs"),
                new Source("GUIDE-TEAM", "팀 안내", "팀을 만들면 초대 코드가 생기고, 코드를 받은 사람이 합류한다. 팀원과 경험 기록을 공유하고 피드백을 주고받는다.", "/team"),
                new Source("GUIDE-SHARE", "공유 링크 안내", "직무 분석의 '멘토에게 공유'로 읽기 전용 링크를 만든다. 기간은 1일, 7일, 30일 중에서 고른다. 만든 링크는 공유 관리 화면에서 회수하거나 다시 만든다.", "/shares"),
                new Source("GUIDE-SCRAP", "관심 공고 안내", "공고를 관심 공고로 저장하면 모아 보고 공고마다 메모를 남긴다. 지원 상태는 지원 관리에서 바꾼다. 마감이 지나지 않은 공고를 저장하면 마감일이 지원 관리의 일정에 자동으로 들어간다.", "/scraps"),
                new Source("GUIDE-PROGRESS", "진행 기록 안내", "진행 기록의 '활동 기록'에서 날짜별로 남긴 경험 기록 건수를, '하고 싶은 일'에서 체크아웃에 남긴 다시 하고 싶은 정도의 평균이 어떻게 변했는지 본다.", "/analysis/progress"),
                new Source("GUIDE-COMPARE", "직무 비교 안내", "두 직무가 어떻게 다른지 비교하려면 직무 비교 화면에서 직무 두 개를 고르고 '직무 비교' 버튼을 누른다. 하는 일·역량·공고 기준으로 나란히 본다. 로그인이 필요한 AI 기능이다.", "/jobs"),
                new Source("GUIDE-CHALLENGE", "챌린지 안내", "챌린지를 골라 참여하고 인증을 남기며 달성도를 본다. 인증에는 챌린지 기간 안의 체크아웃이나 완료한 실험을 쓴다.", "/experiments/challenges"),
                new Source("GUIDE-COMMUNITY", "커뮤니티 안내", "커뮤니티에서 글을 쓰고 댓글과 답글을 단다. 다른 회원의 부적절한 글이나 댓글은 그 글·댓글에 있는 신고 버튼으로 신고한다.", "/community"),
                new Source("GUIDE-SCHEDULE", "지원 관리 안내", "지원 관리에서 공고별 지원 현황(상태·메모)과 마감·면접 같은 내 일정을 함께 본다. 상태는 목록에서 바로 바꾼다. 일정 추가로 직접 더하고 고치거나 지울 수 있다.", "/schedules"),
                new Source("GUIDE-NOTIFICATION", "알림 안내", "알림에서 AI 작업 완료, 댓글, 팀 피드백, 마감 같은 새 소식을 모아 본다.", "/notifications"),
                new Source("GUIDE-ACCOUNT", "비밀번호 변경 안내", "설정의 '비밀번호'에서 현재 비밀번호를 확인하고 새 비밀번호로 바꾼다. 구글로 가입한 회원에게는 비밀번호 변경이 보이지 않는다.", "/settings"),
                new Source("GUIDE-ONBOARDING", "온보딩 안내", "처음에 나온 화면 사용법 안내는 설정의 '계정 관리'에 있는 '온보딩 다시 보기'로 다시 볼 수 있다.", "/settings"),
                new Source("GUIDE-GITHUB", "GitHub 연결 안내", "GitHub 계정 하나는 회원 한 명에게만 연결된다. 이미 다른 회원에게 연결됐다고 나오면 예전 계정에서 연결을 해제한 뒤 다시 연결한다.", "/github"));
    }
}
