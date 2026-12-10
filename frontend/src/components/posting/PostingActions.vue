<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import type { Posting } from '@/types/posting'

// S-20 버튼 줄(간격 16): 관심 공고 저장(저장하면 "관심 공고 ✓") · 직무 전체 경험 공백 보기(이 공고만이 아니라 같은 직무 공고 전체 기준) · 원문 보기 ↗ · 자소서 쓰기.
// 앞의 하나만 테두리 버튼이고 나머지는 파란 글자 버튼이다. 원문은 http(s) 주소일 때만 보인다.
interface Props {
  posting: Posting
  isSaved: boolean
  link: string
}

defineProps<Props>()
defineEmits<{ (e: 'save'): void }>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
    <BaseButton variant="secondary" :disabled="isSaved" @click="$emit('save')">
      {{ isSaved ? '관심 공고 ✓' : '관심 공고 저장' }}
    </BaseButton>
    <BaseButton
      v-if="posting.jobRoleId"
      variant="ghost"
      :to="{ name: 'JobGap', params: { id: posting.jobRoleId } }"
    >
      직무 전체 경험 공백 보기
    </BaseButton>
    <BaseButton v-if="link" variant="ghost" :href="link">원문 보기 ↗</BaseButton>
    <BaseButton variant="ghost" :to="{ name: 'CoverLetter', params: { id: posting.id } }">
      자소서 쓰기
    </BaseButton>
  </div>
</template>
