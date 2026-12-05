<script setup lang="ts">
import {
  charCount,
  MAX_LIMIT,
  MAX_QUESTION_CHARS,
  MAX_QUESTIONS,
  MAX_TEXT_CHARS,
  MIN_LIMIT,
} from '@/api/coverLetter'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { CoverQuestionInput } from '@/types/cover'
import { cn } from '@/utils/cn'

// S-35 입력 틀: 문항(최대 3개)·글자 수 제한, 첨삭 탭에서는 내가 쓴 글도 받는다. 입력값은 부모가 가진 배열을 v-model 로 고친다.
interface Props {
  isReview: boolean
  isBusy: boolean
  hasRequirements: boolean
  formError: string
}

defineProps<Props>()
defineEmits<{
  (e: 'add'): void
  (e: 'remove', index: number): void
  (e: 'submit'): void
}>()

const questions = defineModel<CoverQuestionInput[]>('questions', { required: true })
</script>

<template>
  <BaseCard :title="isReview ? '첨삭받을 글' : '문항과 글자 수'">
    <form class="flex flex-col gap-3" novalidate @submit.prevent="$emit('submit')">
      <fieldset
        v-for="(q, i) in questions"
        :key="i"
        class="m-0 flex min-w-0 flex-col gap-2 rounded-row border border-line p-3"
      >
        <legend class="flex items-center gap-2 px-1 text-body-sm font-semibold text-ink">
          문항 {{ i + 1 }}
          <BaseButton
            v-if="questions.length > 1"
            size="sm"
            variant="ghost"
            :disabled="isBusy"
            @click="$emit('remove', i)"
          >
            지우기
          </BaseButton>
        </legend>
        <BaseInput
          v-model="q.question"
          label="문항"
          :maxlength="MAX_QUESTION_CHARS"
          placeholder="예: 지원 동기와 직무 경험을 쓰세요"
          :disabled="isBusy"
        />
        <BaseInput
          v-model.number="q.limit"
          label="글자 수 제한(공백 포함)"
          type="number"
          :min="MIN_LIMIT"
          :max="MAX_LIMIT"
          :hint="`${MIN_LIMIT}~${MAX_LIMIT}자`"
          :disabled="isBusy"
        />
        <template v-if="isReview">
          <BaseTextarea
            v-model="q.text"
            label="내가 쓴 글"
            rows="8"
            :maxlength="MAX_TEXT_CHARS"
            :disabled="isBusy"
          />
          <p
            :class="
              cn(
                'text-caption text-ink-muted',
                charCount(q.text) > Number(q.limit) && 'font-semibold text-danger-ink',
              )
            "
          >
            {{ charCount(q.text) }} / {{ q.limit || 0 }}자
          </p>
        </template>
      </fieldset>

      <div class="flex flex-wrap items-center gap-2">
        <BaseButton
          v-if="questions.length < MAX_QUESTIONS"
          variant="secondary"
          :disabled="isBusy"
          @click="$emit('add')"
        >
          문항 더하기
        </BaseButton>
        <BaseButton type="submit" :disabled="isBusy || !hasRequirements" :loading="isBusy">
          {{ isReview ? '첨삭받기' : '초안 만들기' }}
        </BaseButton>
      </div>
      <p v-if="formError" class="text-body-sm text-danger-ink" role="alert">{{ formError }}</p>
      <p class="text-body-sm text-ink-muted">
        문항은 최대 {{ MAX_QUESTIONS }}개예요. 요청 한 번이 하루 AI 한도를 써요. 같은 입력을 다시
        보내면 이전 결과를 그대로 보여 줘요.
      </p>
    </form>
  </BaseCard>
</template>
