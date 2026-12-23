<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import ExperimentStatusBadge from '@/components/experiment/ExperimentStatusBadge.vue'
import type { Experiment } from '@/types/experiment'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import { markViewTransition, viewTransitionName } from '@/composables/useViewTransition'
import { experimentSummary } from '@/utils/experimentSummary'

// S-13 목록의 실험 카드 하나(12/23 사용자 결정): 왼쪽 제목과 한 줄 설명, 오른쪽 상태. 카드 어디를 눌러도 상세(S-14)로 간다.
// 회고 보기·이어서 하기 같은 동작은 상세 화면이 맡는다.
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

const summary = computed(() => experimentSummary(props.item))
const detail = computed<RouteLocationRaw>(() => ({
  name: 'ExperimentDetail',
  params: { id: props.item.id },
}))
</script>

<template>
  <article
    class="relative flex items-center gap-4 rounded-lg border border-line-card bg-surface px-4.5 py-3.5 transition duration-fast ease-out-soft hover:-translate-y-0.5 hover:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-600"
    @click.capture="onOpen"
    @mouseenter="prefetch(detail)"
    @focusin="prefetch(detail)"
  >
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <h2 class="m-0 text-md font-semibold text-ink">
        <RouterLink
          class="line-clamp-1 text-inherit no-underline after:absolute after:inset-0 focus-visible:outline-none max-md:line-clamp-2"
          :to="detail"
          >{{ item.task }}</RouterLink
        >
      </h2>
      <p v-if="summary" class="m-0 truncate text-sm text-ink-soft">{{ summary }}</p>
    </div>
    <ExperimentStatusBadge class="shrink-0" :status="item.status" />
  </article>
</template>
