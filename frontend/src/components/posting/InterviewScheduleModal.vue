<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import { createSchedule } from '@/api/schedules'
import { todayText } from '@/api/postings'
import { toApiError } from '@/api/http'

// S-20 "지원 상태 변경 · 일정 자동 생성": 지원 상태를 "면접"으로 저장하면 뜨는 창. 면접 날짜·시간을 받아
// 내 일정(JL20)에 면접 일정을 만든다. "건너뛰기"는 상태만 바꾸고 일정은 만들지 않는다.
interface Props {
  /** 등록 공고 번호. 실시간 공공기관 공고면 livePostingId 를 준다. */
  postingId?: number
  livePostingId?: number
  postingTitle: string
}

const { postingId, livePostingId, postingTitle } = defineProps<Props>()
const emit = defineEmits<{ (e: 'created'): void }>()
const open = defineModel<boolean>({ default: false })

const date = ref('')
const time = ref('14:00')
const saving = ref(false)
const error = ref('')
const canSubmit = computed(() => date.value !== '' && !saving.value)

watch(open, (isOpen) => {
  if (!isOpen) return
  date.value = todayText()
  time.value = '14:00'
  error.value = ''
})

async function submit() {
  saving.value = true
  error.value = ''
  try {
    await createSchedule({
      type: 'INTERVIEW',
      // 일정 제목은 100자까지라 긴 공고 제목은 줄인다.
      title: `${postingTitle.slice(0, 97)} 면접`,
      scheduleDate: date.value,
      scheduleTime: time.value || null,
      memo: null,
      postingId: postingId ?? null,
      ...(livePostingId ? { livePostingId } : {}),
    })
    open.value = false
    emit('created')
  } catch (e) {
    error.value = toApiError(e).message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal v-model="open" title="면접 일정을 만들까요?" size="form" :busy="saving">
    <p class="text-sm text-text-muted">
      지원 상태를 "면접"으로 바꿨어요. 날짜를 정하면 내 일정에 자동으로 추가돼요.
    </p>
    <form id="interview-form" class="grid grid-cols-2 gap-3" @submit.prevent="submit">
      <BaseDateInput v-model="date" label="면접 날짜" />
      <BaseInput v-model="time" label="시간" type="time" />
    </form>
    <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>
    <template #footer>
      <div class="ml-auto flex items-center gap-2">
        <BaseButton variant="ghost" :disabled="saving" @click="open = false">건너뛰기</BaseButton>
        <BaseButton
          type="submit"
          form="interview-form"
          :loading="saving"
          loading-text="만드는 중…"
          :disabled="!canSubmit"
          :disabled-reason="date === '' ? '면접 날짜를 골라 주세요' : ''"
        >
          일정 만들기
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
