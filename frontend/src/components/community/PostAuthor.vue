<script setup lang="ts">
import BaseChip from '@/components/common/BaseChip.vue'
import type { PostAuthorInfo } from '@/types/community'
import { cn } from '@/utils/cn'

// 글·댓글 작성자 표시 (S-23·S-24). author 는 api/posts.ts normalizeAuthor 결과다.
// 익명·탈퇴한 사용자는 링크 없이 흐린 글자만, 회원은 공개 프로필(S-04)로 잇는다. 멘토는 초록 칩을 붙인다.
// 공개 프로필은 회원 전용 화면이라 비회원은 누르면 로그인으로 간다(라우터 가드).
// tone="link" 는 상세 머리의 파란 굵은 이름, tone="plain" 은 목록·댓글의 어두운 이름이다.
// linked=false 면 회원이어도 링크 없이 글자만 둔다(팀 피드백 목록, 12/21 QA).
interface Props {
  author: PostAuthorInfo
  tone?: 'link' | 'plain'
  linked?: boolean
}

const { tone = 'plain', linked = true } = defineProps<Props>()
</script>

<template>
  <span class="inline-flex min-w-0 items-center gap-1.5">
    <RouterLink
      v-if="author.kind === 'USER' && linked"
      :class="
        cn(
          'truncate no-underline hover:underline',
          tone === 'link' ? 'font-semibold text-primary-600' : 'text-ink',
        )
      "
      :to="`/users/${author.id}`"
    >
      {{ author.nickname }}
    </RouterLink>
    <span v-else-if="author.kind === 'USER'" class="truncate text-ink">{{ author.nickname }}</span>
    <span v-else class="truncate text-text-muted">{{ author.nickname }}</span>
    <BaseChip v-if="author.mentor" tone="success" shape="pill">멘토</BaseChip>
  </span>
</template>
