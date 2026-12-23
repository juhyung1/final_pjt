<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import type { SavedCoverItem } from '@/types/savedCover'
import { cn } from '@/utils/cn'
import { savedCoverLook, savedCoverProgress, savedCoverRoute } from '../savedCover'

// 자소서 목록 한 줄(디자인 v2): 공고 이름과 회사, 문항마다 한 칸인 진행 막대, 상태·마감, 이어 쓰기·삭제.
interface Props {
  item: SavedCoverItem
}

const { item } = defineProps<Props>()
defineEmits<{ (e: 'delete', item: SavedCoverItem): void }>()

const look = computed(() => savedCoverLook(item))
const route = computed(() => savedCoverRoute(item))
const isSaved = computed(() => item.status !== 'AI_ONLY')
</script>

<template>
  <li class="flex flex-col gap-3 py-4 md:flex-row md:items-center md:gap-6">
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <h2 class="text-title-sm font-semibold break-words text-ink">
        <RouterLink class="text-ink no-underline hover:text-primary-600" :to="route">{{
          item.title
        }}</RouterLink>
      </h2>
      <p class="text-xs break-words text-ink-muted">
        {{ item.company }} · <BaseRelativeTime :value="item.updatedAt" />
      </p>
    </div>

    <div class="flex flex-col gap-1.5 md:w-44 md:shrink-0">
      <!-- 뜻은 아래 글이 전하므로 막대는 장식이다 -->
      <div v-if="isSaved" class="flex max-w-44 gap-1" aria-hidden="true">
        <span
          v-for="n in item.questionCount"
          :key="n"
          :class="
            cn('h-1.5 flex-1 rounded-full', n <= item.writtenCount ? 'bg-primary-600' : 'bg-line')
          "
        />
      </div>
      <p class="text-xs text-ink-soft">{{ savedCoverProgress(item) }}</p>
    </div>

    <!-- 좁은 화면은 상태·마감과 버튼을 한 줄에, 넓은 화면은 칸을 나눠 줄마다 자리를 맞춘다 -->
    <div class="flex flex-wrap items-center justify-between gap-3 md:contents">
      <div class="flex items-center gap-4 md:w-36 md:shrink-0">
        <BaseStatus :mark="look.mark" :fill="look.fill">{{ look.label }}</BaseStatus>
        <DeadlineBadge plain :end-date="item.expiresAt" :expired="item.expired" />
      </div>

      <div class="flex items-center gap-4 md:w-32 md:shrink-0">
        <BaseButton
          variant="secondary"
          size="sm"
          :to="route"
          :aria-label="`${item.title} 자소서 열기`"
          >{{ item.status === 'WRITING' ? '이어 쓰기' : '열기' }}</BaseButton
        >
        <BaseTextButton
          v-if="isSaved"
          tone="muted"
          size="sm"
          :aria-label="`${item.title} 자소서 삭제`"
          @click="$emit('delete', item)"
          >삭제</BaseTextButton
        >
      </div>
    </div>
  </li>
</template>
