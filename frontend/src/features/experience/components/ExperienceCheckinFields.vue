<script setup lang="ts">
import { CHECKIN_REASONS } from '@/api/experiences'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Option } from '@/types/common'
import type { CheckinScore, JobRoleOption } from '@/types/experience'
import type { CheckinErrorMap, CheckinFormValues } from '../types/form'
import CheckinChoiceField from './CheckinChoiceField.vue'

// 체크아웃 입력칸. 새 기록 작성 화면과 체크아웃 모달이 같은 칸을 쓴다. 저장과 검사는 부모가 맡는다.
interface Props {
  errors: CheckinErrorMap
  roles: JobRoleOption[]
  rolesLoading?: boolean
  rolesError?: string
}

const { rolesLoading = false, rolesError = '' } = defineProps<Props>()
defineEmits<{
  (e: 'clear', field: keyof CheckinErrorMap): void
  (e: 'retry'): void
}>()
const values = defineModel<CheckinFormValues>({ required: true })

const SCORES: Option<CheckinScore>[] = ([1, 2, 3, 4, 5] as const).map((n) => ({
  value: n,
  label: String(n),
}))
</script>

<template>
  <div class="flex flex-col gap-4.5">
    <CheckinChoiceField
      v-model="values.reason"
      label="이 일을 어떻게 하게 됐나요?"
      name="checkin-reason"
      :options="CHECKIN_REASONS"
      :error="errors.reason"
      @change="$emit('clear', 'reason')"
    />
    <CheckinChoiceField
      v-model="values.retryIntent"
      label="다시 하고 싶은 정도"
      name="checkin-retry"
      :options="SCORES"
      variant="solid"
      hint="1 다시 하고 싶지 않다 ~ 5 꼭 다시 하고 싶다"
      :error="errors.retryIntent"
      @change="$emit('clear', 'retryIntent')"
    />
    <CheckinChoiceField
      v-model="values.immersion"
      label="몰입도"
      name="checkin-immersion"
      :options="SCORES"
      variant="solid"
      hint="1 전혀 몰입하지 못했다 ~ 5 매우 몰입했다"
      note="몰입도는 점수 계산에는 쓰지 않고, 근거 표시와 AI 브리핑 참고에 써요."
      :error="errors.immersion"
      @change="$emit('clear', 'immersion')"
    />
    <div class="flex flex-col gap-1.5">
      <BaseSelect
        v-model="values.jobRole"
        label="관련 직무"
        required
        :error="errors.jobRoleId"
        :hint="
          values.jobRole === 'none'
            ? '직무를 고르지 않으면 다시 하고 싶은 정도 점수에는 들어가지 않아요. 나중에 고칠 수 있어요.'
            : ''
        "
        @change="$emit('clear', 'jobRoleId')"
      >
        <option value="" disabled>선택</option>
        <option
          v-if="rolesLoading && !roles.length && typeof values.jobRole === 'number'"
          :value="values.jobRole"
        >
          불러오는 중…
        </option>
        <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
        <option value="none">아직 모르겠어요</option>
      </BaseSelect>
      <p v-if="rolesError" class="text-label text-danger-600" role="alert">
        {{ rolesError }}
        <BaseTextButton class="underline" @click="$emit('retry')">다시 시도</BaseTextButton>
      </p>
    </div>
    <BaseInput
      v-model="values.difficulty"
      label="어려웠던 이유 (선택)"
      :maxlength="255"
      placeholder="예: 에러 원인을 찾기 어려웠어요"
      :error="errors.difficulty"
      @input="$emit('clear', 'difficulty')"
    />
  </div>
</template>
