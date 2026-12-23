<script setup lang="ts">
import { computed, ref } from 'vue'
import { MAX_QUESTIONS } from '@/api/coverLetter'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'
import { cn } from '@/utils/cn'

// 문항 고르기 줄: 문항 1·2·+ 문항(최대 3개). 쓴 내용이 있는 문항만 화면 안 확인창으로 한 번 더 묻고, 빈 문항은 바로 지운다.
// 공고나 알림 작업이 바뀌면 부모가 key 로 새로 그려 열려 있던 삭제 확인을 닫는다(안 닫으면 다른 공고의 문항이 지워진다).
interface Props {
  work: ReturnType<typeof useCoverWorkspace>
}

const { work } = defineProps<Props>()
const { cells, questions, selected } = work

const deleteIndex = ref<number | null>(null)
const confirmOpen = computed({
  get: () => deleteIndex.value !== null,
  set: (open: boolean) => {
    if (!open) deleteIndex.value = null
  },
})
function askRemove(index: number) {
  const q = questions.value[index]
  if (q && (q.question.trim() || q.text.trim())) deleteIndex.value = index
  else work.removeQuestion(index)
}
function confirmRemove() {
  if (deleteIndex.value !== null) work.removeQuestion(deleteIndex.value)
  deleteIndex.value = null
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-5 gap-y-1" role="group" aria-label="문항 선택">
    <span v-for="(cell, index) in cells" :key="cell.id" class="inline-flex items-center gap-0.5">
      <button
        type="button"
        :aria-pressed="selected === index"
        :class="
          cn(
            'min-h-8 font-component text-body-md font-semibold transition-colors duration-fast ease-out-soft max-md:min-h-11',
            selected === index ? 'text-primary-600' : 'text-ink-soft hover:text-ink',
          )
        "
        @click="selected = index"
      >
        문항 {{ index + 1 }}{{ work.isBusy(index) ? ' · AI 작업 중' : '' }}
      </button>
      <BaseCloseButton
        v-if="questions.length > 1"
        :label="`문항 ${index + 1} 삭제`"
        :disabled="work.isBusy(index)"
        @click="askRemove(index)"
      />
    </span>
    <BaseTextButton
      v-if="questions.length < MAX_QUESTIONS"
      tone="muted"
      aria-label="문항 추가"
      @click="work.addQuestion"
      >+ 문항</BaseTextButton
    >
    <BaseConfirm
      v-model="confirmOpen"
      title="문항 삭제"
      :message="`문항 ${(deleteIndex ?? 0) + 1}과 작성한 글을 삭제할까요?`"
      confirm-label="삭제"
      danger
      @confirm="confirmRemove"
    />
  </div>
</template>
