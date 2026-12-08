<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { stageIndexAt } from '@/utils/aiWaitStages'

// 오래 걸리는 AI 요청 중 "지금 무슨 일을 하는지" 짐작할 수 있게 문구를 돌려 보여 준다.
// 이 문구는 서버의 실제 진행 단계가 아니라 경과 시간으로만 바뀐다(시간 기반 안내): 3초 뒤 첫 문구, 이후 4초마다 다음 문구, 마지막에서 멈춤.
// 요청이 진행되는 동안에만 그려 두면(v-if) 마운트 시점부터 시간을 센다. 스크린리더에는 문구가 바뀔 때 정중하게(polite) 읽힌다.
interface Props {
  stages: readonly string[]
}

const { stages } = defineProps<Props>()

const TICK_MS = 500
const index = ref(-1)
let startedAt = 0
let timer: ReturnType<typeof setInterval> | undefined

function tick() {
  index.value = stageIndexAt(Date.now() - startedAt, stages.length)
  if (index.value >= stages.length - 1) clearInterval(timer)
}

onMounted(() => {
  startedAt = Date.now()
  timer = setInterval(tick, TICK_MS)
})
onBeforeUnmount(() => clearInterval(timer))

const text = computed(() => (index.value >= 0 ? (stages[index.value] ?? '') : ''))
</script>

<template>
  <div class="min-h-5 text-xs text-ink-soft" aria-live="polite">
    <Transition name="fade" mode="out-in">
      <p v-if="text" :key="text">{{ text }}…</p>
    </Transition>
  </div>
</template>
