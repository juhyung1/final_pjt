package com.ssafy.jobslab.domain.ai.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper;
import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper.SkillCountRow;
import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper.SkillTermRow;
import com.ssafy.jobslab.domain.ai.service.AssistantPrompt.Source;
import com.ssafy.jobslab.domain.job.dto.JobRoleRow;

/**
 * 도우미(챗봇)의 공고 질문 처리 (2단계). 벡터·임베딩 없이 기술 사전과 SQL 만 쓴다.
 * <ol>
 * <li>질문에서 기술(최대 2개)·회사(최대 1개)를 찾는다. 이름과 별칭 모두, 대소문자·공백은 가리지 않고 가장 긴 이름을 먼저 잡는다.</li>
 * <li>찾은 것마다 SQL 로 센 값을 근거(source) 글로 만든다. 공고 수는 저장하지 않고 질문받을 때마다 센다. 공고가 계속 늘고 마감되기 때문이다.</li>
 * </ol>
 * 숫자 근거 글에는 기준 날짜와 정확한 수를 적는다. AssistantValidator 가 답변의 숫자가 인용한 근거 글에 있는지 보기 때문에,
 * 날짜도 "2026년 12월 21일"처럼 숫자를 풀어 써서 모델이 어떤 날짜 표기로 답해도 막히지 않게 한다.
 * 공개 자료 규칙(평가용 공고 제외·마감 공고 제외·확정된 요구만)은 AssistantPostingMapper.xml 의 모든 쿼리가 같다.
 */
@Component
public class AssistantPostingSearch {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	static final int MAX_SKILLS = 2;
	/** 직무를 여러 개 말해도 직무별 개수는 이만큼만 넣는다(입력이 커지지 않게). */
	static final int MAX_ROLES = 2;
	static final int EXAMPLES = 3;
	static final int COMPANY_POSTINGS = 3;
	static final int COMPANY_SKILLS = 5;
	/** 공백을 뺀 질문에서 찾는다. "몇 개"는 "몇개". */
	static final List<String> POSTING_WORDS = List.of("공고", "채용", "회사", "몇개", "몇건", "어디");

	/** 질문에서 찾은 기술. */
	record SkillHit(long skillId, String name) {
	}

	/**
	 * 공고 질문 처리 결과. sources 는 도우미 입력에 더할 근거이고, focused 는 기술·회사를 찾아 입력을 거기에 맞췄다는 뜻이다
	 * (직무를 말하지 않았을 때 기본 직무 8개 묶음을 넣지 않는다).
	 */
	record Result(List<Source> sources, boolean focused) {
	}

	private final AssistantPostingMapper mapper;
	private final Clock clock;

	@Autowired
	public AssistantPostingSearch(AssistantPostingMapper mapper) {
		this(mapper, Clock.system(SEOUL));
	}

	/** 테스트에서 오늘 날짜를 고정하려고 Clock 을 받는다. */
	AssistantPostingSearch(AssistantPostingMapper mapper, Clock clock) {
		this.mapper = mapper;
		this.clock = clock;
	}

	/** 질문의 조건을 읽는다. previous 는 같은 대화의 앞 질문(오래된 것부터)이고, 이어 묻는 질문일 때만 그 조건을 이어받는다. */
	AssistantConditions conditions(List<String> previous, String question, List<JobRoleRow> publicRoles) {
		return AssistantConditions.resolve(previous, question,
				new AssistantConditions.Dictionary(mapper.findSkillTerms(), mapper.findPublicCompanies(), publicRoles));
	}

	/** 조건의 직무는 기술 개수를 직무로 좁히는 데 쓴다. */
	Result search(AssistantConditions conditions) {
		LocalDate today = LocalDate.now(clock);
		List<JobRoleRow> namedRoles = conditions.roles();
		List<SkillHit> skills = conditions.skills();
		String company = conditions.company();
		String career = conditions.career();
		List<Source> sources = new ArrayList<>();
		for (SkillHit skill : skills) {
			skillSources(sources, skill, namedRoles, today, career);
		}
		if (company != null) {
			companySources(sources, company, today, career);
		}
		if (skills.isEmpty() && company == null && conditions.posting()) {
			for (JobRoleRow role : namedRoles.stream().limit(MAX_ROLES).toList()) {
				long total = mapper.countRolePostings(role.id(), today, career);
				sources.add(new Source("COUNT-ROLE-" + role.id(), "공고 수 · " + role.name(),
						basis(today) + " " + scope(career) + " 중 " + role.name() + " 직무 공고는 " + total + "건이다.", "/postings"));
			}
		}
		return new Result(sources, !skills.isEmpty() || company != null);
	}

