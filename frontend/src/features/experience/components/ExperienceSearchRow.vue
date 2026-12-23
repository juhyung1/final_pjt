<script setup lang="ts">
import { computed } from 'vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import BaseSearchBar from '@/components/common/BaseSearchBar.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import type { JobRoleOption } from '@/types/experience'
import { KEYWORD_MAX } from '../experienceFilterChips'

// S-06 맨 위 줄: 검색칸(Enter 로 찾기)과 직무 고르기(누르면 바로 거름). 직무를 못 불러오면 검색칸만 보인다.
interface Props {
  roles: JobRoleOption[]
  rolesLoading: boolean
  jobRoleId: string
}

const { roles } = defineProps<Props>()
defineEmits<{
  (e: 'search'): void
  (e: 'reset'): void
  (e: 'select-role', jobRoleId: string): void
}>()
const keyword = defineModel<string>('keyword', { required: true })

const options = computed(() => [
  { value: '', label: '전체' },
  ...roles.map((role) => ({ value: String(role.id), label: role.name })),
])
</script>

<template>
  <div class="flex flex-wrap items-center gap-3">
    <div class="w-full min-w-0 lg:w-auto lg:flex-1">
      <BaseSearchBar
        v-model="keyword"
        label="경험 검색"
        recent-scope="experience"
        placeholder="제목·키워드 검색"
        :maxlength="KEYWORD_MAX"
        @search="$emit('search')"
        @reset="$emit('reset')"
      />
    </div>
    <!-- 좁은 화면에서는 직무 칩이 두 줄(44×2 + 간격 6)로 접힌다 -->
    <BaseSkeleton v-if="rolesLoading" size-class="h-23.5 w-full md:h-9 md:w-96" />
    <BaseOptionGroup
      v-else-if="roles.length"
      :model-value="jobRoleId"
      :options="options"
      name="experience-job-role"
      label="직무"
      variant="chip"
      @update:model-value="$emit('select-role', $event ?? '')"
    />
  </div>
</template>
