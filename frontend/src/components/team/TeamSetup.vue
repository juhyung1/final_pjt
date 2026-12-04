<script setup>
import { ref } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import {
  INVITE_CODE_LENGTH,
  TEAM_NAME_MAX,
  createTeam,
  joinTeam,
  normalizeInviteCode,
  teamErrorMessage,
  validateInviteCode,
  validateTeamName,
} from '@/api/teams'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'

// S-30 팀이 없을 때: 팀 만들기(이름) · 초대 코드로 합류(코드). 성공하면 팀을 위로 알린다.
// 합류 실패는 입력 아래에 보인다: 코드를 찾을 수 없어요(404) · 이미 팀이 있어요(409) · 정원이 찼어요(409).
const emit = defineEmits(['joined'])

const name = ref('')
const nameError = ref('')
const creating = ref(false)

const code = ref('')
const codeError = ref('')
const joining = ref(false)

async function onCreate() {
  if (creating.value || joining.value) return
  nameError.value = validateTeamName(name.value)
  if (nameError.value) return
  creating.value = true
  try {
    emit('joined', await createTeam(name.value))
  } catch (e) {
    const err = toApiError(e)
    nameError.value = fieldErrorMap(err.fieldErrors).name ?? teamErrorMessage(err)
    // 이미 팀이 있다고 하면(다른 창에서 만든 경우) 화면이 팀을 다시 불러오게 알린다.
    if (err.code === 'ALREADY_IN_TEAM') emit('joined', null)
  } finally {
    creating.value = false
  }
}

async function onJoin() {
  if (creating.value || joining.value) return
  codeError.value = validateInviteCode(code.value)
  if (codeError.value) return
  joining.value = true
  try {
    emit('joined', await joinTeam(normalizeInviteCode(code.value)))
  } catch (e) {
    const err = toApiError(e)
    codeError.value = fieldErrorMap(err.fieldErrors).inviteCode ?? teamErrorMessage(err)
    if (err.code === 'ALREADY_IN_TEAM') emit('joined', null)
  } finally {
    joining.value = false
  }
}
</script>

<template>
  <div class="setup">
    <BaseCard title="팀 만들기">
      <form class="setup__form" novalidate @submit.prevent="onCreate">
        <BaseInput
          v-model="name"
          label="팀 이름"
          :maxlength="TEAM_NAME_MAX"
          :hint="`${name.length} / ${TEAM_NAME_MAX}`"
          :error="nameError"
          autocomplete="off"
        />
        <BaseButton type="submit" :loading="creating" :disabled="joining">팀 만들기</BaseButton>
        <p class="setup__note">만들면 초대 코드가 생겨요. 코드를 팀원에게 알려 주세요.</p>
      </form>
    </BaseCard>

    <BaseCard title="초대 코드로 합류">
      <form class="setup__form" novalidate @submit.prevent="onJoin">
        <BaseInput
          v-model="code"
          label="초대 코드"
          :maxlength="INVITE_CODE_LENGTH"
          :hint="`영문 대문자와 숫자 ${INVITE_CODE_LENGTH}자`"
          :error="codeError"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        />
        <BaseButton type="submit" variant="secondary" :loading="joining" :disabled="creating">합류하기</BaseButton>
      </form>
    </BaseCard>
  </div>
</template>

<style scoped>
.setup {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
  align-items: start;
}

.setup__form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
}

.setup__form :deep(.field) {
  align-self: stretch;
}

.setup__note {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

@media (max-width: 640px) {
  .setup {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
