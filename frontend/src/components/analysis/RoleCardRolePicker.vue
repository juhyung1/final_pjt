<script setup lang="ts">
import { holdReasonText } from '@/api/analyses'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import { cn } from '@/utils/cn'
import type { RoleOption } from '@/features/analysis/types/view'

// 역할 희망 카드(S-28)의 "직무 (1~2개)" 선택. 점수가 없는 직무는 고를 수 없고 이유를 보여 준다.
// 최대 개수에 닿으면 아직 안 고른 직무는 잠긴다.
interface Props {
  roles: RoleOption[]
  selectedIds: number[]
  max: number
}

const { roles, selectedIds, max } = defineProps<Props>()
defineEmits<{ (e: 'toggle', id: number, checked: boolean): void }>()
</script>

<template>
  <fieldset class="m-0 min-w-0 border-0 p-0">
    <legend class="mb-2 p-0 text-body-md font-semibold text-ink">직무 (1~2개)</legend>
    <ul class="flex flex-col gap-2">
      <li v-for="role in roles" :key="role.jobRoleId">
        <BaseCheckbox
          :model-value="selectedIds.includes(role.jobRoleId)"
          :disabled="
            !role.selectable || (!selectedIds.includes(role.jobRoleId) && selectedIds.length >= max)
          "
          :label="role.jobRoleName"
          :class="cn('min-h-10 text-body-md', !role.selectable && 'text-ink-muted')"
          @update:model-value="$emit('toggle', role.jobRoleId, $event === true)"
        />
        <p v-if="!role.selectable" class="mt-1 text-sm text-ink-muted">
          {{ holdReasonText(role.holdReason) || '아직 보여 줄 점수가 없어요.' }}
        </p>
      </li>
    </ul>
    <p class="mt-1 text-sm text-ink-muted">
      최대 {{ max }}개까지 고를 수 있어요. 두 직무는 나란히 보이고 순위는 매기지 않아요.
    </p>
  </fieldset>
</template>
