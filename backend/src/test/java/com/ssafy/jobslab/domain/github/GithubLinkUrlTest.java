package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.github.service.GithubLinkUrl;
import com.ssafy.jobslab.domain.github.service.GithubLinkUrl.Parsed;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * GitHub 링크 주소 규칙(GithubLinkUrl)을 예시표로 확인한다. 예시표 src/test/resources/github-url-cases.json 은 프런트
 * githubLinkRules.js 의 parseGithubUrl 테스트(frontend/tests/github-link-rules.test.mjs)도 읽는다. 둘이 같은 표로 맞춰져 규칙이 어긋나지 않는다.
 * 표를 고칠 때는 두 쪽 규칙을 함께 본다.
 */
class GithubLinkUrlTest {

    static JsonNode cases() throws Exception {
        try (InputStream in = GithubLinkUrlTest.class.getResourceAsStream("/github-url-cases.json")) {
            assertThat(in).as("예시표 github-url-cases.json").isNotNull();
            return JsonMapper.builder().build().readTree(in);
        }
    }

    static Optional<Parsed> parse(JsonNode input) {
        return GithubLinkUrl.parse(input.isNull() ? null : input.asString());
    }

    @Test void 예시표의_모든_주소가_표대로_받아지거나_거부된다() throws Exception {
        List<String> wrong = new ArrayList<>();
        int valid = 0;
        int invalid = 0;
        for (JsonNode c : cases()) {
            Optional<Parsed> parsed = parse(c.get("input"));
            String label = c.get("note").asString() + " <" + c.get("input") + ">";
            if (c.get("valid").asBoolean()) {
                valid++;
                if (parsed.isEmpty()) { wrong.add("받아야 하는데 거부: " + label); continue; }
                Parsed p = parsed.get();
                JsonNode number = c.get("number");
                boolean same = p.kind().equals(c.get("kind").asString()) && p.owner().equals(c.get("owner").asString())
                        && p.repo().equals(c.get("repo").asString()) && p.url().equals(c.get("url").asString())
                        && (number.isNull() ? p.number() == null : p.number() != null && p.number() == number.asInt());
                if (!same) wrong.add("정규화 결과가 다름: " + label + " -> " + p);
            } else {
                invalid++;
                if (parsed.isPresent()) wrong.add("거부해야 하는데 받음: " + label + " -> " + parsed.get());
            }
        }
        assertThat(wrong).isEmpty();
        // 표가 비었거나 한쪽으로 쏠리지 않았는지(경로를 잘못 읽어 아무것도 확인하지 못하는 것을 막는다)
        assertThat(valid).isGreaterThanOrEqualTo(20);
        assertThat(invalid).isGreaterThanOrEqualTo(50);
    }

    @Test void 정규화한_주소는_다시_넣어도_그대로이고_저장하는_주소는_300자를_넘지_않는다() throws Exception {
        for (JsonNode c : cases()) {
            if (!c.get("valid").asBoolean()) continue;
            Parsed first = parse(c.get("input")).orElseThrow();
            Parsed again = GithubLinkUrl.parse(first.url()).orElseThrow();
            assertThat(again).isEqualTo(first);
            assertThat(first.url().length()).isLessThanOrEqualTo(GithubLinkUrl.MAX_LENGTH);
            assertThat(first.url()).startsWith("https://github.com/").doesNotContain("?", "#", " ").doesNotEndWith("/").doesNotEndWith(".git");
        }
    }

    @Test void 종류는_REPO와_PR뿐이고_번호는_PR일_때만_있다() throws Exception {
        for (JsonNode c : cases()) {
            if (!c.get("valid").asBoolean()) continue;
            Parsed p = parse(c.get("input")).orElseThrow();
            assertThat(p.kind()).isIn(GithubLinkUrl.KIND_REPO, GithubLinkUrl.KIND_PR);
            assertThat(p.number() != null).isEqualTo(GithubLinkUrl.KIND_PR.equals(p.kind()));
        }
    }

    @Test void null과_빈_값과_아주_긴_값은_거부한다() {
        assertThat(GithubLinkUrl.parse(null)).isEmpty();
        assertThat(GithubLinkUrl.parse("")).isEmpty();
        assertThat(GithubLinkUrl.parse("https://github.com/a/b?" + "x".repeat(100_000))).isEmpty();
    }

}
