package com.ssafy.jobslab.domain.auth.email;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import com.ssafy.jobslab.global.client.mail.AccountMailer;
import com.ssafy.jobslab.global.client.mail.MailDeliveryException;

/** 실제 메일을 보내지 않고 받아 두는 가짜. 준비 안 됨·보내기 실패도 흉내 낸다. */
@TestConfiguration
public class FakeMail {

	public static final class Mailer implements AccountMailer {
		public record Mail(String to, String subject, String text) { }

		public final List<Mail> sent = new CopyOnWriteArrayList<>();
		public volatile boolean ready = true;
		public volatile boolean failing;

		@Override
		public boolean isReady() {
			return ready;
		}

		@Override
		public void send(String to, String subject, String text) {
			if (failing) throw new MailDeliveryException(new IllegalStateException(to));
			sent.add(new Mail(to, subject, text));
		}

		public void reset() {
			sent.clear();
			ready = true;
			failing = false;
		}

		public Mail last() {
			return sent.get(sent.size() - 1);
		}

		public String lastCode() {
			Matcher m = Pattern.compile("인증 번호: (\\d{6})").matcher(last().text());
			if (!m.find()) throw new AssertionError("인증 번호가 든 메일이 아니다: " + last().subject());
			return m.group(1);
		}

		public String lastToken() {
			Matcher m = Pattern.compile("#token=([A-Za-z0-9_-]+)").matcher(last().text());
			if (!m.find()) throw new AssertionError("재설정 링크가 든 메일이 아니다: " + last().subject());
			return m.group(1);
		}
	}

	@Bean
	@Primary
	Mailer fakeMailer() {
		return new Mailer();
	}
}
