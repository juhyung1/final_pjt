<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { toApiError } from '@/api/http'
import { leaveTeam, memberCountLabel, teamErrorMessage } from '@/api/teams'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'

// S-30 팀 정보: 이름 · 초대 코드(복사) · 팀원 닉네임 · 나가기.
// 초대 코드는 팀원이 보는 비밀이다. 화면에만 보이고 주소·저장소에는 넣지 않는다.
const props = defineProps({
  team: { type: Object, required: true },
})
const emit = defineEmits(['left'])

const copyState = ref('') // '' | 'done' | 'failed'
let copyTimer = null

async function onCopy() {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(props.team.inviteCode)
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
</script>

<template>
  <BaseCard title="내 팀">
    <dl class="info">
      <div class="info__row">
        <dt>팀 이름</dt>
        <dd class="info__name">{{ team.name }}</dd>
      </div>
      <div class="info__row">
        <dt>초대 코드</dt>
        <dd class="info__code-line">
          <code class="info__code" aria-label="초대 코드">{{ team.inviteCode }}</code>
          <BaseButton size="sm" variant="secondary" @click="onCopy">복사</BaseButton>
          <span class="info__copy" role="status">
            <template v-if="copyState === 'done'">복사했어요</template>
            <template v-else-if="copyState === 'failed'">복사하지 못했어요. 코드를 직접 선택해 복사해 주세요.</template>
          </span>
        </dd>
      </div>
      <div class="info__row">
        <dt>팀원 {{ memberCountLabel(team.memberCount) }}</dt>
        <dd>
          <ul class="info__members">
            <li v-for="member in team.members" :key="member.id" class="info__member">
              {{ member.nickname }}<span v-if="member.me" class="info__me">나</span>
            </li>
          </ul>
        </dd>
      </div>
    </dl>
    <template #footer>
      <BaseButton variant="danger" size="sm" @click="confirmOpen = true">팀 나가기</BaseButton>
    </template>

    <BaseConfirm
      v-model="confirmOpen"
      title="팀에서 나갈까요?"
      message="내가 공유한 기록은 모두 공유가 꺼져요. 내가 쓴 피드백은 남아요. 마지막 팀원이면 팀이 지워져요."
      confirm-label="나가기"
      danger
      :loading="leaving"
      :error="leaveError"
      @confirm="onLeave"
    />
  </BaseCard>
</template>

<style scoped>
.info {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin: 0;
}

.info__row {
  display: grid;
  grid-template-columns: 9rem minmax(0, 1fr);
  gap: var(--space-3);
}

.info dt {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.info dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.info__name {
  font-weight: var(--font-weight-bold);
}

.info__code-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.info__code {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-neutral-100);
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.1em;
}

.info__copy {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.info__members {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.info__member {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.info__me {
  margin-left: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

/* 360px: 코드 복사 버튼과 안내가 코드 아래로 내려가고 한 열로 쌓인다 */
@media (max-width: 480px) {
  .info__row {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-1);
  }
}
</style>
