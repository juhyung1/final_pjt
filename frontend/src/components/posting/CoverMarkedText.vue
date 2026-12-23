<script setup lang="ts">
import type { MarkTone, TextSegment } from '@/features/posting/coverReviewFlow'
import { cn } from '@/utils/cn'

// 첨삭을 받은 글: 고칠 제안은 파랑, 근거 부족은 노랑, 적용한 곳은 초록 형광펜. 남은 표시를 누르면 오른쪽 카드가 바뀐다.
// <button> 은 줄바꿈되면 네모 덩어리가 되어 뒷글을 밀어내므로, 글처럼 흐르는 <mark> 에 버튼 역할과 키보드 동작을 준다.
interface Props {
  segments: TextSegment[]
  activeId: string | null
}

const { segments, activeId } = defineProps<Props>()
const emit = defineEmits<{ (e: 'open', id: string): void }>()

const TONE_CLASSES: Record<MarkTone, string> = {
  suggestion: 'border-primary-600 bg-primary-100/60',
  claim: 'border-amber-400 bg-amber-50',
  applied: 'border-success-600 bg-success-50',
}
const TONE_NAMES: Record<MarkTone, string> = {
  suggestion: '고칠 제안',
  claim: '근거 부족',
  applied: '적용함',
}
const pendingOf = (segment: TextSegment) => segment.marks.filter((m) => m.tone !== 'applied')

/** 두 표시가 겹친 곳은 누를 때마다 번갈아 연다. */
function open(segment: TextSegment) {
  const ids = pendingOf(segment).map((m) => m.id)
  const next = ids[(ids.indexOf(activeId ?? '') + 1) % ids.length]
  if (next) emit('open', next)
}
</script>

<template>
  <p class="text-control leading-loose break-words whitespace-pre-wrap text-ink" aria-label="내 글">
    <template v-for="(segment, i) in segments" :key="i"
      ><mark
        v-if="pendingOf(segment).length"
        role="button"
        tabindex="0"
        :aria-label="`${pendingOf(segment)
          .map((m) => TONE_NAMES[m.tone])
          .join(', ')}: ${segment.text}`"
        :aria-pressed="segment.marks.some((m) => m.id === activeId)"
        :class="
          cn(
            'cursor-pointer border-b-2 box-decoration-clone px-px text-inherit',
            TONE_CLASSES[segment.marks[0]!.tone],
            segment.marks.some((m) => m.id === activeId) && 'ring-2 ring-ink',
          )
        "
        @click="open(segment)"
        @keydown.enter.prevent="open(segment)"
        @keydown.space.prevent="open(segment)"
      >
        {{ segment.text }}</mark
      ><mark
        v-else-if="segment.marks.length"
        :class="cn('border-b-2 box-decoration-clone px-px text-inherit', TONE_CLASSES.applied)"
        >{{ segment.text }}</mark
      ><template v-else>{{ segment.text }}</template></template
    >
  </p>
</template>
