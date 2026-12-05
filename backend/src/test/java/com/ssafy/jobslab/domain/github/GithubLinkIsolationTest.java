package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * 결정 5번: GitHub 링크는 S-08 에 표시만 하고 분석 점수·AI 브리핑·공유 화면에는 넣지 않는다. 링크를 읽는 코드가 새로 생기면 분석·AI 입력이
 * 링크 때문에 달라질 수 있으므로, 운영 코드(src/main)에서 evidence_link 를 건드리는 파일을 허용 목록으로 못 박는다.
 * 허용: 링크 기능 자신(domain/github, mapper/github)과 지우기만 하는 두 곳(경험 삭제 ExperienceService, 탈퇴 WithdrawalService).
 * 다른 곳(분석·AI·공유·홈·팀 …)이 이 테이블이나 링크 서비스를 쓰면 이 테스트가 실패한다. 그때는 설계 결정 5번을 먼저 다시 본다.
 */
class GithubLinkIsolationTest {

    static final Path MAIN = Path.of("src", "main");
    static final List<String> MARKERS = List.of("evidence_link", "evidencelink", "githublink", "github-links", "github_link");
    static final List<String> ALLOWED = List.of(
            "src/main/java/com/ssafy/jobslab/domain/github/",
            "src/main/resources/mapper/github/",
            "src/main/java/com/ssafy/jobslab/domain/experience/ExperienceService.java",
            "src/main/java/com/ssafy/jobslab/domain/auth/WithdrawalService.java");

    static String slash(Path path) { return path.toString().replace('\\', '/'); }

    static List<String> filesMentioningLinks() throws IOException {
        try (Stream<Path> walk = Files.walk(MAIN)) {
            return walk.filter(Files::isRegularFile).filter(p -> {
                String name = p.getFileName().toString();
                return name.endsWith(".java") || name.endsWith(".xml") || name.endsWith(".yml") || name.endsWith(".yaml") || name.endsWith(".sql") || name.endsWith(".properties");
            }).filter(p -> {
                try {
                    String text = Files.readString(p, StandardCharsets.UTF_8).toLowerCase();
                    return MARKERS.stream().anyMatch(text::contains);
                } catch (IOException ex) { throw new IllegalStateException(ex); }
            }).map(GithubLinkIsolationTest::slash).sorted().toList();
        }
    }

    @Test void 링크_테이블을_건드리는_운영_코드는_링크_기능과_지우기_두_곳뿐이다() throws IOException {
        List<String> found = filesMentioningLinks();
        // 경로를 잘못 읽어 아무것도 못 찾고 통과하는 것을 막는다
        assertThat(found).contains("src/main/java/com/ssafy/jobslab/domain/github/service/GithubLinkService.java",
                "src/main/java/com/ssafy/jobslab/domain/experience/ExperienceService.java",
                "src/main/java/com/ssafy/jobslab/domain/auth/WithdrawalService.java");
        List<String> outside = found.stream().filter(f -> ALLOWED.stream().noneMatch(f::startsWith)).toList();
        assertThat(outside).as("분석·AI·공유 코드가 GitHub 링크를 읽으면 점수·브리핑이 링크 때문에 달라질 수 있다(결정 5번)").isEmpty();
    }

    @Test void 분석_AI_공유_코드_폴더는_링크를_전혀_언급하지_않는다() throws IOException {
        List<String> found = filesMentioningLinks();
        for (String area : List.of("domain/analysis/", "domain/ai/", "domain/share/", "domain/home/", "domain/experiment/", "domain/checkin/", "mapper/analysis/", "mapper/ai/", "mapper/share/")) {
            assertThat(found.stream().filter(f -> f.contains(area)).toList()).as(area).isEmpty();
        }
    }

}
