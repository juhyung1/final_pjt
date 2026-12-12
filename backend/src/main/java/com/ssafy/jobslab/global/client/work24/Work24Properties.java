package com.ssafy.jobslab.global.client.work24;

import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 고용24(work24.go.kr) 채용정보 Open API 설정. 키는 .env 의 API_24_KEY 에서 읽는다(없으면 가져오기를 건너뛴다).
 *
 * @param key 인증키(authKey). 로그·오류 메시지에 절대 넣지 않는다.
 * @param baseUrl 채용정보 목록 End Point
 * @param keyword roles 가 비었을 때 쓰는 제목 검색어. 비우면 전체. 확인 필요: 실제 검색 동작
 * @param roles 우리 직군(job_role.id)별 검색 조건. 코드 수정 없이 application.yml 에서 조정한다.
 */
@ConfigurationProperties("app.work24")
public record Work24Properties(String key, String baseUrl, String keyword, List<Role> roles) {

	public Work24Properties {
		roles = roles == null ? List.of() : List.copyOf(roles);
	}

	public boolean hasKey() {
		return key != null && !key.isBlank();
	}

	/**
	 * 직군 하나의 검색 조건.
	 *
	 * @param jobRoleId job_role.id
	 * @param occupation 고용24 직종코드(occupation 파라미터). 비우면 보내지 않는다. 확인 필요
	 * @param keywords 제목 검색어 목록. 검색어마다 따로 불러온다. 비면 검색어 없이 한 번 부른다.
	 */
	public record Role(Long jobRoleId, String occupation, List<String> keywords) {

		public Role {
			keywords = keywords == null ? List.of() : List.copyOf(keywords);
		}
	}

}
