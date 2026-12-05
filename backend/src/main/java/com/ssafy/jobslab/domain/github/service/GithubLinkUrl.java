package com.ssafy.jobslab.domain.github.service;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * JL16a 경험 기록에 붙이는 GitHub 저장소·PR 주소 검사와 정규화 (WD-01). 설계 3.3절.
 * <p>
 * 문자열만 본다. 서버가 이 주소를 열지 않으므로(요청 보내기 없음) SSRF 가 없고, 주소가 실제로 있는지도 확인하지 않는다.
 * 받는 모양은 https://github.com/{owner}/{repo} 와 https://github.com/{owner}/{repo}/pull/{번호} 둘뿐이다.
 * 앞뒤 공백, 끝의 "/", 저장소 주소 끝의 ".git", 쿼리·조각은 지워서 정규화한 주소를 저장한다.
 * 스킴·호스트의 대소문자는 소문자로 맞추고 owner·repo 는 입력 그대로 둔다(GitHub 는 대소문자를 구분하지 않으므로
 * 중복 검사는 서비스가 대소문자 없이 한다). 사용자 정보("user@")·포트·다른 호스트(github.com.evil.example)·그 밖의 경로는 거부한다.
 * <p>
 * 프런트 githubLinkRules.js 의 parseGithubUrl 이 같은 규칙이다. 둘은 backend/src/test/resources/github-url-cases.json 의
 * 같은 예시표로 맞춘다.
 */
public final class GithubLinkUrl {

	public static final int MAX_LENGTH = 300;
	public static final String KIND_REPO = "REPO";
	public static final String KIND_PR = "PR";

	private static final String HOST = "github.com";
	/** owner: 영문·숫자·"-" 1~39자, repo: 영문·숫자·"."·"_"·"-" 1~100자, PR 번호: 0 으로 시작하지 않는 9자리까지(INT 안). */
	private static final Pattern PATH = Pattern
			.compile("^/([A-Za-z0-9-]{1,39})/([A-Za-z0-9._-]{1,100})(?:/pull/([1-9][0-9]{0,8}))?$");
	private static final String GIT_SUFFIX = ".git";

	private GithubLinkUrl() {
	}

	/** 정규화한 결과. url 이 저장하는 값이고 number 는 PR 일 때만 있다. */
	public record Parsed(String kind, String owner, String repo, Integer number, String url) {
	}

	/** 규칙에 맞으면 정규화한 값, 아니면 빈 값. */
	public static Optional<Parsed> parse(String raw) {
		if (raw == null) {
			return Optional.empty();
		}
		String text = trim(raw);
		if (text.isEmpty() || text.length() > MAX_LENGTH) {
			return Optional.empty();
		}
		URI uri;
		try {
			uri = new URI(text);
		}
		catch (URISyntaxException ex) {
			return Optional.empty();
		}
		// 권한부(rawAuthority)가 정확히 github.com 이어야 한다. "user@", ":443", 다른 호스트는 모두 여기서 걸린다.
		if (!"https".equalsIgnoreCase(uri.getScheme()) || !HOST.equalsIgnoreCase(uri.getRawAuthority())) {
			return Optional.empty();
		}
		String path = uri.getRawPath();
		if (path == null) {
			return Optional.empty();
		}
		if (path.endsWith("/")) {
			path = path.substring(0, path.length() - 1);
		}
		Matcher matcher = PATH.matcher(path);
		if (!matcher.matches()) {
			return Optional.empty();
		}
		String owner = matcher.group(1);
		String repo = matcher.group(2);
		String number = matcher.group(3);
		if (repo.endsWith(GIT_SUFFIX)) {
			if (number != null) {
				return Optional.empty(); // owner/repo.git/pull/1 같은 주소는 GitHub 에 없다
			}
			repo = repo.substring(0, repo.length() - GIT_SUFFIX.length());
		}
		if (repo.isEmpty() || repo.chars().allMatch(c -> c == '.')) {
			return Optional.empty();
		}
		String base = "https://" + HOST + "/" + owner + "/" + repo;
		if (number == null) {
			return Optional.of(new Parsed(KIND_REPO, owner, repo, null, base));
		}
		return Optional.of(new Parsed(KIND_PR, owner, repo, Integer.valueOf(number), base + "/pull/" + number));
	}

	/** 앞뒤의 공백·탭·줄바꿈만 지운다(붙여 넣을 때 딸려 오는 것). 프런트도 같은 글자만 지운다. */
	private static String trim(String raw) {
		int start = 0;
		int end = raw.length();
		while (start < end && isTrimmed(raw.charAt(start))) {
			start++;
		}
		while (end > start && isTrimmed(raw.charAt(end - 1))) {
			end--;
		}
		return raw.substring(start, end);
	}

	private static boolean isTrimmed(char c) {
		return c == ' ' || c == '\t' || c == '\r' || c == '\n';
	}

}
