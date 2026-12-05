<script setup lang="ts">
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { ProfileForm } from '@/types/user'
import { EXPLORE_GOALS } from '../exploreGoals'

// 실험 제약(프로필) 입력칸. 가입 2단계(S-02)와 마이페이지(S-03)가 함께 쓴다.
// legacyGoal 은 선택지에 없어 비운 옛 탐색 목표(있으면 안내 문구를 보여 준다).
interface Props {
  legacyGoal?: string
}

const { legacyGoal = '' } = defineProps<Props>()
const model = defineModel<ProfileForm>({ required: true })
</script>

<template>
  <BaseInput v-model="model.weeklyMinutes" label="주당 가용 시간(분)" type="number" min="0" />
  <BaseSelect v-model="model.exploreGoal" label="탐색 목표">
    <option value="">선택 안 함</option>
    <option v-for="goal in EXPLORE_GOALS" :key="goal.value" :value="goal.value">
      {{ goal.label }}
    </option>
  </BaseSelect>
  <p v-if="legacyGoal" class="text-body-sm text-ink-soft">
    전에 입력한 탐색 목표 "{{ legacyGoal }}"는 선택지에 없어 비워 두었어요. 다시 골라 주세요.
  </p>
  <BaseInput v-model="model.projectName" label="프로젝트명" maxlength="255" />
  <BaseInput v-model="model.projectEndDate" label="프로젝트 종료일" type="date" />
  <BaseInput v-model="model.currentRole" label="현재 직무" maxlength="100" />
</template>
