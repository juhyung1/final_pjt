<script setup lang="ts">
import { ref, watch } from 'vue'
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
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { refreshShownError } from '@/utils/fieldValidation'
import type { Team } from '@/types/team'

// S-30 팀이 없을 때: 팀 만들기(이름) · 초대 코드로 합류(코드). 성공하면 팀을 위로 알린다.
// 합류 실패는 입력 아래에 보인다: 코드를 찾을 수 없어요(404) · 이미 팀이 있어요(409) · 정원이 찼어요(409).
const emit = defineEmits<{ (e: 'joined', team: Team | null): void }>()

const name = ref('')
const nameError = ref('')
const creating = ref(false)

const code = ref('')
const codeError = ref('')
const joining = ref(false)

// 오류가 보이는 동안 칸을 고치면 그 자리에서 다시 검사해 지운다(다시 누르지 않아도)
watch(name, (value) => {
  nameError.value = refreshShownError(nameError.value, validateTeamName(value))
})
watch(code, (value) => {
  codeError.value = refreshShownError(codeError.value, validateInviteCode(value))
})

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

const FORM = 'flex flex-col items-start gap-3 *:first:self-stretch'
</script>

<template>
  <div class="flex flex-col gap-4">
    <BaseCard radius="lg" gap="md" title="팀 만들기">
      <form :class="FORM" novalidate @submit.prevent="onCreate">
        <BaseInput
          v-model="name"
          label="팀 이름"
          placeholder="예) 백엔드 스터디"
          :maxlength="TEAM_NAME_MAX"
          :hint="`${name.length} / ${TEAM_NAME_MAX}`"
          :error="nameError"
          autocomplete="off"
        />
        <BaseButton type="submit" :loading="creating" loading-text="만드는 중…" :disabled="joining"
          >팀 만들기</BaseButton
        >
        <p class="text-label text-ink-soft">
          만들면 초대 코드가 생겨요. 코드를 팀원에게 알려 주세요.
        </p>
      </form>
    </BaseCard>

    <BaseCard radius="lg" gap="md" title="초대 코드로 합류">
      <form :class="FORM" novalidate @submit.prevent="onJoin">
        <BaseInput
          v-model="code"
          label="초대 코드"
          placeholder="K7M2QX9A"
          :maxlength="INVITE_CODE_LENGTH"
          :hint="`영문 대문자와 숫자 ${INVITE_CODE_LENGTH}자`"
          :error="codeError"
          autocomplete="off"
          autocapitalize="characters"
          enterkeyhint="go"
          spellcheck="false"
        />
        <BaseButton
          type="submit"
          variant="secondary"
          :loading="joining"
          loading-text="합류 중…"
          :disabled="creating"
        >
          합류하기
        </BaseButton>
      </form>
    </BaseCard>
  </div>
</template>
