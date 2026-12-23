<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import { DEADLINE_STATUS_OPTIONS, POSTING_KEYWORD_MAX } from '../adminPostingFilters'
import type { AdminPostingDeadlineStatus } from '@/types/admin'
import type { JobRole } from '@/types/jobRole'

// A-01 목록 위의 검색칸·직무 선택·마감 상태 선택. 값은 부모(useAdminPostings)가 주소와 맞춘다.
interface Props {
  roles: JobRole[]
  jobRoleId: number | null
  deadlineStatus: AdminPostingDeadlineStatus | ''
  isFiltered: boolean
}

defineProps<Props>()
const keyword = defineModel<string>('keyword', { required: true })
const emit = defineEmits<{
  (e: 'search'): void
  (e: 'change-role', jobRoleId: number | null): void
  (e: 'change-status', status: AdminPostingDeadlineStatus | ''): void
  (e: 'reset'): void
}>()
</script>

<template>
  <div class="flex flex-col gap-3 md:flex-row md:items-end">
    <div class="min-w-0 flex-1">
      <BaseSearchBar
        v-model="keyword"
        label="공고 검색"
        placeholder="제목·회사 검색"
        :maxlength="POSTING_KEYWORD_MAX"
        @search="emit('search')"
        @reset="emit('reset')"
      />
    </div>
    <div class="md:w-44">
      <BaseSelect
        label="직무"
        :model-value="jobRoleId ?? ''"
        @update:model-value="emit('change-role', $event === '' ? null : Number($event))"
      >
        <option value="">전체</option>
        <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
      </BaseSelect>
    </div>
    <div class="md:w-36">
      <BaseSelect
        label="마감 상태"
        :model-value="deadlineStatus"
        @update:model-value="emit('change-status', $event as AdminPostingDeadlineStatus | '')"
      >
        <option value="">전체</option>
        <option v-for="option in DEADLINE_STATUS_OPTIONS" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </BaseSelect>
    </div>
    <BaseButton v-if="isFiltered" variant="secondary" @click="emit('reset')">초기화</BaseButton>
  </div>
</template>