	private void skillSources(List<Source> out, SkillHit skill, List<JobRoleRow> namedRoles, LocalDate today, String career) {
		SkillCountRow all = mapper.countSkillPostings(skill.skillId(), null, today, career);
		out.add(new Source("COUNT-SKILL-" + skill.skillId(), "공고 수 · " + skill.name(),
				countText(today, null, skill.name(), all, career), "/postings"));
		for (JobRoleRow role : namedRoles.stream().limit(MAX_ROLES).toList()) {
			SkillCountRow byRole = mapper.countSkillPostings(skill.skillId(), role.id(), today, career);
			out.add(new Source("COUNT-SKILL-" + skill.skillId() + "-ROLE-" + role.id(),
					"공고 수 · " + skill.name() + " · " + role.name(), countText(today, role.name(), skill.name(), byRole, career), "/postings"));
		}
		if (all.total() > 0) {
			// 직무를 하나만 말했으면 예시도 그 직무로 좁힌다. 여럿이면 전체에서 고른다.
			Long exampleRole = namedRoles.size() == 1 ? namedRoles.get(0).id() : null;
			for (var row : mapper.findSkillExamples(skill.skillId(), exampleRole, today, EXAMPLES, career)) {
				out.add(new Source("REQ-" + row.requirementId(), row.company() + " · " + row.title(),
						"[" + typeLabel(row.requirementType()) + "] " + row.quote(), "/postings/" + row.postingId()));
			}
		}
	}

	private void companySources(List<Source> out, String company, LocalDate today, String career) {
		long total = mapper.countCompanyPostings(company, today, career);
		out.add(new Source("COUNT-COMPANY", "공고 수 · " + company,
				basis(today) + " " + scope(career) + " 중 " + company + "의 공고는 " + total + "건이다.", "/postings"));
		if (total == 0) {
			return;
		}
		for (var row : mapper.findCompanyPostings(company, today, COMPANY_POSTINGS, career)) {
			List<String> names = mapper.findPostingSkillNames(row.postingId(), COMPANY_SKILLS);
			String text = row.title() + ". 직무: " + row.jobRoleName() + ". 마감: "
					+ (row.expiresAt() == null ? "상시 채용" : koreanDate(row.expiresAt())) + "."
					+ (names.isEmpty() ? "" : " 요구 기술: " + String.join(", ", names) + ".");
			out.add(new Source("POST-" + row.postingId(), company + " · " + row.title(), text, "/postings/" + row.postingId()));
		}
	}

	/** 직무(role)가 null 이면 전체. 0건이면 구분 없이 0건만 적는다. */
	static String countText(LocalDate today, String roleName, String skillName, SkillCountRow row) {
		return countText(today, roleName, skillName, row, null);
	}

	static String countText(LocalDate today, String roleName, String skillName, SkillCountRow row, String career) {
		String head = basis(today) + " " + scope(career) + " 중 " + (roleName == null ? "" : roleName + " 직무에서 ")
				+ "요구 기술이 " + skillName + "인 공고는 " + row.total() + "건이다";
		if (row.total() == 0) {
			return head + ".";
		}
		return head + "(필수 " + row.required() + "건, 우대 " + row.preferred() + "건, 기타 " + row.other() + "건).";
	}

	/**
	 * 개수를 센 범위. 경력 조건을 말하지 않았으면 기존 문장 그대로다. "신입"·"경력"을 말했으면 그 조건과 경력 무관 공고만 셌다고 적는다.
	 * 근거 글에 범위를 적어 두어야 모델이 전체 공고 수를 "신입이 지원할 수 있는 공고 수"로 말하지 않는다.
	 */
	static String scope(String career) {
		if ("NEWCOMER".equals(career)) {
			return "신입이 지원할 수 있는(경력 무관 포함) 공개 공고";
		}
		if ("EXPERIENCED".equals(career)) {
			return "경력자가 지원할 수 있는(경력 무관 포함) 공개 공고";
		}
		return "지원할 수 있는 공개 공고";
	}

	/** 경력 조건을 가리지 않겠다는 말("경력 무관", "경력 상관없이"). 있으면 구분 없이 센다. 공백을 뺀 질문에서 찾는다. */
	static final List<String> CAREER_ANY = List.of("경력무관", "경력상관없", "경력과상관없", "경력에상관없", "경력관계없", "경력과관계없",
			"경력여부상관없", "경력여부와상관없");
	/** 경력이 없다는 말("경력이 없어도", "무경력"). 신입과 같게 본다. "경력"이 들어 있어도 경력자 질문이 아니다. */
	static final List<String> CAREER_NONE = List.of("경력없", "경력이없", "경력은없", "경력안", "경력이안", "경력필요없", "경력이필요없",
			"경력은필요없", "무경력");

