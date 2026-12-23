<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { SEARCH_INS } from '@/features/community/postSearchScope'
import { roleOptions } from '@/features/experience/experienceFilterChips'
import type { PostSearchIn } from '@/types/community'
import type { JobRole } from '@/types/jobRole'
import { NO_ROLE_LABEL, NO_ROLE_QUERY } from '@/utils/postRole'

// S-23 필터 창(검색창의 깔때기 버튼으로 연다): 직무 · 검색 범위. 고르면 바로 주소가 바뀐다.
// 직무 칩은 경험 목록 필터와 같은 약어(BE·FE…, 낭독기에는 전체 이름)이고 "직무 무관"만 더 있다.
interface Props {
  roles: JobRole[]
  jobRoleId: string
  searchIn: PostSearchIn
}

const { roles } = defineProps<Props>()
defineEmits<{
  (e: 'select-role', value: string): void
  (e: 'select-search-in', value: string): void
  (e: 'reset'): void
  (e: 'close'): void
}>()

const jobOptions = computed(() => {
  const options = roleOptions(roles)
  const noRole = { value: NO_ROLE_QUERY, label: NO_ROLE_LABEL, fullLabel: NO_ROLE_LABEL }
  return [...options.slice(0, -1), noRole, ...options.slice(-1)]
})
</script>

<template>
  <BaseCard as="form" gap="loose" aria-label="게시글 필터" @submit.prevent>
    <div class="flex items-center gap-3">
      <h2 class="mr-auto font-heading text-title-sm text-ink">필터</h2>
      <BaseTextButton @click="$emit('reset')">필터 초기화</BaseTextButton>
      <button
        type="button"
        class="-mr-2 flex size-8 cursor-pointer items-center justify-center rounded-md text-xl text-text-muted hover:bg-neutral-100"
        aria-label="필터 닫기"
        @click="$emit('close')"
      >
        ×
      </button>
    </div>
    <BaseOptionGroup
      :model-value="jobRoleId"
      :options="jobOptions"
      name="community-job-role"
      label="직무"
      variant="chip"
      @update:model-value="$emit('select-role', $event ?? '')"
    />
    <BaseSelect
      :model-value="searchIn"
      label="검색 범위"
      @update:model-value="$emit('select-search-in', String($event))"
    >
      <option v-for="scope in SEARCH_INS" :key="scope.value" :value="scope.value">
        {{ scope.label }}
      </option>
    </BaseSelect>
  </BaseCard>
</template>
