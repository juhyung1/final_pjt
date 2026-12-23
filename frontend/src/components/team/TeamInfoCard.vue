<script setup lang="ts">
import { ref } from 'vue'
import { toApiError } from '@/api/http'
import { leaveTeam, leaveTeamMessage, memberCountLabel, teamErrorMessage } from '@/api/teams'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import AccountInitial from '@/components/layout/AccountInitial.vue'
import type { Team } from '@/types/team'

// S-30 오른쪽 좁은 칸(목업 team.html, 12/23): 팀 이름 · 팀원 한 줄씩(이름을 누르면 공개 프로필) · 작은 "팀 나가기".
// 초대 코드는 TeamInviteButton 의 창에서 보인다.
interface Props {
  team: Team
}

const { team } = defineProps<Props>()
const emit = defineEmits<{ (e: 'left'): void }>()

const confirmOpen = ref(false)
const leaving = ref(false)
const leaveError = ref('')

async function onLeave() {
  if (leaving.value) return
  leaving.value = true
  leaveError.value = ''
  try {
    await leaveTeam()
    confirmOpen.value = false
    emit('left')
  } catch (e) {
    leaveError.value = teamErrorMessage(toApiError(e))
  } finally {
    leaving.value = false
  }
}
</script>

<template>
  <aside aria-label="팀 정보" class="flex flex-col gap-4 rounded-lg border border-line-card p-5">
    <div class="flex flex-col gap-0.5">
      <h2 class="font-heading text-title-sm wrap-anywhere text-ink">{{ team.name }}</h2>
      <p class="text-xs text-ink-muted">팀원 {{ memberCountLabel(team.memberCount) }}</p>
    </div>
    <ul class="flex flex-col gap-3">
      <li v-for="member in team.members" :key="member.id">
        <RouterLink
          class="flex items-center gap-2.5 text-sm text-ink no-underline hover:text-primary-600"
          :to="{ name: 'UserProfile', params: { id: String(member.id) } }"
        >
          <AccountInitial :name="member.nickname" class="size-7 text-xs" />
          <span class="truncate">{{ member.nickname }}</span>
          <span v-if="member.me" class="shrink-0 text-xs text-ink-muted">나</span>
        </RouterLink>
      </li>
    </ul>
    <div class="border-t border-line-soft pt-3">
      <BaseTextButton tone="muted" size="sm" @click="confirmOpen = true">팀 나가기</BaseTextButton>
    </div>

    <BaseConfirm
      v-model="confirmOpen"
      title="팀에서 나갈까요?"
      :message="leaveTeamMessage(team.memberCount)"
      confirm-label="나가기"
      danger
      :loading="leaving"
      loading-text="나가는 중…"
      :error="leaveError"
      @confirm="onLeave"
    />
  </aside>
</template>
