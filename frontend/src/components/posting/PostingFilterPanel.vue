<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { CAREER_CONDITIONS } from '@/api/postings'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { PostingFilters } from '@/features/posting/types/view'
import type { JobRole } from '@/types/jobRole'
import type { Skill } from '@/types/posting'
import FilterCheckbox from './FilterCheckbox.vue'
import SkillPicker from './SkillPicker.vue'

// S-19 왼쪽 필터 카드(너비 300, 안쪽 24, 간격 18): 직무 · 기술 · 필수/우대 · 경력 · 내 공백 역량만 · 마감 공고 포함.
// 조건은 주소 쿼리가 진짜 값이라 이 컴포넌트는 값을 들고 있지 않고, 바꾸고 싶은 값(patch)만 알린다.
interface Props {
  filters: PostingFilters
  roles: JobRole[]
  isLoggedIn: boolean
  loginLink: RouteLocationRaw
}

defineProps<Props>()
defineEmits<{
  (e: 'change', patch: Record<string, string>): void
  (e: 'select-skill', skill: Skill): void
  (e: 'clear-skill'): void
  (e: 'reset'): void
}>()

const CAREER_OPTIONS = CAREER_CONDITIONS.filter((c) => c.value !== 'ANY')
const flag = (checked: boolean): string => (checked ? 'true' : '')
</script>

<template>
  <form
    class="flex w-full shrink-0 flex-col gap-4.5 self-start rounded-lg border border-line-card bg-surface p-6 lg:w-75"
    aria-label="공고 필터"
    @submit.prevent
  >
    <div class="flex items-center gap-3">
      <h2 class="mr-auto font-heading text-title-sm text-ink">필터</h2>
      <BaseTextButton @click="$emit('reset')">필터 초기화</BaseTextButton>
    </div>

    <BaseSelect
      :model-value="filters.jobRoleId"
      label="직무"
      @update:model-value="$emit('change', { jobRoleId: String($event) })"
    >
      <option value="">전체</option>
      <option v-for="role in roles" :key="role.id" :value="String(role.id)">{{ role.name }}</option>
    </BaseSelect>

    <SkillPicker
      :skill-name="filters.skillName || (filters.skillId ? `기술 ${filters.skillId}` : '')"
      @select="$emit('select-skill', $event)"
      @clear="$emit('clear-skill')"
    />

    <fieldset class="flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend class="mb-2 text-sm font-semibold text-text">필수 / 우대</legend>
      <FilterCheckbox
        label="필수만"
        :model-value="filters.requirementType === 'REQUIRED'"
        :disabled="!filters.skillId"
        @update:model-value="$emit('change', { requirementType: $event ? 'REQUIRED' : '' })"
      />
      <FilterCheckbox
        label="우대만"
        :model-value="filters.requirementType === 'PREFERRED'"
        :disabled="!filters.skillId"
        @update:model-value="$emit('change', { requirementType: $event ? 'PREFERRED' : '' })"
      />
      <p class="text-xs text-text-muted">기술을 고른 뒤에만 켤 수 있어요</p>
    </fieldset>

    <BaseSelect
      :model-value="filters.career"
      label="경력"
      @update:model-value="$emit('change', { career: String($event) })"
    >
      <option value="">전체</option>
      <option v-for="c in CAREER_OPTIONS" :key="c.value" :value="c.value">{{ c.label }}</option>
    </BaseSelect>

    <div class="flex flex-col gap-2.5">
      <FilterCheckbox
        label="내 공백 역량만"
        :model-value="filters.gapOnly"
        :disabled="!isLoggedIn"
        @update:model-value="$emit('change', { gapOnly: flag($event) })"
      />
      <FilterCheckbox
        label="마감 공고 포함"
        :model-value="filters.includeExpired"
        @update:model-value="$emit('change', { includeExpired: flag($event) })"
      />
      <p v-if="!isLoggedIn" class="text-xs text-text-muted">
        <RouterLink class="font-semibold text-primary-600" :to="loginLink">로그인</RouterLink>하면
        "내 공백 역량"과 추천순을 쓸 수 있어요
      </p>
    </div>
  </form>
</template>
