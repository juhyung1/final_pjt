<script setup lang="ts">
import { VISIBLE_POINTS } from '@/api/analysisTimeline'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import { useAnalysisTimeline } from '@/features/analysis/composables/useAnalysisTimeline'
import TimelineChart from './TimelineChart.vue'
import TimelineCompare from './TimelineCompare.vue'
import TimelineTable from './TimelineTable.vue'

// S-16 "변화 흐름" 카드 (JL10 확장, 방식 A). 직무 하나의 두 축 점수를 분석 기간 끝 날짜 순서로 잇는 선 그래프와 같은 내용의 표.
// 분석 이력(GET /analyses)과 실험 목록(GET /experiments)을 읽어 이 화면에서 계산한다. 새 API·차트 라이브러리는 없다.
// 점수 순위·4분면 이름·"좋아졌어요" 같은 평가 문구는 쓰지 않는다. 읽기·계산은 useAnalysisTimeline 이 맡는다.
interface Props {
  jobRoleId: number
  jobRoleName?: string
  experimentId?: number | string | null
  /** 회고 뒤 재분석이 끝나면 값이 바뀐다. 바뀌면 카드도 다시 읽는다. */
  afterSnapshotId?: number | null
}

const {
  jobRoleId,
  jobRoleName = '',
  experimentId = null,
  afterSnapshotId = null,
} = defineProps<Props>()

const { loading, error, loaded, truncated, timeline, load } = useAnalysisTimeline(
  () => jobRoleId,
  () => experimentId,
  () => afterSnapshotId,
)

const NOTICE =
  'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-row bg-surface-soft px-3 py-2 text-sm text-ink'
</script>

<template>
  <BaseCard :title="`${jobRoleName || '직무'} 변화 흐름`">
    <BaseSkeletonList v-if="loading && !loaded" :count="1" item-class="h-441 md:h-260 lg:h-233" />

    <div
      v-else-if="error && !loaded"
      class="flex flex-col items-center gap-3 px-4 py-6 text-center"
      role="alert"
    >
      <p class="text-danger-ink">{{ error.message || '변화 흐름을 불러오지 못했어요.' }}</p>
      <p v-if="error.requestId" class="text-sm text-ink-muted">문의 번호 {{ error.requestId }}</p>
      <BaseButton variant="secondary" :loading="loading" loading-text="불러오는 중…" @click="load"
        >다시 불러오기</BaseButton
      >
    </div>

    <p v-else-if="loaded && !timeline.points.length" class="text-ink-muted">
      비교할 이전 분석이 아직 없어요. 이 직무가 들어간 분석이 쌓이면 흐름이 보여요.
    </p>

    <template v-else-if="loaded">
      <p class="text-sm text-ink-muted">
        최근 {{ timeline.points.length }}번의 분석 · 가로는 분석 기간의 끝 날짜 순서예요.
      </p>

      <p v-if="error" :class="NOTICE" role="alert">
        다시 불러오지 못해서 이전에 불러온 내용을 보여 드려요.
        <BaseButton
          size="sm"
          variant="secondary"
          :loading="loading"
          loading-text="불러오는 중…"
          @click="load"
        >
          다시 불러오기
        </BaseButton>
      </p>

      <p v-if="timeline.plotted < 2" :class="NOTICE" role="status">
        {{
          timeline.plotted === 1
            ? '분석이 2번 이상 쌓이면 흐름이 보여요.'
            : '비교할 이전 점수가 아직 없어요.'
        }}
      </p>

      <TimelineChart
        v-if="timeline.plotted >= 1"
        :points="timeline.points"
        :job-role-name="jobRoleName"
      />

      <TimelineCompare v-if="timeline.plotted >= 1" :points="timeline.points" />

      <p v-if="timeline.periodsDiffer" :class="NOTICE" role="note">
        분석 기간이 달라서 점수를 단순히 견주기 어려울 수 있어요.
      </p>

      <details>
        <summary class="w-fit cursor-pointer text-label font-semibold text-primary-600">
          표로 보기
        </summary>
        <TimelineTable class="mt-3" :points="timeline.points" :job-role-name="jobRoleName" />
      </details>

      <p v-if="timeline.hiddenCount > 0" class="text-sm text-ink-muted">
        더 오래된 분석 {{ timeline.hiddenCount }}건은 보이지 않아요. 최근 {{ VISIBLE_POINTS }}번만
        보여 드려요.
      </p>
      <p v-if="truncated" class="text-sm text-ink-muted">
        분석이 많아서 가장 오래된 일부는 불러오지 못했어요.
      </p>
    </template>
  </BaseCard>
</template>
