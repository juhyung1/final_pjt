package com.ssafy.jobslab.domain.share;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Base64;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.share.service.ShareTokenCipher;
import com.ssafy.jobslab.domain.share.service.ShareTokens;

/** 공유 토큰 암호화(AES-256-GCM): 왕복, 변조·다른 행·다른 키 실패, 키 없음·잘못된 키는 꺼진 상태. 가짜 키만 쓴다. */
class ShareTokenCipherTest {

    static final String KEY = Base64.getEncoder().encodeToString("test-share-token-key-32bytes!!!!".getBytes());
    static final String OTHER_KEY = Base64.getEncoder().encodeToString("another-share-token-key-32byte!!".getBytes());

    @Test void 암호화한_값은_원래_토큰으로_돌아오고_원문이_들어_있지_않다() {
        ShareTokenCipher cipher = new ShareTokenCipher(KEY);
        String token = ShareTokens.generate();
        String hash = ShareTokens.hash(token);
        String enc = cipher.encrypt(token, hash);
        assertThat(cipher.isEnabled()).isTrue();
        assertThat(enc).startsWith("v1:").doesNotContain(token).hasSizeLessThanOrEqualTo(255);
        assertThat(cipher.decrypt(enc, hash)).contains(token);
    }

    @Test void 같은_토큰도_매번_암호문이_다르다() {
        ShareTokenCipher cipher = new ShareTokenCipher(KEY);
        String token = ShareTokens.generate();
        String hash = ShareTokens.hash(token);
        assertThat(cipher.encrypt(token, hash)).isNotEqualTo(cipher.encrypt(token, hash));
    }

    @Test void 암호문을_한_글자라도_고치면_복호화가_실패한다() {
        ShareTokenCipher cipher = new ShareTokenCipher(KEY);
        String token = ShareTokens.generate();
        String hash = ShareTokens.hash(token);
        byte[] packed = Base64.getDecoder().decode(cipher.encrypt(token, hash).substring(3));
        for (int position : new int[] { 0, 11, 12, packed.length - 1 }) {
            byte[] tampered = packed.clone();
            tampered[position] ^= 1;
            assertThat(cipher.decrypt("v1:" + Base64.getEncoder().encodeToString(tampered), hash)).isEmpty();
        }
    }

    @Test void 다른_해시_다른_키_다른_버전_깨진_값은_복호화되지_않는다() {
        ShareTokenCipher cipher = new ShareTokenCipher(KEY);
        String token = ShareTokens.generate();
        String hash = ShareTokens.hash(token);
        String enc = cipher.encrypt(token, hash);
        assertThat(cipher.decrypt(enc, ShareTokens.hash(ShareTokens.generate()))).isEmpty();
        assertThat(new ShareTokenCipher(OTHER_KEY).decrypt(enc, hash)).isEmpty();
        assertThat(cipher.decrypt("v2:" + enc.substring(3), hash)).isEmpty();
        assertThat(cipher.decrypt("v1:not-base64!!", hash)).isEmpty();
        assertThat(cipher.decrypt("v1:", hash)).isEmpty();
        assertThat(cipher.decrypt(null, hash)).isEmpty();
    }

    @Test void 키가_없거나_틀리면_꺼진_상태로_서버는_뜨고_암호화는_null을_준다() {
        String token = ShareTokens.generate();
        String hash = ShareTokens.hash(token);
        for (String badKey : new String[] { "", "   ", null, "not base64 !!", Base64.getEncoder().encodeToString(new byte[16]) }) {
            ShareTokenCipher cipher = new ShareTokenCipher(badKey);
            assertThat(cipher.isEnabled()).isFalse();
            assertThat(cipher.encrypt(token, hash)).isNull();
            assertThat(cipher.decrypt("v1:AAAA", hash)).isEmpty();
        }
    }

}
