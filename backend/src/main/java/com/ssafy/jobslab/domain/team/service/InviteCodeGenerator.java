package com.ssafy.jobslab.domain.team.service;

import java.security.SecureRandom;

import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.team.dto.TeamDtos;

/**
 * 팀 초대 코드를 만든다. 코드는 아는 사람이 입력하면 합류하는 비밀이라 추측하기 어렵도록 SecureRandom 을 쓴다.
 * 글자는 헷갈리는 0·O·1·I 를 뺀 32종 8자(약 1조 개). 겹침은 team.invite_code UNIQUE 가 잡고 TeamService 가 다시 만든다.
 */
@Component
public class InviteCodeGenerator {

	private final SecureRandom random = new SecureRandom();

	public String next() {
		StringBuilder code = new StringBuilder(TeamDtos.CODE_LENGTH);
		for (int i = 0; i < TeamDtos.CODE_LENGTH; i++) {
			code.append(TeamDtos.CODE_ALPHABET.charAt(random.nextInt(TeamDtos.CODE_ALPHABET.length())));
		}
		return code.toString();
	}

}
