package com.ssafy.jobslab.domain.auth;

/**
 * 가입 비밀번호 규칙(12/21 QA): 8~20자, 영어 대문자·소문자·숫자·특수문자를 하나 이상씩, 이 글자들만 쓴다.
 * 특수문자는 공백을 뺀 키보드 기호 32개(ASCII 0x21~0x7E 중 영문·숫자가 아닌 것)이고, 한글·공백·이모지는 받지 않는다.
 * 그래서 20자는 언제나 20바이트라 BCrypt 한도(72바이트)에 닿지 않는다.
 *
 * 가입(POST /api/users)에만 쓴다. 로그인·탈퇴의 비밀번호 확인에는 쓰지 않는다: 규칙 전에 가입한 회원
 * (예: 21자 이상, 대문자·특수문자 없음)도 그대로 로그인하고 탈퇴할 수 있어야 한다. 운영자 계정 자동 생성
 * (AdminAccountBootstrap)도 이 규칙을 쓰지 않는다.
 * 화면 규칙 frontend/src/features/account/accountRules.ts 와 같다.
 */
public final class PasswordRule {
	public static final int MIN = 8;
	public static final int MAX = 20;
	/** 대문자·소문자·숫자·특수문자가 하나씩 있고, 모든 글자가 공백 뺀 ASCII([!-~])다. 길이는 @Size 가 본다. */
	public static final String PATTERN = "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!-/:-@\\[-`{-~])[!-~]+";
	/**
	 * 길이·글자 규칙이 함께 어긋나면 password 칸 오류가 둘 생기고 화면은 칸마다 하나만 보인다(fieldErrorMap).
	 * 어느 쪽이 보여도 맞도록 둘 다 같은 문구(규칙 전체)를 쓴다.
	 */
	public static final String MESSAGE =
			"비밀번호는 8자 이상 20자 이하로, 영어 대문자·소문자, 숫자, 특수문자를 하나 이상씩 넣어 주세요. 한글·공백은 쓸 수 없어요.";

	private PasswordRule() { }
}
