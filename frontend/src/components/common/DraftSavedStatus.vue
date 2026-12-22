<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { relativeTime } from '@/utils/relativeTime'

// 임시저장이 끝날 때마다 보이는 작은 글 "임시저장됨 · 방금 전"(composables/useDraft.ts 의 lastSavedAt).
// 조용한 상태 표시라서 낭독기가 저장할 때마다 읽지 않게 aria-live="off" 로 둔다. 저장한 적이 없으면 아무것도 그리지 않는다.
// 상대 시각은 30초마다 다시 계산한다.
// 첫 저장 때 글이 끼어들어 아래 폼이 밀리지 않게, 글이 없어도 바깥 칸이 한 줄 높이(min-h-5)를 늘 비워 둔다.
interface Props {
  savedAt: number | null
}

const { savedAt } = defineProps<Props>()
const now = ref(new Date())
const timer = setInterval(() => (now.value = new Date()), 30_000)
onBeforeUnmount(() => clearInterval(timer))
const text = computed(() => (savedAt === null ? '' : relativeTime(new Date(savedAt), now.value)))
</script>

<template>
  <div class="flex min-h-5 justify-end">
    <p v-if="savedAt !== null" class="text-xs text-text-muted" aria-live="off">
      임시저장됨 · {{ text }}
    </p>
  </div>
</template>
