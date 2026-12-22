package com.ssafy.jobslab.global.client.mail;

/** 가입 인증 번호·비밀번호 재설정 메일을 보낸다. 구현은 {@link MailConfig} 가 설정을 보고 고른다. */
public interface AccountMailer {

	/** 보낼 수 있는 설정인지. false 면 화면에 "준비 중" 을 알리고 {@link #send} 를 부르지 않는다. */
	boolean isReady();

	/** 보내지 못하면 {@link MailDeliveryException}. 받는 사람·본문은 로그에 남기지 않는다. */
	void send(String to, String subject, String text);
}
