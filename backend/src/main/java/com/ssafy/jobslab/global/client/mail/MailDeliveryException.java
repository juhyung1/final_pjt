package com.ssafy.jobslab.global.client.mail;

/** 메일을 보내지 못했다. 원인 예외의 문구에는 받는 사람 주소가 들어갈 수 있어 예외 종류 이름만 남긴다. */
public class MailDeliveryException extends RuntimeException {

	public MailDeliveryException(Throwable cause) {
		super(cause.getClass().getSimpleName());
	}
}
