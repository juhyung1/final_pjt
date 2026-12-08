<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { toApiError } from '@/api/http'
import { leaveTeam, memberCountLabel, teamErrorMessage } from '@/api/teams'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import type { Team } from '@/types/team'
import { cn } from '@/utils/cn'

// S-30 팀 정보: 이름 · 초대 코드(복사) · 팀원 닉네임 · 나가기.
// 초대 코드는 팀원이 보는 비밀이다. 화면에만 보이고 주소·저장소에는 넣지 않는다.
interface Props {
  team: Team
}

const { team } = defineProps<Props>()
const emit = defineEmits<{ (e: 'left'): void }>()

type CopyState = '' | 'done' | 'failed'
const copyState = ref<CopyState>('')
let copyTimer: ReturnType<typeof setTimeout> | undefined

async function onCopy() {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(team.inviteCode)
    copyState.value = 'done'
  } catch {
    copyState.value = 'failed'
  }
  copyTimer = setTimeout(() => (copyState.value = ''), 3000)
}
onBeforeUnmount(() => clearTimeout(copyTimer))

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

const ROW = 'flex flex-col gap-1 sm:flex-row sm:gap-3'
const TERM = 'text-sm text-ink-muted sm:w-24 sm:flex-none'
const DESC = 'm-0 min-w-0 flex-1 wrap-anywhere'
</script>

<template>
  <BaseCard radius="lg" gap="md" title="내 팀">
    <dl class="m-0 flex flex-col gap-4">
      <div :class="ROW">
        <dt :class="TERM">팀 이름</dt>
        <dd :class="cn(DESC, 'font-heading text-lg text-ink')">{{ team.name }}</dd>
      </div>
      <div :class="ROW">
        <dt :class="TERM">초대 코드</dt>
        <dd :class="cn(DESC, 'flex flex-wrap items-center gap-2')">
          <code
            class="rounded-row bg-chip-neutral px-3 py-1.5 text-md font-bold tracking-wider text-ink"
            aria-label="초대 코드"
          >
            {{ team.inviteCode }}
          </code>
          <BaseButton size="sm" variant="secondary" @click="onCopy">복사</BaseButton>
          <span class="text-label font-bold text-success-600" role="status">
            <template v-if="copyState === 'done'">복사했어요</template>
            <template v-else-if="copyState === 'failed'">
              복사하지 못했어요. 코드를 직접 선택해 복사해 주세요.
            </template>
          </span>
        </dd>
      </div>
      <div :class="ROW">
        <dt :class="TERM">팀원 {{ memberCountLabel(team.memberCount) }}</dt>
        <dd :class="DESC">
          <ul class="flex flex-wrap gap-2">
            <li
              v-for="member in team.members"
              :key="member.id"
              :class="
                cn(
                  'rounded-full px-3 py-1 text-xs font-semibold',
                  member.me ? 'bg-primary-50 text-primary-800' : 'bg-chip-neutral text-ink-soft',
                )
              "
            >
              {{ member.me ? '나' : member.nickname }}
            </li>
          </ul>
        </dd>
      </div>
    </dl>
    <div>
      <BaseButton variant="danger" size="sm" @click="confirmOpen = true">팀 나가기</BaseButton>
    </div>

    <BaseConfirm
      v-model="confirmOpen"
      title="팀에서 나갈까요?"
      message="내가 공유한 기록은 모두 공유가 꺼져요. 내가 쓴 피드백은 남아요. 마지막 팀원이면 팀이 지워져요."
      confirm-label="나가기"
      danger
      :loading="leaving"
      loading-text="나가는 중…"
      :error="leaveError"
      @confirm="onLeave"
    />
  </BaseCard>
</template>
