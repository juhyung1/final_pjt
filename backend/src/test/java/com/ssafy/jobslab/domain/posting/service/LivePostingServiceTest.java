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
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.posting.dto.LivePostingItem;
import com.ssafy.jobslab.domain.posting.dto.LivePostingResponse;
import com.ssafy.jobslab.global.client.publicdata.PublicDataException;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitmentClient;
import com.ssafy.jobslab.global.error.ApiException;

class LivePostingServiceTest {

	private final PublicRecruitmentClient client = mock(PublicRecruitmentClient.class);
	// 서버 시간대가 UTC 여도 fetchedAt 이 서울 시각인지 보려고 UTC 시계를 쓴다. 나노초도 일부러 넣는다.
	private final MutableClock clock = new MutableClock(Instant.parse("2026-12-01T03:00:00.987654321Z"));
	private final LivePostingService service = new LivePostingService(client, clock);

	private static PublicRecruitment posting(long id, String title, String inst, LocalDate end) {
		return new PublicRecruitment(id, title, inst, "정규직, 무기계약직", "신입", "서울,충남", LocalDate.of(2026, 12, 1), end,
				"https://x");
	}

	private final PublicRecruitment late = posting(1, "전산직 채용", "한국A공단", LocalDate.of(2026, 12, 20));
	private final PublicRecruitment soon = posting(2, "정보보안 채용", "한국B공사", LocalDate.of(2026, 12, 5));
	private final PublicRecruitment noEnd = posting(3, "IT 상시채용", "전산원", null);

	private static List<Long> ids(LivePostingResponse response) {
		return response.content().stream().map(LivePostingItem::id).toList();
	}

	@Test
	void 마감_임박순으로_주고_키워드는_제목과_기관에서_찾는다() {
		given(client.fetchOngoing()).willReturn(List.of(late, noEnd, soon));

		assertThat(ids(service.getLivePostings(null))).containsExactly(2L, 1L, 3L);
		assertThat(ids(service.getLivePostings(" 전산 "))).containsExactly(1L, 3L);
		assertThat(ids(service.getLivePostings("it"))).containsExactly(3L);
	}

	@Test
	void 고용형태와_지역은_배열로_주고_fetchedAt은_서울_시각_초_단위다() {
		given(client.fetchOngoing()).willReturn(List.of(late));

		LivePostingResponse response = service.getLivePostings(null);

		LivePostingItem item = response.content().getFirst();
		assertThat(item.hireTypes()).containsExactly("정규직", "무기계약직");
		assertThat(item.regions()).containsExactly("서울", "충남");
		assertThat(response.fetchedAt()).isEqualTo(LocalDateTime.of(2026, 12, 1, 12, 0, 0));
		assertThat(LivePostingService.splitList(null)).isEmpty();
		assertThat(LivePostingService.splitList(" , ")).isEmpty();
	}

	@Test
	void 한_건_찾기는_목록과_같은_캐시를_본다() {
		given(client.fetchOngoing()).willReturn(List.of(late, soon));

		service.getLivePostings(null);
		LivePostingService.Lookup found = service.lookup(2);
		LivePostingService.Lookup missing = service.lookup(99);

		assertThat(found.posting()).isEqualTo(soon);
		assertThat(found.fetchedAt()).isEqualTo(LocalDateTime.of(2026, 12, 1, 12, 0, 0));
		assertThat(found.stale()).isFalse();
		assertThat(missing.posting()).isNull();
		verify(client, times(1)).fetchOngoing();
	}

	@Test
	void 한_건_찾기도_받은_적이_없으면_503이다() {
		given(client.fetchOngoing()).willThrow(new PublicDataException("실패"));

		assertThatThrownBy(() -> service.lookup(1)).isInstanceOf(ApiException.class)
				.hasFieldOrPropertyWithValue("code", "LIVE_POSTINGS_UNAVAILABLE");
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
	void 갱신에_실패하면_마지막_성공_데이터를_stale로_주고_1분은_다시_부르지_않는다() {
		given(client.fetchOngoing()).willReturn(List.of(late)).willThrow(new PublicDataException("실패"));
		LivePostingResponse first = service.getLivePostings(null);

		clock.advance(Duration.ofMinutes(11));
		LivePostingResponse second = service.getLivePostings(null);

		assertThat(second.stale()).isTrue();
		assertThat(ids(second)).containsExactly(1L);
		assertThat(second.fetchedAt()).isEqualTo(first.fetchedAt());

		clock.advance(Duration.ofSeconds(30));
		assertThat(service.getLivePostings(null).stale()).isTrue();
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
		assertThat(ids(recovered)).containsExactly(2L);
	}

	@Test
	void 한_번도_성공하지_못하면_503이고_1분은_다시_부르지_않는다() {
		given(client.fetchOngoing()).willThrow(new PublicDataException("실패"));

		assertThatThrownBy(() -> service.getLivePostings(null))
				.isInstanceOfSatisfying(ApiException.class, e -> {
					assertThat(e.getStatus().value()).isEqualTo(503);
					assertThat(e.getCode()).isEqualTo("LIVE_POSTINGS_UNAVAILABLE");
				});
		clock.advance(Duration.ofSeconds(59));
		assertThatThrownBy(() -> service.getLivePostings(null)).isInstanceOf(ApiException.class);
		verify(client, times(1)).fetchOngoing();

		clock.advance(Duration.ofSeconds(2));
		assertThatThrownBy(() -> service.getLivePostings(null)).isInstanceOf(ApiException.class);
		verify(client, times(2)).fetchOngoing();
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
			return ZoneOffset.UTC;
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
