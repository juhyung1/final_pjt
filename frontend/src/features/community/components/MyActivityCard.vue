<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { ACTIVITY_TYPES } from '../communityActivity'
import { useActivityCounts } from '../composables/useActivityCounts'

// 커뮤니티 사이드바 내 활동 (12/21 QA, 회원만): 내가 쓴 글·좋아요한 글·댓글 단 글·스크랩한 글 수.
// 줄을 누르면 그 종류의 글 목록(내 활동 화면 /community/activity?type=)으로 간다. 수를 받기 전에도 줄은 누를 수 있다.
const { counts, error, load } = useActivityCounts()
</script>

<template>
  <BaseCard radius="lg" padding="md" gap="tight" title="내 활동">
    <ul class="-mx-2 flex flex-col">
      <li v-for="type in ACTIVITY_TYPES" :key="type.value">
        <RouterLink
          class="flex min-h-10 items-center justify-between gap-3 rounded-md px-2 text-label text-ink no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
          :to="{ name: 'CommunityActivity', query: { type: type.value } }"
        >
          <span>{{ type.label }}</span>
          <span v-if="counts" class="font-bold text-primary-600">{{ counts[type.value] }}</span>
        </RouterLink>
      </li>
    </ul>
    <div v-if="error" class="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
      <p>글 수를 불러오지 못했어요.</p>
      <BaseButton variant="ghost" size="sm" @click="load">다시 시도</BaseButton>
    </div>
  </BaseCard>
</template>
