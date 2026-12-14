<script setup lang="ts">
import { CHECKIN_REASONS } from '@/api/experiences'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import { watch } from 'vue'
import type { Option } from '@/types/common'
import type { Checkin, CheckinScore } from '@/types/experience'
import { useCheckinForm } from '../composables/useCheckinForm'

// S-09 1분 체크인 모달. checkin 이 있으면 수정, 없으면 새로 작성한다.
interface Props {
  experienceId: number | string
  doneDate: string
  checkin?: Checkin | null
  defaultJobRoleId?: number | null // 새 체크인의 관련 직무에 미리 고를 직무(실험에서 온 기록)
}

const props = withDefaults(defineProps<Props>(), { checkin: null, defaultJobRoleId: null })
const emit = defineEmits<{ (e: 'saved', createdId?: number): void }>()
const open = defineModel<boolean>({ default: false })
// 저장 중인지를 부모에게 알린다(실험에서 온 기록의 마무리가 저장이 끝나기를 기다리는 데 쓴다)
const savingModel = defineModel<boolean>('saving', { default: false })

const SCORES: Option<CheckinScore>[] = ([1, 2, 3, 4, 5] as const).map((n) => ({
  value: n,
  label: String(n),
}))

const {
  roles,
  reason,
  jobRoleId,
  immersion,
  retryIntent,
  difficulty,
  error,
  rolesError,
  rolesLoading,
  saving,
  loadRoles,
  save,
} = useCheckinForm(
  open,
  () => props,
  (createdId) => emit('saved', createdId),
)
watch(saving, (value) => (savingModel.value = value), { immediate: true })

// 저장하는 동안에는 X·Esc 로도 닫히지 않는다. 닫히면 저장이 끝나기 전에 뒤 흐름이 시작돼 새 체크인이 빠질 수 있다.
function onModalUpdate(value: boolean) {
  if (!value && saving.value) return
  open.value = value
}
</script>

<template>
  <BaseModal
    :model-value="open"
    labelled-by="checkin-title"
    :close-on-backdrop="!saving"
    @update:model-value="onModalUpdate"
  >
    <template #header>
      <h2 id="checkin-title" class="font-heading text-xl text-ink">1분 체크인</h2>
    </template>
    <p class="text-sm text-ink-soft">기록 직후 느낌을 남겨요.</p>
    <form id="checkin-form" class="flex flex-col gap-4.5" @submit.prevent="save">
      <div class="flex flex-col gap-2">
        <span class="text-sm font-semibold text-ink">
          이 일을 어떻게 하게 됐나요?<span class="ml-1 font-bold text-coral-500" aria-hidden="true">*</span>
        </span>
        <BaseOptionGroup
          v-model="reason"
          :options="CHECKIN_REASONS"
          name="checkin-reason"
          label="이 일을 어떻게 하게 됐나요?"
        />
      </div>
      <div class="flex flex-col gap-2">
        <span class="text-sm font-semibold text-ink">
          얼마나 몰입했나요?
          <span class="text-xs font-normal text-ink-muted">1 전혀 · 5 매우 (선택)</span>
        </span>
        <BaseOptionGroup
          v-model="immersion"
          :options="SCORES"
          name="checkin-immersion"
          label="몰입도 점수"
          variant="solid"
          clearable
        />
      </div>
      <div class="flex flex-col gap-2">
        <span class="text-sm font-semibold text-ink">
          또 하고 싶은가요? <span class="text-xs font-normal text-ink-muted">(선택)</span>
        </span>
        <BaseOptionGroup
          v-model="retryIntent"
          :options="SCORES"
          name="checkin-retry"
          label="다시 하고 싶은 정도 점수"
          variant="solid"
          clearable
        />
      </div>
      <BaseInput
        v-model="difficulty"
        label="어려웠던 이유"
        placeholder="예: 에러 원인을 찾기 어려웠어요"
        :maxlength="255"
      />
      <BaseSelect v-model="jobRoleId" label="관련 직무">
        <option value="">선택</option>
        <option v-if="rolesLoading && !roles.length && jobRoleId !== ''" :value="jobRoleId">
          불러오는 중…
        </option>
        <option v-for="role in roles" :key="role.id" :value="role.id">
          {{ role.name }}
        </option>
      </BaseSelect>
      <p v-if="rolesError" class="text-xs text-danger-ink" role="alert">
        {{ rolesError }}
        <BaseTextButton @click="loadRoles">다시 시도</BaseTextButton>
      </p>
      <p class="text-xs text-notice-ink">수정하거나 삭제하면 관련 분석을 다시 해야 해요.</p>
      <p v-if="error" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="open = false">
        {{ checkin ? '취소' : '건너뛰기' }}
      </BaseButton>
      <BaseButton type="submit" form="checkin-form" :loading="saving" loading-text="저장 중…"
        >저장</BaseButton
      >
    </template>
  </BaseModal>
</template>
