<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import type { Posting } from '@/types/posting'

// S-20 버튼 줄(간격 16): 관심 공고 저장(저장하면 "관심 공고 저장됨") · 직무 전체 경험 공백 보기(이 공고만이 아니라 같은 직무 공고 전체 기준) · 원문 보기 ↗ · 자소서 쓰기(맨 앞, 채운 버튼).
// 관심 공고 저장만 테두리 버튼이고 나머지는 파란 글자 버튼이다. 원문은 http(s) 주소일 때만 보인다.
// 저장한 공고(관심 공고 저장됨)는 canCancel 이면 바로 옆에 "관심 공고 취소"가 나온다(관심 공고 목록의 삭제와 같은 동작, 확인창을 거친다).
interface Props {
  posting: Posting
  isSaved: boolean
  canCancel?: boolean
  link: string
}

defineProps<Props>()
defineEmits<{ (e: 'save'): void; (e: 'cancel'): void }>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
    <!-- 제안(화면 확정 전): 찾기 쉽게 맨 앞에 채운 버튼으로 둔다. 이동 대상은 기존 CoverLetter 라우트 그대로다. -->
    <BaseButton variant="primary" :to="{ name: 'CoverLetter', params: { id: posting.id } }">
      자소서 쓰기
    </BaseButton>
    <BaseButton variant="secondary" :disabled="isSaved" @click="$emit('save')">
      {{ isSaved ? '관심 공고 저장됨' : '관심 공고 저장' }}
    </BaseButton>
    <BaseButton v-if="isSaved && canCancel" variant="ghost" @click="$emit('cancel')">
      관심 공고 취소
    </BaseButton>
    <BaseButton
      v-if="posting.jobRoleId"
      variant="ghost"
      :to="{
        name: 'JobGap',
        params: { id: posting.jobRoleId },
        query: { fromPosting: String(posting.id) },
      }"
    >
      직무 전체 경험 공백 보기
    </BaseButton>
    <BaseButton v-if="link" variant="ghost" :href="link">원문 보기 ↗</BaseButton>
  </div>
</template>
