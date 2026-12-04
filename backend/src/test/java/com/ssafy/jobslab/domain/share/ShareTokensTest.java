package com.ssafy.jobslab.domain.share;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.share.service.ShareTokens;

/** JL15 토큰 규칙: 32바이트 무작위 → URL-safe Base64 43자, 저장은 SHA-256 16진수 64자. 다른 서비스·DB 없이 규칙만 본다. */
class ShareTokensTest {

    @Test void 토큰은_43자_URL_safe_글자이고_패딩이_없다() {
        for (int i = 0; i < 200; i++) {
            String token = ShareTokens.generate();
            assertThat(token).hasSize(43).matches("[A-Za-z0-9_-]{43}").doesNotContain("=", "+", "/");
            assertThat(ShareTokens.isWellFormed(token)).isTrue();
        }
    }

    @Test void 토큰은_서로_겹치지_않는다() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 5000; i++) seen.add(ShareTokens.generate());
        assertThat(seen).hasSize(5000);
    }

    @Test void 해시는_SHA_256_소문자_16진수_64자이고_원문과_다르다() {
        // 알려진 SHA-256 값("abc"). 표준 구현과 같은 값이 나오는지 고정한다.
        assertThat(ShareTokens.hash("abc")).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        String token = ShareTokens.generate();
        String hash = ShareTokens.hash(token);
        assertThat(hash).hasSize(64).matches("[0-9a-f]{64}").isNotEqualTo(token);
        assertThat(ShareTokens.hash(token)).isEqualTo(hash);
        assertThat(ShareTokens.hash(ShareTokens.generate())).isNotEqualTo(hash);
    }

    @Test void 형식이_틀린_값은_모두_거절한다() {
        String valid = ShareTokens.generate();
        assertThat(ShareTokens.isWellFormed(null)).isFalse();
        assertThat(ShareTokens.isWellFormed("")).isFalse();
        assertThat(ShareTokens.isWellFormed("abc")).isFalse();
        assertThat(ShareTokens.isWellFormed(valid.substring(1))).as("42자").isFalse();
        assertThat(ShareTokens.isWellFormed(valid + "a")).as("44자").isFalse();
        assertThat(ShareTokens.isWellFormed(valid.substring(1) + "=")).as("패딩 글자").isFalse();
        assertThat(ShareTokens.isWellFormed(valid.substring(1) + "+")).as("표준 Base64 글자").isFalse();
        assertThat(ShareTokens.isWellFormed(valid.substring(1) + "/")).as("표준 Base64 글자").isFalse();
        assertThat(ShareTokens.isWellFormed(valid.substring(1) + "가")).as("한글").isFalse();
        assertThat(ShareTokens.isWellFormed(valid.substring(1) + " ")).as("공백").isFalse();
        assertThat(ShareTokens.isWellFormed(valid.substring(1) + "\n")).as("끝의 줄바꿈").isFalse();
        assertThat(ShareTokens.isWellFormed(valid + "\n")).as("43자 뒤 줄바꿈").isFalse();
    }

}
