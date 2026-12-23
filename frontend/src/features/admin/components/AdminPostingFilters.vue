<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import {
  DEADLINE_STATUS_OPTIONS,
  EXTRACT_STATUS_OPTIONS,
  POSTING_KEYWORD_MAX,
} from '../adminPostingFilters'
import type { AdminPostingDeadlineStatus, AdminPostingExtractStatus } from '@/types/admin'
import type { JobRole } from '@/types/jobRole'

// A-01 목록 위의 검색칸·직무·마감 상태·추출 상태 선택. 값은 부모(useAdminPostings)가 주소와 맞춘다.
interface Props {
  roles: JobRole[]
  jobRoleId: number | null
  deadlineStatus: AdminPostingDeadlineStatus | ''
  extractStatus: AdminPostingExtractStatus | ''
  isFiltered: boolean
}

defineProps<Props>()
const keyword = defineModel<string>('keyword', { required: true })
const emit = defineEmits<{
  (e: 'search'): void
  (e: 'change-role', jobRoleId: number | null): void
  (e: 'change-status', status: AdminPostingDeadlineStatus | ''): void
  (e: 'change-extract', status: AdminPostingExtractStatus | ''): void
  (e: 'reset'): void
}>()
</script>

<template>
  <!-- 1100px 부터는 오른쪽에 등록 버튼이 함께 놓이므로 검색칸이 한 줄을 다 쓰고 선택 상자는 다음 줄에 선다. -->
  <div class="grid grid-cols-2 gap-3 lg:flex lg:items-end min-[1100px]:flex-wrap">
    <div class="col-span-2 min-w-0 flex-1 min-[1100px]:basis-full">
      <BaseSearchBar
        v-model="keyword"
        label="공고 검색"
        placeholder="제목·회사 검색"
        :maxlength="POSTING_KEYWORD_MAX"
        @search="emit('search')"
        @reset="emit('reset')"
      />
    </div>
    <div class="lg:w-40">
      <BaseSelect
        label="직무"
        :model-value="jobRoleId ?? ''"
        @update:model-value="emit('change-role', $event === '' ? null : Number($event))"
      >
        <option value="">전체</option>
        <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
      </BaseSelect>
    </div>
    <div class="lg:w-32">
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
    <div class="lg:w-32">
      <BaseSelect
        label="추출 상태"
        :model-value="extractStatus"
        @update:model-value="emit('change-extract', $event as AdminPostingExtractStatus | '')"
      >
        <option value="">전체</option>
        <option v-for="option in EXTRACT_STATUS_OPTIONS" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </BaseSelect>
    </div>
    <BaseButton v-if="isFiltered" variant="secondary" @click="emit('reset')">초기화</BaseButton>
  </div>
</template>
