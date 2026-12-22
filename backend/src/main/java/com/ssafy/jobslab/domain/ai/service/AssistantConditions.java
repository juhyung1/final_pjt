package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper.SkillTermRow;
import com.ssafy.jobslab.domain.ai.service.AssistantPostingSearch.Flat;
import com.ssafy.jobslab.domain.ai.service.AssistantPostingSearch.SkillHit;
import com.ssafy.jobslab.domain.job.dto.JobRoleRow;

/**
 * 챗봇 질문에서 읽은 조건(기술·회사·직무·경력)과, 이어 묻는 질문이 앞 질문에서 이어받은 조건.
 * <p>앞 질문의 글은 AI 에 넘기지 않는다. 서버가 사전에 있는 이름만 골라 조건으로 이어받는다("Kafka 공고 몇 개야?" → "신입은?").
 * <ul>
 * <li>이어 묻는 질문: 조건 이름과 이어 가는 말({@link #LINKING_WORDS})만 있거나, 앞 답을 가리키는 말({@link #POINTERS})이 있는 질문.
 * 그 밖의 말이 하나라도 있으면 새 질문으로 보고 앞 조건을 잊는다. 애매하면 이어받지 않는다.</li>
 * <li>같은 종류의 조건은 나중 말을 따른다.</li>
 * <li>회사는 기술·직무와 함께 세지 않으므로(AssistantPostingSearch) 섞어서 이어받지 않는다.</li>
 * </ul>
 * posting 은 공고를 묻는 대화인지, carried 는 조건이 있는 앞 질문에 이어 물은 것인지다.
 */