	/**
	 * 질문의 경력 조건. 먼저 "경력 무관·상관없이"면 null(구분 없이), "경력이 없어도·무경력"은 신입으로 본다.
	 * 그다음 "신입"만 있으면 NEWCOMER, (부정·무관 말을 뺀 뒤) "경력"만 있으면 EXPERIENCED, 둘 다거나 없으면 null.
	 */
	static String matchCareer(String question) {
		String flat = Flat.of(question).text;
		if (CAREER_ANY.stream().anyMatch(flat::contains)) {
			return null;
		}
		boolean none = CAREER_NONE.stream().anyMatch(flat::contains);
		String rest = flat;
		for (String phrase : CAREER_NONE) {
			rest = rest.replace(phrase, "");
		}
		boolean newcomer = flat.contains("신입") || none;
		boolean experienced = rest.contains("경력");
		if (newcomer == experienced) {
			return null;
		}
		return newcomer ? "NEWCOMER" : "EXPERIENCED";
	}

	private static String basis(LocalDate today) {
		return koreanDate(today) + " 기준";
	}

	/** 숫자를 풀어 쓴 날짜. 답변이 어떤 날짜 표기("2026-12-21", "12월 21일")를 써도 숫자 검사를 통과하게 한다. */
	static String koreanDate(LocalDate date) {
		return date.getYear() + "년 " + date.getMonthValue() + "월 " + date.getDayOfMonth() + "일";
	}

	private static String typeLabel(String requirementType) {
		return switch (requirementType == null ? "" : requirementType) {
			case "REQUIRED" -> "필수";
			case "PREFERRED" -> "우대";
			default -> "기타";
		};
	}

	static boolean mentionsPosting(String question) {
		String flat = Flat.of(question).text;
		return POSTING_WORDS.stream().anyMatch(flat::contains);
	}

	// ---------------------------------------------------------------- 질문에서 기술·회사 찾기 (DB 없이 시험할 수 있게 순수 함수로 둔다)

	/**
	 * 질문에 나온 기술을 최대 {@value #MAX_SKILLS}개 찾는다. 이름·별칭 모두 대소문자·공백을 가리지 않고, 긴 이름을 먼저 잡고,
	 * 이미 잡은 글자와 겹치는 짧은 이름은 버린다("JavaScript" 안의 "Java"). 직무 이름(excludedNames)과 겹치는 글자도 버린다.
	 * 영문·숫자만인 이름("C", "R", "Go")은 앞뒤가 영문·숫자가 아닐 때만, 한글이 들어간 이름은 단어 앞에서 시작할 때만 인정한다
	 * ("뷰"는 "리뷰"에 들어 있지 않다). 한글 이름은 두 글자 이상만 본다. 질문에 나온 순서대로 돌려준다.
	 */
	static List<SkillHit> matchSkills(String question, List<SkillTermRow> terms, List<String> excludedNames) {
		Flat flat = Flat.of(question);
		List<int[]> claimed = new ArrayList<>();
		for (String excluded : excludedNames) {
			String needle = Flat.squash(excluded);
			for (int at = flat.text.indexOf(needle); !needle.isEmpty() && at >= 0; at = flat.text.indexOf(needle, at + 1)) {
				claimed.add(new int[] { at, at + needle.length() });
			}
		}
		record Candidate(SkillTermRow row, int start, int length) {
		}
		List<Candidate> candidates = new ArrayList<>();
		for (SkillTermRow row : terms) {
			String needle = Flat.squash(row.term());
			if (!usable(needle)) {
				continue;
			}
			for (int at = flat.text.indexOf(needle); at >= 0; at = flat.text.indexOf(needle, at + 1)) {
				if (flat.boundaryOk(at, at + needle.length(), needle)) {
					candidates.add(new Candidate(row, at, needle.length()));
				}
			}
		}
		candidates.sort(Comparator.comparingInt(Candidate::length).reversed().thenComparingInt(Candidate::start));
		List<Candidate> chosen = new ArrayList<>();
		Set<Long> seen = new HashSet<>();
		for (Candidate c : candidates) {
			if (chosen.size() >= MAX_SKILLS) {
				break;
			}
			if (seen.contains(c.row().skillId()) || overlaps(claimed, c.start(), c.start() + c.length())) {
				continue;
			}
			seen.add(c.row().skillId());
			claimed.add(new int[] { c.start(), c.start() + c.length() });
			chosen.add(c);
		}
		chosen.sort(Comparator.comparingInt(Candidate::start));
		return chosen.stream().map(c -> new SkillHit(c.row().skillId(), c.row().skillName())).toList();
	}

