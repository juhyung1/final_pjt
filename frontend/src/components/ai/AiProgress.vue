<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AiDots from './AiDots.vue'
import AiWaitStages from './AiWaitStages.vue'

// AI 를 기다리는 모양(12/23 목업 v2): 상자 없이 점 그림 + 지금 하는 일 + 걸리는 시간 안내. 결과가 나올 자리에 작게 둔다.
// 서버가 진행 정도를 주지 않으므로 %나 막대는 그리지 않는다. 요청 중에만 그려서(v-if) 마운트 시점부터 시간을 센다.
interface Props {
  text: string
  /** 3초 뒤부터 보일 문구(AI_STAGES) */
  stages?: readonly string[]
}

const { text, stages = undefined } = defineProps<Props>()

// 30초 넘게 이어지면 기다려 달라는 안내를 보인다.
const SLOW_NOTICE_MS = 30_000
const isSlow = ref(false)
let slowTimer: ReturnType<typeof setTimeout> | undefined
onMounted(() => (slowTimer = setTimeout(() => (isSlow.value = true), SLOW_NOTICE_MS)))
onBeforeUnmount(() => clearTimeout(slowTimer))
</script>

<template>
  <div class="flex items-center gap-4 py-2">
    <AiDots />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <p class="text-sm font-semibold text-ink">{{ text }}</p>
      <AiWaitStages v-if="stages?.length" :stages="stages" />
      <p v-if="isSlow" class="text-xs text-ink-soft">
        오래 걸리고 있어요. 잠시만 더 기다려 주세요.
      </p>
    </div>
    <!-- 중단 버튼 자리 -->
    <slot />
  </div>
</template>
