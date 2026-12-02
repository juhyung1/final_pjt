package com.ssafy.jobslab.domain.auth;

import java.nio.charset.StandardCharsets;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import com.ssafy.jobslab.global.error.ApiException;

@Service
public class AccountService {
	private final AccountMapper accounts;
	private final PasswordEncoder encoder;
	public AccountService(AccountMapper accounts, PasswordEncoder encoder) {
		this.accounts = accounts;
		this.encoder = encoder;
	}

	public boolean available(String value) {
		if (value.isBlank() || value.length() > 50)
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_LOGIN_ID", "아이디를 확인해 주세요.");
		return accounts.find(value) == null;
	}

	public AuthController.UserResponse register(AuthController.Registration input) {
		if (input.password().getBytes(StandardCharsets.UTF_8).length > 72)
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "비밀번호는 UTF-8 기준 72바이트 이하여야 해요.");
		try {
			accounts.insert(input.loginId(), encoder.encode(input.password()), input.name(), input.nickname());
		} catch (DuplicateKeyException e) {
			throw new ApiException(HttpStatus.CONFLICT, "LOGIN_ID_DUPLICATE", "이미 사용 중인 아이디예요.");
		}
		return accounts.find(input.loginId()).user();
	}

	public AuthController.UserResponse authenticate(AuthController.Credentials input) {
		var account = accounts.find(input.loginId());
		if (account == null || !account.active() || input.password().getBytes(StandardCharsets.UTF_8).length > 72
				|| !encoder.matches(input.password(), account.passwordHash()))
			throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "아이디 또는 비밀번호가 올바르지 않아요.");
		return account.user();
	}
}
