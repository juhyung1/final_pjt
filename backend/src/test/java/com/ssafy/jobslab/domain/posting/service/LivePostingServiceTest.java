package com.ssafy.jobslab.domain.posting.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.posting.dto.LivePostingResponse;
import com.ssafy.jobslab.global.client.publicdata.PublicDataException;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitmentClient;
import com.ssafy.jobslab.global.error.ApiException;

class LivePostingServiceTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final PublicRecruitmentClient client = mock(PublicRecruitmentClient.class);
	private final MutableClock clock = new MutableClock(Instant.parse("2026-12-01T03:00:00Z"));
	private final LivePostingService service = new LivePostingService(client, clock);

	private static PublicRecruitment posting(long id, String title, String inst, LocalDate end) {
		return new PublicRecruitment(id, title, inst, "정규직", "신입", "서울", LocalDate.of(2026, 12, 1), end, "https://x");
	}

	private final PublicRecruitment late = posting(1, "전산직 채용", "한국A공단", LocalDate.of(2026, 12, 20));
	private final PublicRecruitment soon = posting(2, "정보보안 채용", "한국B공사", LocalDate.of(2026, 12, 5));
	private final PublicRecruitment noEnd = posting(3, "IT 상시채용", "전산원", null);

	@Test
	void 마감_임박순으로_주고_키워드는_제목과_기관에서_찾는다() {
		given(client.fetchOngoing()).willReturn(List.of(late, noEnd, soon));

		assertThat(service.getLivePostings(null).content()).containsExactly(soon, late, noEnd);
		assertThat(service.getLivePostings(" 전산 ").content()).containsExactly(late, noEnd);
		assertThat(service.getLivePostings("it").content()).containsExactly(noEnd);
	}

	@Test
	void 십분_안에는_다시_부르지_않는다() {
		given(client.fetchOngoing()).willReturn(List.of(late));

		service.getLivePostings(null);
		clock.advance(Duration.ofMinutes(9));
		service.getLivePostings("전산");
		verify(client, times(1)).fetchOngoing();

		clock.advance(Duration.ofMinutes(2));
		service.getLivePostings(null);
		verify(client, times(2)).fetchOngoing();
	}

	@Test
	void 갱신에_실패하면_마지막_성공_데이터를_stale로_준다() {
		given(client.fetchOngoing()).willReturn(List.of(late)).willThrow(new PublicDataException("실패"));
		LivePostingResponse first = service.getLivePostings(null);

		clock.advance(Duration.ofMinutes(11));
		LivePostingResponse second = service.getLivePostings(null);

		assertThat(second.stale()).isTrue();
		assertThat(second.content()).containsExactly(late);
		assertThat(second.fetchedAt()).isEqualTo(first.fetchedAt());
		assertThat(first.fetchedAt()).isEqualTo(java.time.LocalDateTime.of(2026, 12, 1, 12, 0));

		// 실패 직후 1분은 다시 부르지 않는다.
		service.getLivePostings(null);
		verify(client, times(2)).fetchOngoing();
	}

	@Test
	void stale_상태에서_다시_성공하면_최신으로_돌아온다() {
		given(client.fetchOngoing()).willReturn(List.of(late)).willThrow(new PublicDataException("실패"))
				.willReturn(List.of(soon));
		service.getLivePostings(null);
		clock.advance(Duration.ofMinutes(11));
		service.getLivePostings(null);

		clock.advance(Duration.ofMinutes(2));
		LivePostingResponse recovered = service.getLivePostings(null);

		assertThat(recovered.stale()).isFalse();
		assertThat(recovered.content()).containsExactly(soon);
	}

	@Test
	void 한_번도_성공하지_못하면_503() {
		given(client.fetchOngoing()).willThrow(new PublicDataException("실패"));

		assertThatThrownBy(() -> service.getLivePostings(null))
				.isInstanceOfSatisfying(ApiException.class, e -> {
					assertThat(e.getStatus().value()).isEqualTo(503);
					assertThat(e.getCode()).isEqualTo("LIVE_POSTINGS_UNAVAILABLE");
				});
	}

	private static final class MutableClock extends Clock {

		private Instant now;

		MutableClock(Instant now) {
			this.now = now;
		}

		void advance(Duration d) {
			now = now.plus(d);
		}

		@Override
		public ZoneId getZone() {
			return SEOUL;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return now;
		}

	}

}
