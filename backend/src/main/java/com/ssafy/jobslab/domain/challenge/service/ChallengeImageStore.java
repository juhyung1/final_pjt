package com.ssafy.jobslab.domain.challenge.service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import com.ssafy.jobslab.global.error.ApiException;

/**
 * 챌린지 이미지를 서버 디스크(app.upload.dir/challenges)에 둔다 (F1312: jpg·png·webp, 5MB 이하, 파일명은 서버가 짓는다).
 * 형식은 확장자·Content-Type 이 아니라 파일 앞 바이트로 판단한다. 저장 이름은 UUID + 판단한 형식의 확장자다.
 */
@Component
public class ChallengeImageStore {

	static final long MAX_BYTES = 5L * 1024 * 1024;
	static final String URL_PREFIX = "/api/challenges/images/";
	private static final Pattern STORED_NAME = Pattern.compile("[0-9a-f\\-]{36}\\.(jpg|png|webp)");

	private final Path dir;

	public ChallengeImageStore(@Value("${app.upload.dir:uploads}") String uploadDir) {
		this.dir = Path.of(uploadDir, "challenges").toAbsolutePath().normalize();
	}

	/** 저장하고 저장 이름을 돌려준다. 파일이 없으면 null. */
	public String save(MultipartFile image) {
		if (image == null || image.isEmpty()) {
			return null;
		}
		if (image.getSize() > MAX_BYTES) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "IMAGE_TOO_LARGE", "이미지는 5MB 이하로 올려 주세요.");
		}
		String ext;
		try (InputStream in = image.getInputStream()) {
			ext = detect(in.readNBytes(12));
		} catch (IOException e) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IMAGE", "이미지를 읽지 못했어요.");
		}
		if (ext == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IMAGE_TYPE", "이미지는 jpg·png·webp 만 올릴 수 있어요.");
		}
		String name = UUID.randomUUID() + "." + ext;
		try {
			Files.createDirectories(dir);
			image.transferTo(dir.resolve(name));
		} catch (IOException e) {
			throw new IllegalStateException("챌린지 이미지 저장 실패", e);
		}
		return name;
	}

	/** 지울 때 쓰는 정리용. 실패해도 요청은 성공으로 둔다. */
	public void deleteQuietly(String name) {
		if (name == null || !STORED_NAME.matcher(name).matches()) {
			return;
		}
		try {
			Files.deleteIfExists(dir.resolve(name));
		} catch (IOException ignored) {
			// 남은 파일은 사용처가 없어 화면에 나오지 않는다.
		}
	}

	/** 저장 이름이 형식에 맞고 파일이 있을 때만 경로를 준다 (경로 조작 방지). */
	public Optional<Path> find(String name) {
		if (name == null || !STORED_NAME.matcher(name).matches()) {
			return Optional.empty();
		}
		Path file = dir.resolve(name);
		return Files.isRegularFile(file) ? Optional.of(file) : Optional.empty();
	}

	public static MediaType mediaType(String name) {
		if (name.endsWith(".png")) {
			return MediaType.IMAGE_PNG;
		}
		if (name.endsWith(".webp")) {
			return MediaType.parseMediaType("image/webp");
		}
		return MediaType.IMAGE_JPEG;
	}

	public static String url(String name) {
		return name == null ? null : URL_PREFIX + name;
	}

	/** JPEG FF D8 FF · PNG 89 50 4E 47 0D 0A 1A 0A · WEBP "RIFF" ???? "WEBP". */
	static String detect(byte[] head) {
		if (head.length >= 3 && (head[0] & 0xFF) == 0xFF && (head[1] & 0xFF) == 0xD8 && (head[2] & 0xFF) == 0xFF) {
			return "jpg";
		}
		byte[] png = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A };
		if (head.length >= 8 && Arrays.equals(Arrays.copyOf(head, 8), png)) {
			return "png";
		}
		if (head.length >= 12 && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F'
				&& head[8] == 'W' && head[9] == 'E' && head[10] == 'B' && head[11] == 'P') {
			return "webp";
		}
		return null;
	}

}