	/** 질문에 이름이 나온 회사 하나(가장 긴 이름). 규칙은 기술과 같고 두 글자 미만의 이름은 보지 않는다. 없으면 null. */
	static String matchCompany(String question, List<String> companies) {
		Flat flat = Flat.of(question);
		String best = null;
		int bestLength = 0;
		for (String company : companies) {
			String needle = Flat.squash(company);
			if (needle.length() < 2 || !usable(needle) || needle.length() <= bestLength) {
				continue;
			}
			for (int at = flat.text.indexOf(needle); at >= 0; at = flat.text.indexOf(needle, at + 1)) {
				if (flat.boundaryOk(at, at + needle.length(), needle)) {
					best = company;
					bestLength = needle.length();
					break;
				}
			}
		}
		return best;
	}

	private static boolean usable(String needle) {
		boolean hasLetterOrDigit = needle.chars().anyMatch(Character::isLetterOrDigit);
		return hasLetterOrDigit && (isAscii(needle) || needle.length() >= 2);
	}

	private static boolean overlaps(List<int[]> claimed, int start, int end) {
		return claimed.stream().anyMatch(r -> start < r[1] && r[0] < end);
	}

	private static boolean isAscii(String s) {
		return s.chars().allMatch(c -> c < 128);
	}

	private static boolean isAsciiAlnum(char c) {
		return c >= '0' && c <= '9' || c >= 'a' && c <= 'z';
	}

	/** 소문자로 바꾸고 공백을 모두 뺀 질문. spaceBefore[i] 는 text[i] 바로 앞에 공백이 있었는지(끝 위치 포함). */
	static final class Flat {
		final String text;
		final boolean[] spaceBefore;

		private Flat(String text, boolean[] spaceBefore) {
			this.text = text;
			this.spaceBefore = spaceBefore;
		}

		static String squash(String s) {
			StringBuilder sb = new StringBuilder();
			for (char c : (s == null ? "" : s).toLowerCase(Locale.ROOT).toCharArray()) {
				if (!Character.isWhitespace(c)) {
					sb.append(c);
				}
			}
			return sb.toString();
		}

		static Flat of(String question) {
			String lower = (question == null ? "" : question).toLowerCase(Locale.ROOT);
			StringBuilder sb = new StringBuilder();
			boolean[] space = new boolean[lower.length() + 1];
			boolean pending = false;
			for (char c : lower.toCharArray()) {
				if (Character.isWhitespace(c)) {
					pending = true;
					continue;
				}
				space[sb.length()] = pending;
				pending = false;
				sb.append(c);
			}
			space[sb.length()] = pending;
			return new Flat(sb.toString(), space);
		}

		/** needle 이 단어 앞에서 시작하는 자리가 있는지("그중"은 "로그 중"에 없다). */
		boolean startsWord(String needle) {
			for (int at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
				if (at == 0 || spaceBefore[at] || !Character.isLetterOrDigit(text.charAt(at - 1))) {
					return true;
				}
			}
			return false;
		}

		/**
		 * 찾은 자리 [start, end) 의 앞뒤를 본다. 영문·숫자만인 이름은 앞뒤 글자가 영문·숫자가 아니어야 하고(뒤의 + # 도 이름의 일부로 본다:
		 * "C++"의 C 는 C 가 아니다), 한글이 들어간 이름은 단어 앞에서 시작해야 한다(뒤에는 조사가 붙는다). 원문에서 공백이 끼어 있던
		 * 자리는 단어 경계로 본다.
		 */
		boolean boundaryOk(int start, int end, String needle) {
			boolean leftOpen = start == 0 || spaceBefore[start];
			boolean rightOpen = end == text.length() || spaceBefore[end];
			if (isAscii(needle)) {
				char last = needle.charAt(needle.length() - 1);
				boolean leftOk = leftOpen || !isAsciiAlnum(text.charAt(start - 1));
				boolean rightOk = rightOpen || !(isAsciiAlnum(text.charAt(end)) || (last != '+' && last != '#' && isPlusOrSharp(text.charAt(end))));
				return leftOk && rightOk;
			}
			return leftOpen || !Character.isLetterOrDigit(text.charAt(start - 1));
		}

		private static boolean isPlusOrSharp(char c) {
			return c == '+' || c == '#';
		}
	}
}
