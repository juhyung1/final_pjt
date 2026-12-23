<script setup lang="ts">
import RoleCardExperimentPicker from '@/components/analysis/RoleCardExperimentPicker.vue'
import RoleCardRolePicker from '@/components/analysis/RoleCardRolePicker.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import type { CompletedExperiment, RoleOption } from '@/features/analysis/types/view'
import type { ApiError } from '@/types/api'

// 직무 희망 카드(S-28) 오른쪽 "카드에 넣을 것": 직무, 해 본 실험, 한 줄 소개, 닉네임. 고르는 대로 왼쪽 카드가 바뀐다.
interface Props {
  roles: RoleOption[]
  selectedIds: number[]
  max: number
  experiments: CompletedExperiment[]
  chosenExperimentId: number | null
  experimentsError: ApiError | null
}

defineProps<Props>()
defineEmits<{
  (e: 'pick-role', slot: number, id: number | null): void
  (e: 'pick-experiment', id: number | null): void
  (e: 'retry'): void
}>()
const intro = defineModel<string>('intro', { required: true })
const showNickname = defineModel<boolean>('showNickname', { required: true })

const INTRO_MAX = 40
</script>

<template>
  <BaseCard title="카드에 넣을 것">
    <form class="flex flex-col gap-5" @submit.prevent>
      <RoleCardRolePicker
        :roles="roles"
        :selected-ids="selectedIds"
        :max="max"
        @pick="(slot, id) => $emit('pick-role', slot, id)"
      />
      <RoleCardExperimentPicker
        :options="experiments"
        :chosen-id="chosenExperimentId"
        :error="experimentsError"
        @pick="$emit('pick-experiment', $event)"
        @retry="$emit('retry')"
      />
      <BaseInput
        v-model="intro"
        label="한 줄 소개 (선택)"
        placeholder="예: 안정적인 결제 시스템을 만드는 사람"
        :hint="`${INTRO_MAX}자까지 쓸 수 있어요. 카드에만 보이고 따로 저장하지 않아요.`"
        :maxlength="INTRO_MAX"
        autocomplete="off"
      />
      <div>
        <BaseCheckbox v-model="showNickname" label="카드에 내 닉네임 보이기" />
        <p class="mt-1 text-xs text-ink-muted">실명·아이디는 어떤 경우에도 넣지 않아요.</p>
      </div>
    </form>
  </BaseCard>
</template>
