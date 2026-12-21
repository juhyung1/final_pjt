<script setup lang="ts">
import { computed, nextTick, useId, watch } from 'vue'
import { formatDateTime } from '@/api/posts'
import { feedbackActions, LEFT_MEMBER_LABEL } from '@/api/teamRules'
import BaseButton from '@/components/common/BaseButton.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import type { Feedback } from '@/types/team'
import { cn } from '@/utils/cn'

// 피드백 목록 한 줄씩 (S-30 공유 작업 펼침, S-08 팀 공유 카드).
// items 는 api/teams.ts normalizeFeedback 결과. 고치기·지우기는 쓴 사람(mine)만, 채택은 기록 주인(isOwner)만 보인다.
// 고치는 중인 줄(editingId)은 글과 버튼 대신 부모가 준 editor 칸을 보이고, 고치기가 끝나면 그 줄의 "수정" 버튼으로 초점을 돌린다.
// 고친 피드백은 시각 옆에 "(수정됨)"을 붙인다(12/21 QA).
// 채택 여부는 색만이 아니라 "채택됨" 글자로도 알린다. 팀을 나간 작성자는 닉네임 옆에 "(나간 팀원)" 글자를 붙인다.
// 피드백 안에는 누르는 곳이 없다: 작성자 닉네임도 공개 프로필 링크 없이 글자만 둔다(12/21 QA "공유된 기록에서 피드백은 클릭 안 되도록").
// busyId: 지금 처리 중인 피드백 id (그 줄의 버튼만 잠근다). editLocked: 고친 글을 저장하는 동안 모든 줄의 "수정"을 잠근다
interface Props {
  items: Feedback[]
  isOwner?: boolean
  busyId?: number | string | null
  editingId?: number | null
  editLocked?: boolean
}

const {
  items,
  isOwner = false,
  busyId = null,
  editingId = null,
  editLocked = false,
} = defineProps<Props>()

defineEmits<{
  (e: 'edit', item: Feedback): void
  (e: 'delete', item: Feedback): void
  (e: 'adopt', item: Feedback): void
  (e: 'unadopt', item: Feedback): void
}>()

defineSlots<{
  editor?: (props: { item: Feedback }) => unknown
}>()

const uid = useId()
const editButtonId = (id: number) => `${uid}-edit-${id}`
watch(
  () => editingId,
  async (now, before) => {
    if (before === null || now !== null) return
    await nextTick()
    document.getElementById(editButtonId(before))?.focus()
  },
)

const rows = computed(() =>
  items.map((item) => ({ item, actions: feedbackActions(item, { isOwner }) })),
)
</script>

<template>
  <ul class="flex flex-col gap-3">
    <li
      v-for="{ item, actions } in rows"
      :key="item.id"
      :class="
        cn(
          'rounded-row border p-3',
          item.adopted ? 'border-primary-600 bg-primary-50' : 'border-line bg-white',
        )
      "
    >
      <div class="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
        <span class="inline-flex min-w-0 items-center gap-1">
          <PostAuthor :author="item.author" :linked="false" />
          <span v-if="item.authorLeft" class="shrink-0 text-xs">{{ LEFT_MEMBER_LABEL }}</span>
        </span>
        <time :datetime="item.createdAt ?? undefined">{{ formatDateTime(item.createdAt) }}</time>
        <span v-if="item.updatedAt" class="text-xs">(수정됨)</span>
        <span
          v-if="item.adopted"
          class="rounded-full bg-primary-600 px-2 text-xs font-medium text-white"
        >
          채택됨
        </span>
      </div>
      <div v-if="editingId === item.id" class="mt-2">
        <slot name="editor" :item="item" />
      </div>
      <template v-else>
        <p class="mt-2 text-prose wrap-anywhere whitespace-pre-wrap">{{ item.body }}</p>
        <div
          v-if="actions.canEdit || actions.canDelete || actions.canAdopt"
          class="mt-2 flex flex-wrap gap-2"
        >
          <BaseButton
            v-if="actions.canAdopt && !item.adopted"
            size="sm"
            variant="secondary"
            :loading="busyId === item.id"
            loading-text="채택 중…"
            @click="$emit('adopt', item)"
          >
            채택
          </BaseButton>
          <BaseButton
            v-if="actions.canAdopt && item.adopted"
            size="sm"
            variant="ghost"
            :loading="busyId === item.id"
            loading-text="취소 중…"
            @click="$emit('unadopt', item)"
          >
            채택 취소
          </BaseButton>
          <BaseButton
            v-if="actions.canEdit"
            :id="editButtonId(item.id)"
            size="sm"
            variant="ghost"
            :disabled="busyId === item.id || editLocked"
            @click="$emit('edit', item)"
          >
            수정
          </BaseButton>
          <BaseButton
            v-if="actions.canDelete"
            size="sm"
            variant="ghost"
            :disabled="busyId === item.id"
            @click="$emit('delete', item)"
          >
            삭제
          </BaseButton>
        </div>
      </template>
    </li>
  </ul>
</template>
