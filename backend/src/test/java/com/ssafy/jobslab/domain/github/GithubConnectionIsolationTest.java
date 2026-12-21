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
 * 결정 4번: 연결에는 토큰을 저장하지 않고 공개 로그인 이름만 남긴다. 그 이름이 분석 점수·AI 브리핑·공유 화면에 흘러들어가면 안 된다
 * (GitHub 정보는 점수·AI 에 넣지 않는다, 결정 5번). 운영 코드(src/main)에서 oauth_account 나 GitHub 연결 코드를 건드리는 파일을 허용 목록으로 못 박는다.
 * 허용: 연결 기능 자신(domain/github, mapper/github, global/client/github), 지우기만 하는 탈퇴(WithdrawalService), 키 이름만 보는 시작 점검(ExternalApiKeyChecker),
 * 설정 한 줄(application.yml). 다른 곳이 이 표나 연결 서비스를 쓰면 이 테스트가 실패한다. 그때는 설계 결정 4·5번을 먼저 다시 본다.
 * 또 토큰을 코드에서 저장·기록할 자리를 만들지 않도록, 연결 코드에 토큰을 DB 로 보내는 칸(access_token 열)이 없음을 본다.
 */
class GithubConnectionIsolationTest {

    static final Path MAIN = Path.of("src", "main");
    static final List<String> MARKERS = List.of("oauth_account", "githubconnection", "githuboauth", "github.oauth", "app.github");
    static final List<String> ALLOWED = List.of(
            "src/main/java/com/ssafy/jobslab/domain/github/",
            // 구글 로그인(12/21)은 같은 표에 provider='GOOGLE' 로그인 연결을 둔다. 로그인·가입·탈퇴 재인증만 하고 분석·AI·공유에 쓰지 않는다
            "src/main/java/com/ssafy/jobslab/domain/auth/google/",
            "src/main/java/com/ssafy/jobslab/global/client/google/",
            "src/main/resources/mapper/github/",
            "src/main/java/com/ssafy/jobslab/global/client/github/",
            "src/main/java/com/ssafy/jobslab/domain/auth/WithdrawalService.java",
            "src/main/java/com/ssafy/jobslab/global/config/ExternalApiKeyChecker.java",
            "src/main/resources/application.yml");

    static String slash(Path path) { return path.toString().replace('\\', '/'); }

    static List<String> filesMentioningConnection() throws IOException {
        try (Stream<Path> walk = Files.walk(MAIN)) {
            return walk.filter(Files::isRegularFile).filter(p -> {
                String name = p.getFileName().toString();
                return name.endsWith(".java") || name.endsWith(".xml") || name.endsWith(".yml") || name.endsWith(".yaml") || name.endsWith(".sql") || name.endsWith(".properties");
            }).filter(p -> {
                try {
                    String text = Files.readString(p, StandardCharsets.UTF_8).toLowerCase();
                    return MARKERS.stream().anyMatch(text::contains);
                } catch (IOException ex) { throw new IllegalStateException(ex); }
            }).map(GithubConnectionIsolationTest::slash).sorted().toList();
        }
    }

    @Test void 연결_표를_건드리는_운영_코드는_연결_기능과_탈퇴_정리뿐이다() throws IOException {
        List<String> found = filesMentioningConnection();
        // 경로를 잘못 읽어 아무것도 못 찾고 통과하는 것을 막는다
        assertThat(found).contains("src/main/java/com/ssafy/jobslab/domain/github/service/GithubConnectionService.java",
                "src/main/java/com/ssafy/jobslab/domain/auth/WithdrawalService.java", "src/main/resources/mapper/github/GithubConnectionMapper.xml");
        List<String> outside = found.stream().filter(f -> ALLOWED.stream().noneMatch(f::startsWith)).toList();
        assertThat(outside).as("분석·AI·공유 코드가 GitHub 연결 정보를 읽으면 점수·브리핑이 연결 때문에 달라질 수 있다(결정 4·5번)").isEmpty();
    }

    @Test void 분석_AI_공유_코드_폴더는_연결을_전혀_언급하지_않는다() throws IOException {
        List<String> found = filesMentioningConnection();
        for (String area : List.of("domain/analysis/", "domain/ai/", "domain/share/", "domain/home/", "domain/experiment/", "domain/checkin/", "mapper/analysis/", "mapper/ai/", "mapper/share/")) {
            assertThat(found.stream().filter(f -> f.contains(area)).toList()).as(area).isEmpty();
        }
    }

    @Test void 연결_코드는_토큰을_담는_칸이나_열을_두지_않는다() throws IOException {
        String schema = Files.readString(Path.of("..", "schema.sql"), StandardCharsets.UTF_8);
        String table = schema.lines().filter(line -> line.contains("CREATE TABLE oauth_account")).findFirst().orElseThrow().toLowerCase();
        assertThat(table).as("oauth_account 에는 토큰 열이 없다(결정 4번 (a))").doesNotContain("token");
        for (String path : List.of("src/main/java/com/ssafy/jobslab/domain/github/dto/GithubConnectionDtos.java", "src/main/resources/mapper/github/GithubConnectionMapper.xml")) {
            assertThat(Files.readString(Path.of(path), StandardCharsets.UTF_8).toLowerCase()).as(path).doesNotContain("token");
        }
    }

}
