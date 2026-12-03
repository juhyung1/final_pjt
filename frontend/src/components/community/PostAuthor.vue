<script setup>
// 글·댓글 작성자 표시 (S-23·S-24). author 는 posts.js normalizeAuthor 결과다.
// 익명·탈퇴한 사용자는 링크 없이 글자만, 회원은 공개 프로필(S-04)로 잇는다. 멘토는 배지를 붙인다.
// 공개 프로필은 회원 전용 화면이라 비회원은 누르면 로그인으로 간다(라우터 가드).
defineProps({
  author: { type: Object, required: true },
})
</script>

<template>
  <span class="author">
    <RouterLink v-if="author.kind === 'USER'" class="author__name" :to="`/users/${author.id}`">
      {{ author.nickname }}
    </RouterLink>
    <span v-else class="author__name author__name--plain">{{ author.nickname }}</span>
    <span v-if="author.mentor" class="author__badge">멘토</span>
  </span>
</template>

<style scoped>
.author {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
}

.author__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.author__name--plain {
  color: var(--color-text-muted);
}

.author__badge {
  flex: none;
  padding: 0 var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-primary-50);
  color: var(--color-primary-600);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
}
</style>
