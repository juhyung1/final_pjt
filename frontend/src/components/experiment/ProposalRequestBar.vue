<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { JobRoleOption } from '@/types/experience'

// S-12 위쪽 줄: 직무 고르기 · 기준 · 제안 받기 · 직접 정하기(12/23). 채운 파란 버튼은 "AI 제안 받기" 하나다.
interface Props {
  jobRoleId: string
  roles: JobRoleOption[]
  rolesError: boolean
  /** "12/14 분석 · 백엔드 · 주 120분" */
  basis: string
  /** 경험 공백(S-22)에서 고른 역량 이름 */
  competencyName?: string
  busy: boolean
  disabled: boolean
  /** 이미 한 번 요청했으면 "다시 제안 받기"로 바뀐다 */
  requested: boolean
  writeLink: RouteLocationRaw
}

const { jobRoleId, rolesError, competencyName = '' } = defineProps<Props>()
defineEmits<{ (e: 'roleChange', value: string | number): void; (e: 'request'): void }>()

// 직무 칸 도움말은 행 밖(아래)에 둔다. 선택칸 아래에 붙이면 행이 커져 items-end 인 버튼이 선택칸에서 떨어진다.
const roleHint = computed(() => {
  if (rolesError) return '직무 목록을 불러오지 못했어요. 새로고침한 뒤 다시 골라 주세요.'
  return jobRoleId ? '' : '제안받을 직무를 먼저 골라 주세요.'
})
</script>

<template>
  <BaseCard padding="sm" gap="tight">
    <div class="flex flex-wrap items-end gap-4">
      <div class="w-55 shrink-0">
        <!-- 제안을 받는 동안에는 직무를 못 바꾸게 한다. 바꾸면 이전 직무의 제안이 새 직무 이름 아래 뜬다. -->
        <BaseSelect
          :model-value="jobRoleId"
          :disabled="busy"
          label="직무"
          :aria-describedby="roleHint ? 'proposal-role-hint' : undefined"
          @update:model-value="$emit('roleChange', $event)"
        >
          <option value="" disabled>직무를 골라 주세요</option>
          <option v-for="role in roles" :key="role.id" :value="String(role.id)">
            {{ role.name }}
          </option>
        </BaseSelect>
      </div>
      <div class="flex min-w-40 flex-1 flex-col gap-1">
        <p class="text-xs font-semibold text-ink-muted">기준</p>
        <p class="text-body-md font-semibold text-ink">{{ basis }}</p>
      </div>
      <BaseButton
        :variant="requested ? 'secondary' : 'primary'"
        :loading="busy"
        loading-text="제안 받는 중…"
        :disabled="disabled"
        @click="$emit('request')"
      >
        {{ requested ? '다시 제안 받기' : 'AI 제안 받기' }}
      </BaseButton>
      <BaseButton variant="secondary" :to="writeLink">
        <BaseIcon name="plus" :size="16" />직접 정하기
      </BaseButton>
    </div>
    <AiQuotaNotice class="block text-right" />
    <p v-if="roleHint" id="proposal-role-hint" class="text-xs text-text-muted">{{ roleHint }}</p>
    <p v-if="competencyName" class="text-sm text-ink-soft" role="status">
      경험 공백에서 고른 역량: <strong class="text-ink">{{ competencyName }}</strong
      >. 제안은 직무 기준으로 받아요. 이 역량을 채우는 실험을 골라 보세요.
    </p>
  </BaseCard>
</template>
