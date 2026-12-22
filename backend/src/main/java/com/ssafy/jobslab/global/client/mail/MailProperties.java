package com.ssafy.jobslab.global.client.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 {@code app.mail.*}.
 *
 * @param host SMTP 서버(기본 smtp.gmail.com)
 * @param port STARTTLS 포트(기본 587)
 * @param username 보내는 Gmail 주소. .env 의 MAIL_USERNAME
 * @param password Gmail 앱 비밀번호. .env 의 MAIL_PASSWORD. 화면에 보이는 띄어쓰기는 지우고 쓴다
 * @param from 보낸 사람 주소(비우면 username)
 * @param outboxDir 로컬 확인용: 메일을 보내지 않고 이 폴더에 파일로 쓴다. APP_BASE_URL 이 localhost 일 때만 켜진다
 * @param async 비밀번호 찾기 메일을 요청 밖에서 보낼지(기본 true, 테스트는 false)
 * @param connectTimeoutMs 연결 제한 시간(기본 5000)
 * @param readTimeoutMs 응답 읽기 제한 시간(기본 5000)
 * @param writeTimeoutMs 보내기 제한 시간(기본 5000)
 * @param clientHourlyLimit 접속 주소 하나가 1시간에 요청할 수 있는 메일 수(기본 60, 같은 공유기를 쓰는 교실을 생각한 값)
 */
@ConfigurationProperties("app.mail")
public record MailProperties(String host, Integer port, String username, String password, String from,
		String outboxDir, Boolean async, Integer connectTimeoutMs, Integer readTimeoutMs, Integer writeTimeoutMs,
		Integer clientHourlyLimit) {

	public MailProperties {
		host = strip(host).isEmpty() ? "smtp.gmail.com" : strip(host);
		port = port == null ? 587 : port;
		username = strip(username);
		password = password == null ? "" : password.replace(" ", "");
		from = strip(from).isEmpty() ? username : strip(from);
		outboxDir = strip(outboxDir);
		async = async == null || async;
		connectTimeoutMs = connectTimeoutMs == null ? 5000 : connectTimeoutMs;
		readTimeoutMs = readTimeoutMs == null ? 5000 : readTimeoutMs;
		writeTimeoutMs = writeTimeoutMs == null ? 5000 : writeTimeoutMs;
		clientHourlyLimit = clientHourlyLimit == null ? 60 : clientHourlyLimit;
	}

	private static String strip(String value) {
		return value == null ? "" : value.strip();
	}

	public boolean hasSmtp() {
		return !username.isEmpty() && !password.isEmpty();
	}

	/** 주소·앱 비밀번호가 로그·오류 화면에 찍히지 않게 값을 빼고 보여 준다. */
	@Override
	public String toString() {
		return "MailProperties[smtp=" + hasSmtp() + ", host=" + host + ", port=" + port + "]";
	}
}
