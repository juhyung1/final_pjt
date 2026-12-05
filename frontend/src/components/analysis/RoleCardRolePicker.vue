<script setup lang="ts">
import { holdReasonText } from '@/api/analyses'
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
        <label
          :class="
            cn(
              'flex min-h-10 items-start gap-2 py-1 text-body-md text-ink',
              !role.selectable && 'text-ink-muted',
            )
          "
        >
          <input
            class="mt-1 size-4.5 flex-none"
            type="checkbox"
            :checked="selectedIds.includes(role.jobRoleId)"
            :disabled="
              !role.selectable ||
              (!selectedIds.includes(role.jobRoleId) && selectedIds.length >= max)
            "
            @change="$emit('toggle', role.jobRoleId, !selectedIds.includes(role.jobRoleId))"
          />
          <span>{{ role.jobRoleName }}</span>
        </label>
        <p v-if="!role.selectable" class="mt-1 text-body-sm text-ink-muted">
          {{ holdReasonText(role.holdReason) || '아직 보여 줄 점수가 없어요.' }}
        </p>
      </li>
    </ul>
    <p class="mt-1 text-body-sm text-ink-muted">
      최대 {{ max }}개까지 고를 수 있어요. 두 직무는 나란히 보이고 순위는 매기지 않아요.
    </p>
  </fieldset>
</template>
