<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { CAREER_CONDITIONS, POSTING_SORTS } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import type { PostingFilters } from '@/features/posting/types/view'
import type { JobRole } from '@/types/jobRole'
import type { Skill } from '@/types/posting'
import FilterCheckbox from './FilterCheckbox.vue'
import SkillPicker from './SkillPicker.vue'

// S-19 등록 공고 검색 틀: 검색어 · 직무 · 기술 · 경력 · 체크(필수만·내 공백 역량·마감 포함) · 정렬.
// 조건은 주소 쿼리가 진짜 값이라 이 컴포넌트는 값을 들고 있지 않고, 바꾸고 싶은 값(patch)만 알린다.
interface Props {
  filters: PostingFilters
  roles: JobRole[]
  hasFilter: boolean
  isLoggedIn: boolean
  loginLink: RouteLocationRaw
}

defineProps<Props>()
defineEmits<{
  (e: 'search'): void
  (e: 'change', patch: Record<string, string>): void
  (e: 'select-skill', skill: Skill): void
  (e: 'clear-skill'): void
  (e: 'reset'): void
}>()

const keyword = defineModel<string>('keyword', { default: '' })

const CAREER_OPTIONS = CAREER_CONDITIONS.filter((c) => c.value !== 'ANY')
const flag = (checked: boolean): string => (checked ? 'true' : '')
</script>

<template>
  <BaseCard as="form" role="search" aria-label="등록 공고 검색" @submit.prevent="$emit('search')">
    <div class="flex items-end gap-2">
      <div class="min-w-0 flex-1">
        <BaseInput v-model="keyword" label="검색어" type="search" placeholder="회사나 공고 제목" />
      </div>
      <BaseButton type="submit">검색</BaseButton>
    </div>

    <div class="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 md:grid-cols-3">
      <BaseSelect
        :model-value="filters.jobRoleId"
        label="직무"
        @update:model-value="$emit('change', { jobRoleId: String($event) })"
      >
        <option value="">전체</option>
        <option v-for="role in roles" :key="role.id" :value="String(role.id)">
          {{ role.name }}
        </option>
      </BaseSelect>
      <SkillPicker
        :skill-name="filters.skillName || (filters.skillId ? `기술 ${filters.skillId}` : '')"
        @select="$emit('select-skill', $event)"
        @clear="$emit('clear-skill')"
      />
      <BaseSelect
        :model-value="filters.career"
        label="경력"
        @update:model-value="$emit('change', { career: String($event) })"
      >
        <option value="">전체</option>
        <option v-for="c in CAREER_OPTIONS" :key="c.value" :value="c.value">{{ c.label }}</option>
      </BaseSelect>
    </div>

    <div class="flex flex-wrap gap-x-5 gap-y-2">
      <FilterCheckbox
        label="필수만"
        :model-value="filters.requirementType === 'REQUIRED'"
        :disabled="!filters.skillId"
        @update:model-value="$emit('change', { requirementType: $event ? 'REQUIRED' : '' })"
      />
      <FilterCheckbox
        label="내 공백 역량"
        :model-value="filters.gapOnly"
        :disabled="!isLoggedIn"
        @update:model-value="$emit('change', { gapOnly: flag($event) })"
      />
      <FilterCheckbox
        label="마감 포함"
        :model-value="filters.includeExpired"
        @update:model-value="$emit('change', { includeExpired: flag($event) })"
      />
    </div>
    <p v-if="!filters.skillId" class="text-body-sm text-ink-muted">
      필수만 보려면 먼저 기술을 골라 주세요.
    </p>
    <p v-if="!isLoggedIn" class="text-body-sm text-ink-muted">
      추천순과 내 공백 역량은
      <RouterLink class="text-primary" :to="loginLink">로그인</RouterLink>하면 쓸 수 있어요.
    </p>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0 flex-1 basis-56 sm:max-w-56">
        <BaseSelect
          :model-value="filters.sort"
          label="정렬"
          @update:model-value="
            $emit('change', { sort: $event === 'deadline' ? '' : String($event) })
          "
        >
          <option
            v-for="s in POSTING_SORTS"
            :key="s.value"
            :value="s.value"
            :disabled="s.memberOnly && !isLoggedIn"
          >
            {{ s.label }}{{ s.memberOnly && !isLoggedIn ? ' (로그인 필요)' : '' }}
          </option>
        </BaseSelect>
      </div>
      <BaseButton v-if="hasFilter" variant="ghost" size="sm" @click="$emit('reset')">
        필터 초기화
      </BaseButton>
    </div>
  </BaseCard>
</template>
