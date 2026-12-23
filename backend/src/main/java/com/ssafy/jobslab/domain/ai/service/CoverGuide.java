package com.ssafy.jobslab.domain.ai.service;

import java.util.List;

/**
 * S-35 자소서 첨삭의 진단 기준(문항 유형과 확인 항목).
 * <p>
 * 공개된 작성 가이드의 원칙을 우리 말로 정리한 것이고, 그 기관의 첨삭이나 제휴가 아니다. 원문 링크와 확인한 날짜는
 * docs/inji0212/decisions/2026-12-23-자소서-첨삭-기준과-출처.md 에 있다.
 * <ul>
 * <li>Yale 커리어센터: 팀이 아니라 내가 한 일을 쓰고, 이룬 것을 수치로 잰다</li>
 * <li>미국 국립기록관리청(NARA) 이력서 안내: 이룬 것·잰 값·한 일로 쓰되, 잰 값이 없을 수도 있다</li>
 * <li>미국 인사관리처(OPM) 성취 기록 양식: 한 가지 사례를 골라 문제, 직접 한 행동, 결과로 쓰고 확인할 수 있어야 한다</li>
 * <li>Google SRE 장애 회고: 영향, 근본 원인, 조치, 재발 방지 순서로 기록한다</li>
 * <li>고용24 자기소개서 작성 안내: 질문 의도, 상황·역할·행동·결과 순서, 근거, 회사와의 연결</li>
 * <li>Google 이력서 안내: 무엇을 이뤘고, 무엇으로 확인했고, 어떻게 했는지. 팀 일과 내 일의 구분</li>
 * <li>토스 개발자 이력서 안내: 스스로 찾은 문제와 기술적 해결, 배운 점</li>
 * <li>Amazon 면접 안내: 상황·역할·행동·결과로 답하기</li>
 * </ul>
 */
final class CoverGuide {

	private CoverGuide() {
	}

	/** 확인 항목. 이름(name)은 결과와 요청의 key 로, label 은 화면에 그대로 쓴다. */
	enum Check {
		ANSWER("질문에 답했나", "글 앞쪽에서 문항이 묻는 것에 바로 답하는가",
				"이 문항에 한 문장으로 답한다면 무엇인가요?", "내 답 한 문장 + 그걸 보여 주는 경험"),
		COMPANY("회사와 직무 연결", "회사 이름을 바꾸면 통하지 않을 만큼, 이 회사의 서비스나 일이 내 경험과 이어지는가",
				"이 회사의 어떤 서비스나 일이 내 경험과 이어지나요?", "회사의 서비스나 공고 내용 + 이어지는 내 경험"),
		SITUATION("상황과 역할", "기대한 것과 실제가 어떻게 달랐는지, 그중 내가 맡은 범위가 무엇인지 보이는가",
				"무엇이 얼마나 문제였고, 내가 맡은 범위는 어디까지였나요?", "무엇이 얼마나 문제였는지 + 내가 맡은 범위"),
		ACTION("내가 한 행동", "팀이 한 일과 구분해서 내가 직접 한 일과, 다른 방법 대신 그 방법을 고른 이유를 썼는가",
				"내가 직접 한 일과 그 방법을 고른 이유는 무엇인가요?", "내가 한 일 + 그 방법을 고른 이유"),
		PROBLEM("원인 분석", "증상만이 아니라 근본 원인을 무엇으로 찾고 확인했는지 보이는가",
				"원인은 무엇이었고 어떻게 찾았나요?", "찾은 원인 + 원인을 확인한 방법"),
		RESULT("결과와 근거", "전과 후의 값과 잰 방법이 함께 있는가. 수치가 없으면 테스트나 피드백처럼 무엇으로 확인했는지 있는가",
				"전과 후가 어떻게 달라졌고 무엇으로 확인했나요?", "전 → 후 값과 잰 방법. 수치가 없으면 확인한 방법"),
		LEARNING("배운 점과 활용", "느낀 점이 아니라 다음에 바꾼 행동이나 지원 직무에서 할 일이 있는가",
				"그 뒤로 일하는 방법이 어떻게 바뀌었나요?", "그 뒤로 바꾼 행동이나 입사 후 할 일 하나");

		final String label;
		final String lookFor;
		/** AI 가 질문을 빠뜨리거나 쓸 수 없는 질문을 만들었을 때 대신 묻는 질문. 이것 때문에 첨삭 전체가 실패하지 않게 한다. */
		final String question;
		/** 답변 칸에 보이는, 무엇을 적으면 좋은지. */
		final String hint;

		Check(String label, String lookFor, String question, String hint) {
			this.label = label;
			this.lookFor = lookFor;
			this.question = question;
			this.hint = hint;
		}
	}

	/** 문항 유형마다 보는 항목이 다르다. 지원 동기만 회사 연결을 보고, 문제 해결 항목은 기술·협업·문제 해결 문항에서 본다. */
	enum QuestionType {
		JOB_SKILL("직무 역량"), MOTIVATION("지원 동기"), COLLABORATION("협업"), PROBLEM_SOLVING("문제 해결"), OTHER("기타");

		final String label;

		QuestionType(String label) {
			this.label = label;
		}

		List<Check> checks() {
			return switch (this) {
				case MOTIVATION -> List.of(Check.ANSWER, Check.COMPANY, Check.SITUATION, Check.ACTION, Check.RESULT, Check.LEARNING);
				case OTHER -> List.of(Check.ANSWER, Check.SITUATION, Check.ACTION, Check.RESULT, Check.LEARNING);
				default -> List.of(Check.ANSWER, Check.SITUATION, Check.ACTION, Check.PROBLEM, Check.RESULT, Check.LEARNING);
			};
		}
	}

	enum Status {
		GOOD, WEAK, MISSING
	}

	/** 이름이 맞는 값, 없으면 null. */
	static <E extends Enum<E>> E find(Class<E> type, String name) {
		for (E value : type.getEnumConstants()) {
			if (value.name().equals(name)) {
				return value;
			}
		}
		return null;
	}

	/** 프롬프트에 넣는 항목 설명. */
	static String checkLines() {
		StringBuilder out = new StringBuilder();
		for (Check c : Check.values()) {
			out.append("   - ").append(c.name()).append("(").append(c.label).append("): ").append(c.lookFor).append(" / 기본 질문: ").append(c.question).append("\n");
		}
		return out.toString();
	}

	/** 프롬프트에 넣는 문항 유형. 유형마다 볼 항목은 서버가 고르므로 모델에게 알려 주지 않는다(작은 모델이 항목을 빠뜨렸다). */
	static String typeLine() {
		return String.join(", ", java.util.Arrays.stream(QuestionType.values()).map(t -> t.name() + "(" + t.label + ")").toList());
	}

	/** 프롬프트에 넣는 checks 의 출력 모양. 항목 이름을 모두 적어 빠지지 않게 한다. */
	static String checkShape() {
		String value = "{\"status\": \"GOOD|WEAK|MISSING\", \"quote\": \"글의 문장 또는 null\", \"comment\": \"그렇게 본 이유\", \"question\": \"되묻는 질문 또는 null\"}";
		return String.join(", ", java.util.Arrays.stream(Check.values()).map(c -> "\"" + c.name() + "\": " + value).toList());
	}

}
