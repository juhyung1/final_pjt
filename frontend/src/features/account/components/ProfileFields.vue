<script setup lang="ts">
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { ProfileForm } from '@/types/user'
import { EXPLORE_GOALS } from '../exploreGoals'

// 실험 제약(프로필) 입력칸. 가입 2단계(S-02)와 마이페이지(S-03)가 함께 쓴다. 부모가 2열 격자 안에 놓는다.
// legacyGoal 은 선택지에 없어 비운 옛 탐색 목표(있으면 안내 문구를 보여 준다).
// unitInLabel 이면 단위를 라벨에 적고("주당 쓸 수 있는 시간 (분)", S-02), 아니면 칸 안 오른쪽에 "분"을 붙인다(S-03).
interface Props {
  legacyGoal?: string
  unitInLabel?: boolean
}

const { legacyGoal = '', unitInLabel = false } = defineProps<Props>()
const model = defineModel<ProfileForm>({ required: true })
</script>

<template>
  <BaseInput
    v-model="model.weeklyMinutes"
    :label="unitInLabel ? '주당 쓸 수 있는 시간 (분)' : '주당 쓸 수 있는 시간'"
    :suffix="unitInLabel ? '' : '분'"
    type="number"
    inputmode="numeric"
    enterkeyhint="next"
    min="0"
  />
  <BaseSelect v-model="model.exploreGoal" label="탐색 목표">
    <option value="">선택</option>
    <option v-for="goal in EXPLORE_GOALS" :key="goal.value" :value="goal.value">
      {{ goal.label }}
    </option>
  </BaseSelect>
  <p v-if="legacyGoal" class="text-sm text-ink-soft sm:col-span-2">
    전에 입력한 탐색 목표 "{{ legacyGoal }}"는 선택지에 없어 비워 두었어요. 다시 골라 주세요.
  </p>
  <BaseInput
    v-model="model.projectName"
    label="프로젝트명"
    placeholder="예: 팀 프로젝트"
    maxlength="255"
  />
  <BaseDateInput v-model="model.projectEndDate" label="프로젝트 종료일" />
  <div class="sm:col-span-2">
    <BaseInput
      v-model="model.currentRole"
      label="현재 직무"
      placeholder="예: 백엔드 (준비 중)"
      maxlength="100"
    />
  </div>
</template>
