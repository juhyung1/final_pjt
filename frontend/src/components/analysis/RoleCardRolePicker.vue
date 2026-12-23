<script setup lang="ts">
import { computed } from 'vue'
import { holdReasonText } from '@/api/analyses'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { RoleOption } from '@/features/analysis/types/view'

// 직무 희망 카드(S-28)의 직무 고르기 칸. 첫 칸은 꼭 고르고, 고를 직무가 더 있으면 둘째 칸(선택)이 나온다.
// 점수가 없는 직무는 고를 수 없고 이유를 아래에 적는다. 다른 칸에서 고른 직무도 잠근다.
interface Props {
  roles: RoleOption[]
  selectedIds: number[]
  max: number
}

const { roles, selectedIds, max } = defineProps<Props>()
defineEmits<{ (e: 'pick', slot: number, id: number | null): void }>()

const selectable = computed(() => roles.filter((role) => role.selectable))
const unavailable = computed(() => roles.filter((role) => !role.selectable))
const slots = computed(() =>
  Array.from({ length: Math.min(max, selectable.value.length) }, (_, index) => index),
)
const isTaken = (id: number, slot: number) =>
  selectedIds.some((selected, index) => selected === id && index !== slot)
</script>

<template>
  <div class="flex flex-col gap-4">
    <BaseSelect
      v-for="slot in slots"
      :key="slot"
      :label="slot === 0 ? '직무' : '함께 넣을 직무 (선택)'"
      :model-value="selectedIds[slot] ?? ''"
      @update:model-value="$emit('pick', slot, $event === '' ? null : Number($event))"
    >
      <option v-if="slot > 0" value="">넣지 않음</option>
      <option
        v-for="role in selectable"
        :key="role.jobRoleId"
        :value="role.jobRoleId"
        :disabled="isTaken(role.jobRoleId, slot)"
      >
        {{ role.jobRoleName }}
      </option>
    </BaseSelect>
    <ul v-if="unavailable.length > 0" class="flex flex-col gap-1 text-xs text-ink-muted">
      <li v-for="role in unavailable" :key="role.jobRoleId">
        {{ role.jobRoleName }}:
        {{ holdReasonText(role.holdReason) || '아직 보여 줄 점수가 없어요.' }}
      </li>
    </ul>
  </div>
</template>
