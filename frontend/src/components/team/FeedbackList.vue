<script setup>
import { formatDateTime } from '@/api/posts'
import { feedbackActions } from '@/api/teamRules'
import BaseButton from '@/components/base/BaseButton.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'

// 피드백 목록 한 줄씩 (S-30 공유 작업 펼침, S-08 팀 공유 카드).
// items 는 teams.js normalizeFeedback 결과. 지우기는 쓴 사람(mine)만, 채택은 기록 주인(isOwner)만 보인다.
// 채택 여부는 색만이 아니라 "채택됨" 글자로도 알린다.
// busyId: 지금 처리 중인 피드백 id (그 줄의 버튼만 잠근다)
defineProps({
  items: { type: Array, required: true },
  isOwner: { type: Boolean, default: false },
  busyId: { type: [Number, String], default: null },
})

defineEmits(['delete', 'adopt', 'unadopt'])
</script>

<template>
  <ul class="feedbacks">
    <li v-for="item in items" :key="item.id" class="feedback" :class="{ 'feedback--adopted': item.adopted }">
      <div class="feedback__meta">
        <PostAuthor :author="item.author" />
        <time :datetime="item.createdAt">{{ formatDateTime(item.createdAt) }}</time>
        <span v-if="item.adopted" class="feedback__badge">채택됨</span>
      </div>
      <p class="feedback__body">{{ item.body }}</p>
      <div v-if="feedbackActions(item, { isOwner }).canDelete || feedbackActions(item, { isOwner }).canAdopt" class="feedback__actions">
        <BaseButton
          v-if="feedbackActions(item, { isOwner }).canAdopt && !item.adopted"
          size="sm"
          variant="secondary"
          :loading="busyId === item.id"
          @click="$emit('adopt', item)"
        >
          채택
        </BaseButton>
        <BaseButton
          v-if="feedbackActions(item, { isOwner }).canAdopt && item.adopted"
          size="sm"
          variant="ghost"
          :loading="busyId === item.id"
          @click="$emit('unadopt', item)"
        >
          채택 취소
        </BaseButton>
        <BaseButton
          v-if="feedbackActions(item, { isOwner }).canDelete"
          size="sm"
          variant="ghost"
          :disabled="busyId === item.id"
          @click="$emit('delete', item)"
        >
          삭제
        </BaseButton>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.feedbacks {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.feedback {
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.feedback--adopted {
  border-color: var(--color-primary-500);
  background: var(--color-primary-50);
}

.feedback__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.feedback__badge {
  padding: 0 var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-primary-600);
  color: var(--color-text-inverse);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}

.feedback__body {
  margin: var(--space-2) 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.feedback__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
</style>
