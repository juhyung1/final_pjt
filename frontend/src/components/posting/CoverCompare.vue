<script setup lang="ts">
import { computed } from 'vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { useCoverReviewFlow } from '@/features/posting/composables/useCoverReviewFlow'
import { countChars } from '@/features/posting/coverReviewFlow'
import { cn } from '@/utils/cn'
import { diffText } from '@/utils/textDiff'

// 처음과 비교: 처음 글과 고친 글을 나란히(좁은 화면은 위아래) 놓고, 아래에 되돌리기와 이 화면에서 만든 버전 기록을 둔다.
interface Props {
  text: string
  flow: ReturnType<typeof useCoverReviewFlow>
}

const { text, flow } = defineProps<Props>()
const { versions, isChanged } = flow
const diff = computed(() => diffText(flow.original.value, text))
</script>

<template>
  <div class="flex flex-col gap-6">
    <p v-if="!isChanged" class="text-sm text-ink-muted" role="status">
      아직 바뀐 곳이 없어요. 제안을 적용하면 여기에 표시돼요.
    </p>
    <div class="grid gap-6 md:grid-cols-2">
      <section class="flex min-w-0 flex-col gap-2" aria-label="처음 글">
        <h3 class="text-xs text-ink-muted">처음 글</h3>
        <p class="text-body-md leading-loose break-words whitespace-pre-wrap text-ink-soft">
          <span
            v-for="(seg, i) in diff.before"
            :key="i"
            :class="cn(seg.changed && 'bg-danger-50 text-danger-700 line-through')"
            >{{ seg.text }}</span
          >
        </p>
      </section>
      <section class="flex min-w-0 flex-col gap-2" aria-label="고친 글">
        <h3 class="text-xs text-primary-600">고친 글</h3>
        <p class="text-body-md leading-loose break-words whitespace-pre-wrap text-ink">
          <span
            v-for="(seg, i) in diff.after"
            :key="i"
            :class="cn(seg.changed && 'bg-success-50 font-semibold text-success-600')"
            >{{ seg.text }}</span
          >
        </p>
      </section>
    </div>

    <section class="flex flex-col gap-1 border-t border-line-soft pt-4" aria-label="버전 기록">
      <header class="flex flex-wrap items-baseline justify-between gap-2">
        <h3 class="text-sm font-semibold text-ink">
          버전 기록
          <span class="text-xs font-normal text-ink-muted">이 화면을 벗어나면 사라져요</span>
        </h3>
        <BaseTextButton
          v-if="isChanged"
          size="sm"
          tone="danger"
          aria-label="처음 글로 되돌리기"
          @click="flow.revertAll"
          >모두 되돌리기</BaseTextButton
        >
      </header>
      <ul class="divide-y divide-line-soft">
        <li
          v-for="v in [...versions].reverse()"
          :key="v.id"
          class="flex items-center justify-between gap-3 py-2.5 text-sm text-ink"
        >
          <span class="min-w-0 break-words"
            >{{ v.label }}
            <span class="text-xs text-ink-muted">{{ countChars(v.text).withSpaces }}자</span></span
          >
          <span v-if="v.text === text" class="text-xs text-ink-muted">현재</span>
          <BaseTextButton
            v-else
            size="sm"
            :aria-label="`${v.label} 버전으로 되돌리기`"
            @click="flow.restore(v.id)"
            >이 버전으로</BaseTextButton
          >
        </li>
      </ul>
    </section>
  </div>
</template>
