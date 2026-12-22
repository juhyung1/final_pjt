<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import ScrapHeartButton from '@/features/posting/components/ScrapHeartButton.vue'
import type { Posting } from '@/types/posting'

// S-20 버튼 줄(간격 16): 자소서 쓰기(맨 앞, 채운 버튼) · 관심 공고 하트 · 직무 전체 경험 공백 보기(이 공고만이 아니라 같은 직무 공고 전체 기준) · 원문 보기 ↗.
// 나머지는 파란 글자 버튼이다. 원문은 http(s) 주소일 때만 보인다.
interface Props {
  posting: Posting
  link: string
}

defineProps<Props>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
    <!-- 제안(화면 확정 전): 찾기 쉽게 맨 앞에 채운 버튼으로 둔다. 이동 대상은 기존 CoverLetter 라우트 그대로다. -->
    <BaseButton variant="primary" :to="{ name: 'CoverLetter', params: { id: posting.id } }">
      자소서 쓰기
    </BaseButton>
    <ScrapHeartButton :posting="{ kind: 'posted', id: posting.id, scrapId: posting.scrapId }" />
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
