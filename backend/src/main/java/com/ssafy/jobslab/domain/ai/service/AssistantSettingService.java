package com.ssafy.jobslab.domain.ai.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.mapper.AppSettingMapper;
import com.ssafy.jobslab.global.client.ai.AiProperties;

/**
 * AI 챗봇(도우미)이 열려 있는지 정한다. 세 조건이 모두 맞을 때만 열린다.
 * <ol>
 * <li>운영자 스위치: app_setting 의 {@value #KEY} 가 "true". 행이 없으면 꺼짐(기본 OFF).</li>
 * <li>AI 키: AI_API_KEY 가 설정돼 있다. 키 값은 노출하지 않고 설정 여부만 쓴다.</li>
 * <li>환경 차단막: app.ai.assistant-enabled(AI_ASSISTANT_ENABLED, 기본 true)가 false 면 스위치와 상관없이 닫는다.</li>
 * </ol>
 * 스위치는 요청마다 DB 에서 읽는다(캐시 없음). 그래서 운영자가 켜고 끄면 서버를 재시작하지 않아도 바로 반영된다.
 */
@Service
@Transactional
public class AssistantSettingService {

	public static final String KEY = "assistant.enabled";

	/** 운영자 화면용 상태. enabled 는 스위치 값, active 는 지금 실제로 열려 있는지다. */
	public record Status(boolean enabled, boolean keyConfigured, boolean active) {
	}

	private final AppSettingMapper settings;
	private final AiProperties properties;
	private final boolean envEnabled;

	public AssistantSettingService(AppSettingMapper settings, AiProperties properties,
			@Value("${app.ai.assistant-enabled:true}") boolean envEnabled) {
		this.settings = settings;
		this.properties = properties;
		this.envEnabled = envEnabled;
	}

	@Transactional(readOnly = true)
	public boolean isEnabled() {
		return envEnabled && properties.hasApiKey() && isSwitchOn();
	}

	@Transactional(readOnly = true)
	public Status status() {
		boolean on = isSwitchOn();
		boolean key = properties.hasApiKey();
		return new Status(on, key, envEnabled && key && on);
	}

	/** 키가 없어도 스위치 값은 저장한다(열리는 것은 키가 생긴 뒤다). */
	public Status setEnabled(boolean enabled, long updatedBy) {
		settings.upsert(KEY, Boolean.toString(enabled), updatedBy);
		return status();
	}

	private boolean isSwitchOn() {
		return settings.findValue(KEY).map("true"::equals).orElse(false);
	}

}
