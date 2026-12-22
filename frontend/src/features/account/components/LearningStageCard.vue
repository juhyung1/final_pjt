<script setup lang="ts">
import { ref } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { cn } from '@/utils/cn'
import { LEARNING_STAGES, stageIndex } from '../learningStages'

// 마이페이지 "학습 단계"(Figma S-03): 네 칸 막대. 지금 단계까지 파랗게 차고 현재 칸 글자는 굵은 파랑이다.
// "변경"을 누르면 칸을 눌러 단계를 바꿀 수 있다(Figma 에 변경 화면이 없어 임시, 바로 저장한다).
interface Props {
  stage: string | null
  loaded: boolean
  saved?: boolean
}

const { stage } = defineProps<Props>()
const emit = defineEmits<{ (e: 'change', value: string): void }>()
const editing = ref(false)

function pick(name: string) {
  emit('change', name)
  editing.value = false
}
</script>

<template>
  <BaseCard radius="lg" gap="md">
    <div class="flex items-center justify-between">
      <h2 class="font-heading text-title-card text-ink">학습 단계</h2>
      <button
        type="button"
        class="text-label font-bold text-primary-600 disabled:opacity-50"
        :disabled="!loaded"
        @click="editing = !editing"
      >
        {{ editing ? '닫기' : '변경' }}
      </button>
    </div>
    <ol class="grid grid-cols-4 gap-2" aria-label="학습 단계">
      <li v-for="(name, index) in LEARNING_STAGES" :key="name">
        <component
          :is="editing ? 'button' : 'div'"
          :type="editing ? 'button' : undefined"
          class="flex w-full flex-col items-center gap-1.5"
          :aria-current="index === stageIndex(stage) ? 'step' : undefined"
          @click="editing && pick(name)"
        >
          <span
            :class="
              cn(
                'h-1.5 w-full rounded-sm',
                index <= stageIndex(stage) ? 'bg-primary-600' : 'bg-line',
              )
            "
          />
          <span
            :class="
              cn(
                'text-xs',
                index === stageIndex(stage) ? 'font-bold text-primary-800' : 'text-ink-soft',
                editing && 'underline',
              )
            "
          >
            {{ name }}
          </span>
        </component>
      </li>
    </ol>
    <p class="text-label text-ink-soft">지금 단계에 맞춰 실험 난이도와 추천 공고를 조절해요.</p>
    <p v-if="saved" class="text-label font-bold text-success-600" role="status">저장했어요</p>
  </BaseCard>
</template>