record AssistantConditions(List<SkillHit> skills, String company, List<JobRoleRow> roles, String career, boolean posting,
		boolean carried) {

	/** 조건을 찾는 데 쓰는 이름들. 질문 하나를 처리하는 동안 한 번만 읽는다. */
	record Dictionary(List<SkillTermRow> terms, List<String> companies, List<JobRoleRow> roles) {
	}

	private static final AssistantConditions NONE = new AssistantConditions(List.of(), null, List.of(), null, false, false);

	/** 앞 답을 가리키는 말. 단어 앞에서 시작할 때만 본다. */
	private static final List<String> POINTERS = List.of("그중", "그가운데", "이중에", "거기", "그공고", "그회사", "그기술", "그직무");
	/** 합격 가능성은 답하지 않는다. 앞 조건을 붙이면 AI 가 거절 대신 공고 수를 늘어놓아(12-22 평가) 이어받지 않는다. */
	private static final List<String> CHANCE_WORDS = List.of("붙을", "합격", "뽑힐");
	/** 이 말과 조건이 함께 있으면 그 질문만으로 뜻이 통하므로 앞 조건을 붙이지 않는다("React 공고 몇 개야?"). */
	private static final List<String> COMPLETE_WORDS = List.of("공고", "채용", "회사", "기업");
	/** 조건의 뜻을 묻는 말. 조건과 함께 있으면 공고가 아니라 설명을 묻는 것이라 앞 조건을 붙이지 않는다("백엔드가 뭐야?"). */
	private static final List<String> MEANING_WORDS = List.of("뭐", "무엇");
	private static final List<String> CAREER_WORDS = List.of("신입", "경력자", "경력직", "경력");
	/** 직무 설명을 이어서 묻는 말. 조건 없이 이 말만 있으면 앞 질문의 직무만 이어받는다("필요한 역량은 뭐야?"). */
	private static final List<String> ROLE_DETAIL_WORDS = List.of("역량", "기술", "능력", "하는일", "무슨일", "어떤일", "업무");
	/** 조건 이름을 빼고 남아도 되는 말(공백 없는 소문자). 이 말로 다 덮이면 이어 묻는 질문이다. */
	private static final List<String> LINKING_WORDS = List.of(
			"은", "는", "이", "가", "을", "를", "도", "만", "의", "에", "로", "으로", "랑", "하고", "와", "과", "인", "중", "중에", "중에서", "중에는", "에서", "에서는", "쪽",
			"요", "야", "이야", "예요", "이에요", "인가요", "인데", "면", "이면", "라면", "이라면", "거", "건", "거야", "있는", "있어", "있나", "있을까", "돼", "되나", "될까", "해", "해줘",
			"어때", "뭐", "뭐야", "무엇", "얼마나", "알려", "보여", "찾아", "말해", "줘", "주세요", "궁금해",
			"그럼", "그러면", "그리고", "그런데", "근데", "또", "혹시", "지금", "현재", "요즘", "더",
			"공고", "채용", "회사", "기업", "직무", "개발자", "포지션", "자리", "필요한", "요구하는", "요구해", "쓰는", "써", "뽑는", "뽑아", "지원할수", "지원가능한",
			"몇개", "몇건", "몇곳", "개", "수", "개수", "전부", "모두", "필수", "우대", "많아", "많이");

	/** previous(오래된 것부터)를 차례로 읽어 이번 질문의 조건을 정한다. 앞 질문이 없으면 이번 질문의 조건 그대로다. */
	static AssistantConditions resolve(List<String> previous, String question, Dictionary names) {
		AssistantConditions state = NONE;
		for (String earlier : previous) {
			state = state.next(earlier, names);
		}
		return state.next(question, names);
	}

	private AssistantConditions next(String question, Dictionary names) {
		AssistantConditions own = read(question, names);
		Flat flat = Flat.of(question);
		boolean points = POINTERS.stream().anyMatch(flat::startsWord) && CHANCE_WORDS.stream().noneMatch(flat.text::contains);
		String rest = withoutNames(flat.text, own, names);
		boolean linked = coveredBy(rest, LINKING_WORDS);
		if (own.isEmpty() && !points && !linked && coveredBy(rest, with(ROLE_DETAIL_WORDS, LINKING_WORDS))) {
			return new AssistantConditions(List.of(), null, roles, null, false, !roles.isEmpty());
		}
		boolean complete = own.hasSubject() && COMPLETE_WORDS.stream().anyMatch(flat.text::contains)
				|| !own.isEmpty() && MEANING_WORDS.stream().anyMatch(flat.text::contains);
		return points || linked && !complete ? own.over(this, mentionsCareer(flat.text)) : own;
	}

	private static AssistantConditions read(String question, Dictionary names) {
		String compact = question.replace(" ", "");
		List<JobRoleRow> roles = names.roles().stream().filter(r -> compact.contains(r.name().replace(" ", ""))).toList();
		return new AssistantConditions(
				AssistantPostingSearch.matchSkills(question, names.terms(), roles.stream().map(JobRoleRow::name).toList()),
				AssistantPostingSearch.matchCompany(question, names.companies()), roles, AssistantPostingSearch.matchCareer(question),
				AssistantPostingSearch.mentionsPosting(question), false);
	}

	/** 이번 질문의 조건을 우선하고 말하지 않은 종류만 앞에서 가져온다. */
	private AssistantConditions over(AssistantConditions before, boolean saysCareer) {
		List<SkillHit> nextSkills = skills.isEmpty() && company == null ? before.skills : skills;
		List<JobRoleRow> nextRoles = roles.isEmpty() && company == null ? before.roles : roles;
		String nextCompany = company == null && skills.isEmpty() && roles.isEmpty() ? before.company : company;
		String nextCareer = saysCareer ? career : before.career;
		return new AssistantConditions(nextSkills, nextCompany, nextRoles, nextCareer, posting || before.posting,
				before.posting || !before.isEmpty());
	}

	/**
	 * 이어받은 질문을 AI 에 보낼 때 덧붙이는 조건. 근거 글과 같은 말을 쓰고 서버 사전의 이름만 들어간다.
	 * 이어 물은 것이 아니거나 경력처럼 혼자서는 찾을 수 없는 조건뿐이면 비어 있다.
	 */
	Optional<String> describe() {
		String scope = AssistantPostingSearch.scope(career) + " 중 ";
		String roleNames = roles.stream().limit(AssistantPostingSearch.MAX_ROLES).map(JobRoleRow::name).collect(Collectors.joining("·"));
		if (!carried) {
			return Optional.empty();
		}
		if (!skills.isEmpty()) {
			return Optional.of(scope + (roles.isEmpty() ? "" : roleNames + " 직무에서 ") + "요구 기술이 "
					+ skills.stream().map(SkillHit::name).collect(Collectors.joining(", ")) + "인 공고");
		}
		if (company != null) {
			return Optional.of(scope + company + "의 공고");
		}
		if (roles.isEmpty()) {
			return Optional.empty();
		}
		return Optional.of(posting ? scope + roleNames + " 직무 공고" : roleNames + " 직무");
	}

	private boolean hasSubject() {
		return !skills.isEmpty() || company != null || !roles.isEmpty();
	}

	private boolean isEmpty() {
		return !hasSubject() && career == null;
	}

	private static boolean mentionsCareer(String flat) {
		return careerWords().stream().anyMatch(flat::contains);
	}

	private static List<String> careerWords() {
		return with(with(AssistantPostingSearch.CAREER_ANY, AssistantPostingSearch.CAREER_NONE), CAREER_WORDS);
	}

	/** 찾은 조건의 이름(별칭 포함)을 긴 것부터 지운다. 지운 자리는 공백으로 남겨 앞뒤 글자가 붙지 않게 한다. */
	private static String withoutNames(String flat, AssistantConditions own, Dictionary names) {
		List<String> found = new ArrayList<>(careerWords());
		own.roles.forEach(role -> found.add(role.name()));
		if (own.company != null) {
			found.add(own.company);
		}
		for (SkillHit skill : own.skills) {
			names.terms().stream().filter(row -> row.skillId() == skill.skillId()).forEach(row -> found.add(row.term()));
		}
		String rest = flat;
		for (String name : found.stream().map(Flat::squash).filter(s -> !s.isEmpty())
				.sorted(Comparator.comparingInt(String::length).reversed()).toList()) {
			rest = rest.replace(name, " ");
		}
		return rest;
	}

	/** text 를 words 의 말로 빈틈없이 나눌 수 있는지. 글자가 아닌 것(공백·문장 부호)은 건너뛴다. 길이에 비례하는 시간만 쓴다. */
	private static boolean coveredBy(String text, List<String> words) {
		boolean[] reached = new boolean[text.length() + 1];
		reached[0] = true;
		for (int at = 0; at < text.length(); at++) {
			if (!reached[at]) {
				continue;
			}
			if (!Character.isLetterOrDigit(text.charAt(at))) {
				reached[at + 1] = true;
			}
			for (String word : words) {
				if (text.startsWith(word, at)) {
					reached[at + word.length()] = true;
				}
			}
		}
		return reached[text.length()];
	}

	private static List<String> with(List<String> first, List<String> second) {
		List<String> all = new ArrayList<>(first);
		all.addAll(second);
		return all;
	}
}
