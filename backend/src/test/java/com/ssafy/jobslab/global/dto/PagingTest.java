package com.ssafy.jobslab.global.dto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.ssafy.jobslab.global.error.ApiException;

class PagingTest {

	@Test
	void 맞는_쪽은_건너뛸_줄_수를_준다() {
		assertThat(Paging.offset(0, 1)).isZero();
		assertThat(Paging.offset(3, 50)).isEqualTo(150);
		assertThat(Paging.offset(Integer.MAX_VALUE, 1)).isEqualTo(Integer.MAX_VALUE);
	}

	@ParameterizedTest
	@CsvSource({ "-1,20", "0,0", "0,51", "2147483647,2", "1073741824,4" })
	void 범위_밖이거나_곱이_int를_넘으면_INVALID_PAGE(int page, int size) {
		assertThatThrownBy(() -> Paging.offset(page, size)).isInstanceOf(ApiException.class)
				.hasFieldOrPropertyWithValue("code", "INVALID_PAGE");
	}
}
