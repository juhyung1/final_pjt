package com.ssafy.jobslab.global.client.mail;

import java.io.UnsupportedEncodingException;
import java.util.Properties;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;

/** SMTP(STARTTLS 필수)로 보낸다. 제한 시간이 있어 메일 서버가 멈춰도 요청이 끝없이 기다리지 않는다. */
class SmtpAccountMailer implements AccountMailer {

	private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
	private final String from;

	SmtpAccountMailer(MailProperties properties) {
		from = properties.from();
		sender.setHost(properties.host());
		sender.setPort(properties.port());
		sender.setUsername(properties.username());
		sender.setPassword(properties.password());
		sender.setDefaultEncoding("UTF-8");
		Properties mail = sender.getJavaMailProperties();
		mail.put("mail.smtp.auth", "true");
		mail.put("mail.smtp.starttls.enable", "true");
		mail.put("mail.smtp.starttls.required", "true");
		mail.put("mail.smtp.ssl.checkserveridentity", "true");
		mail.put("mail.smtp.connectiontimeout", String.valueOf(properties.connectTimeoutMs()));
		mail.put("mail.smtp.timeout", String.valueOf(properties.readTimeoutMs()));
		mail.put("mail.smtp.writetimeout", String.valueOf(properties.writeTimeoutMs()));
	}

	@Override
	public boolean isReady() {
		return true;
	}

	@Override
	public void send(String to, String subject, String text) {
		try {
			MimeMessage message = sender.createMimeMessage();
			MimeMessageHelper helper = new MimeMessageHelper(message, "UTF-8");
			helper.setFrom(from, "Fitroute");
			helper.setTo(to);
			helper.setSubject(subject);
			helper.setText(text);
			sender.send(message);
		} catch (MessagingException | UnsupportedEncodingException | MailException e) {
			throw new MailDeliveryException(e);
		}
	}
}
