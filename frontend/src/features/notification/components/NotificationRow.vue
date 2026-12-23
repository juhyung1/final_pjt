<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import BaseRelativeTime from '@/components/common/BaseRelativeTime.vue'
import TeamInviteActions from '@/features/team/components/TeamInviteActions.vue'
import { notificationActorLabel, notificationKind, notificationTarget } from '../notificationView'
import type { NotificationItem } from '../types/notification'

// 알림 한 줄(목업 notifications.html, 12/23): 안 읽음은 왼쪽 파란 점, 읽은 줄은 흐린 글자. 아래 작은 글은 "5분 전 · 팀 피드백".
// 종류는 색으로 나누지 않고 AI 실패만 빨간 글자다. 벨을 눌러 여는 창과 알림 화면이 같이 쓴다.
// 팀 초대만 아래에 수락·거절 버튼이 붙는다(누르는 줄 안에 버튼을 겹치지 않게 줄 밖에 둔다).
interface Props {
  item: NotificationItem
}

const { item } = defineProps<Props>()
defineEmits<{ (e: 'open', item: NotificationItem): void; (e: 'answered'): void }>()
// 이동할 곳이 없어도 알림을 눌러 읽음 처리할 수 있도록 button 의미와 키보드 조작을 유지한다.
const hasTarget = computed(() => notificationTarget(item) !== null)
const meta = computed(() =>
  [notificationKind(item.type).label, notificationActorLabel(item)].filter(Boolean).join(' · '),
)
</script>

<template>
  <div>
    <button
      type="button"
      :aria-label="!hasTarget ? `알림 읽음 처리: ${item.message}` : undefined"
      :class="
        cn(
          'flex w-full items-start gap-3 px-2 py-3.5 text-left font-body transition-colors duration-fast ease-out-soft',
          hasTarget && 'hover:bg-neutral-100',
          'focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus',
        )
      "
      @click="$emit('open', item)"
    >
      <span
        :class="cn('mt-1.5 size-2 shrink-0 rounded-full', !item.readAt && 'bg-primary-600')"
        :role="item.readAt ? undefined : 'img'"
        :aria-label="item.readAt ? undefined : '안 읽음'"
      />
      <span class="flex min-w-0 flex-1 flex-col gap-1">
        <span
          :class="
            cn(
              'text-sm break-words',
              item.type === 'AI_JOB_FAILED'
                ? 'text-danger-ink'
                : item.readAt
                  ? 'text-ink-soft'
                  : 'text-ink',
              !item.readAt && 'font-semibold',
            )
          "
          >{{ item.message }}</span
        >
        <span class="text-xs text-ink-muted"
          ><BaseRelativeTime :value="item.createdAt" /> · {{ meta }}</span
        >
      </span>
    </button>
    <TeamInviteActions
      v-if="item.type === 'TEAM_INVITED'"
      :invitation-id="item.id"
      class="pb-3.5 pl-7"
      @answered="$emit('answered')"
    />
  </div>
</template>
