<script setup lang="ts">
import type { PostAuthorInfo } from '@/types/community'

// 글·댓글 작성자 표시 (S-23·S-24). author 는 api/posts.ts normalizeAuthor 결과다.
// 익명·탈퇴한 사용자는 링크 없이 글자만, 회원은 공개 프로필(S-04)로 잇는다. 멘토는 배지를 붙인다.
// 공개 프로필은 회원 전용 화면이라 비회원은 누르면 로그인으로 간다(라우터 가드).
interface Props {
  author: PostAuthorInfo
}

defineProps<Props>()
</script>

<template>
  <span class="inline-flex min-w-0 items-center gap-1">
    <RouterLink
      v-if="author.kind === 'USER'"
      class="truncate text-primary-600"
      :to="`/users/${author.id}`"
    >
      {{ author.nickname }}
    </RouterLink>
    <span v-else class="truncate text-ink-muted">{{ author.nickname }}</span>
    <span
      v-if="author.mentor"
      class="flex-none rounded-full bg-primary-50 px-2 text-xs font-medium text-primary-600"
    >
      멘토
    </span>
  </span>
</template>
