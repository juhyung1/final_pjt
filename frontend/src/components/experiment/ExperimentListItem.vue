<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import ExperimentStatusBadge from '@/components/experiment/ExperimentStatusBadge.vue'
import type { Experiment } from '@/types/experiment'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import { markViewTransition, viewTransitionName } from '@/composables/useViewTransition'
import { experimentSummary } from '@/utils/experimentSummary'

// S-13 목록의 실험 한 줄(Figma "실험 / 계획"·"진행 중"·"완료"·"중단": 안쪽 여백 24, 간격 24, 모서리 12).
// 왼쪽 상태 표시, 가운데 제목(Jalnan Gothic 21px)과 파란 보조 줄, 오른쪽 이동 버튼. 진행 중만 파란 "이어서 하기"이고
// 계획·중단은 "실험 상세", 완료는 "회고 보기"(S-15)로 간다. 제목도 상세(S-14)로 가는 링크다.
interface Props {
  item: Experiment
}

const props = defineProps<Props>()

// 카드를 누르면 제목이 상세 제목으로 이어지게 이름을 붙인다(실험 상세로 갈 때만 쓰인다)
function onOpen(e: MouseEvent) {
  markViewTransition(
    e.currentTarget as Element,
    viewTransitionName('experiment', props.item.id),
    'ExperimentDetail',
  )
}

// 마우스를 올리거나 초점이 들어오면 상세 화면 코드를 미리 받아 둔다
const { prefetch } = useRoutePrefetch()

const detail = computed<RouteLocationRaw>(() => ({
  name: 'ExperimentDetail',
  params: { id: props.item.id },
}))
const action = computed(() => {
  if (props.item.status === 'IN_PROGRESS') {
    return { label: '이어서 하기', variant: 'primary' as const, to: detail.value }
  }
  if (props.item.status === 'COMPLETED') {
    return {
      label: '회고 보기',
      variant: 'plain' as const,
      to: { name: 'ExperimentRetro', params: { id: props.item.id } } as RouteLocationRaw,
    }
  }
  return { label: '실험 상세', variant: 'plain' as const, to: detail.value }
})
</script>

<template>
  <article
    class="flex flex-col items-start gap-6 rounded-lg border border-border bg-neutral-0 p-6 transition duration-fast ease-out-soft hover:-translate-y-0.5 hover:shadow-sm sm:flex-row sm:items-center"
    @click.capture="onOpen"
    @mouseenter="prefetch(detail)"
    @focusin="prefetch(detail)"
  >
    <!-- 폭을 맞춰 줄마다 제목 시작 위치가 같게 한다 -->
    <ExperimentStatusBadge class="shrink-0 sm:w-21" size="md" :status="item.status" />
    <div class="flex min-w-0 flex-1 flex-col gap-1.5 wrap-anywhere">
      <h2 class="m-0 font-heading text-title-md text-neutral-900">
        <RouterLink class="text-inherit no-underline" :to="detail">{{ item.task }}</RouterLink>
      </h2>
      <p class="m-0 text-sm text-primary-800">{{ experimentSummary(item) }}</p>
    </div>
    <BaseButton :variant="action.variant" size="lg" :to="action.to">
      {{ action.label }}
    </BaseButton>
  </article>
</template>
