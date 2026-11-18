package com.jecheol.member.dto;

import jakarta.validation.constraints.NotNull;

import java.util.List;

/** 빈 배열 = 전체 해제. 호출 자체가 '설정함'이라 allergyConfigured는 true가 된다. */
public record MyAllergensRequest(@NotNull(message = "allergenIds는 필수입니다.") List<Long> allergenIds) {
}
