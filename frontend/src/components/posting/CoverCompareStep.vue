<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { cn } from '@/utils/cn'
import { diffText } from '@/utils/textDiff'

// 자소서 첨삭 2단계: 처음 글과 지금 글을 나란히(좁은 화면은 위아래) 놓고 바뀐 곳에 색을 칠한다.
interface Props {
  original: string
  revised: string
}

const props = defineProps<Props>()
defineEmits<{ (e: 'confirm'): void; (e: 'revert'): void; (e: 'edit'): void }>()
const diff = computed(() => diffText(props.original, props.revised))
const isSame = computed(() => props.original === props.revised)
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="isSame" class="text-sm text-text-muted" role="status">
      아직 바뀐 곳이 없어요. 1단계에서 제안을 적용하면 여기에 표시돼요.
    </p>
    <div class="grid gap-4 lg:grid-cols-2">
      <section class="flex min-w-0 flex-col gap-2" aria-label="처음 글">
        <h3 class="text-sm font-semibold text-ink">처음 글</h3>
        <p
          class="rounded-row bg-neutral-50 p-4 text-sm leading-7 break-words whitespace-pre-wrap text-ink"
        >
          <span
            v-for="(seg, i) in diff.before"
            :key="i"
            :class="cn(seg.changed && 'bg-danger-50 text-danger-700 line-through')"
            >{{ seg.text }}</span
          >
        </p>
      </section>
      <section class="flex min-w-0 flex-col gap-2" aria-label="고친 글">
        <h3 class="text-sm font-semibold text-ink">고친 글</h3>
        <p
          class="rounded-row bg-neutral-50 p-4 text-sm leading-7 break-words whitespace-pre-wrap text-ink"
        >
          <span
            v-for="(seg, i) in diff.after"
            :key="i"
            :class="cn(seg.changed && 'bg-primary-50 font-semibold text-primary-700')"
            >{{ seg.text }}</span
          >
        </p>
      </section>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <BaseButton @click="$emit('confirm')">이대로 확정</BaseButton>
      <BaseButton variant="secondary" :disabled="isSame" @click="$emit('revert')">
        되돌리기
      </BaseButton>
      <BaseButton variant="ghost" @click="$emit('edit')">다시 고치기</BaseButton>
    </div>
  </div>
</template>
