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
import BaseCard from '@/components/common/BaseCard.vue'

// S-19 등록 공고 필터 카드(검색창의 깔때기 버튼으로 연다): 직무 · 기술 · 필수/우대 · 경력 · 내 공백 역량만 · 상시채용 · 마감 공고 포함.
// 조건은 주소 쿼리가 진짜 값이라 이 컴포넌트는 값을 들고 있지 않고, 바꾸고 싶은 값(patch)만 알린다.
interface Props {
  filters: PostingFilters
  roles: JobRole[]
  isLoggedIn: boolean
  loginLink: RouteLocationRaw
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'change', patch: Record<string, string | string[]>): void
  (e: 'select-skill', skill: Skill): void
  (e: 'remove-skill', id: string): void
  (e: 'reset'): void
  (e: 'close'): void
}>()

// 필수·우대는 따로 켜고 끈다. 둘 다 켜면 필수·우대를 모두 포함한다(주소에 requirementType 이 반복된다).
const toggleRequirement = (kind: 'REQUIRED' | 'PREFERRED', on: boolean) => {
  const rest = props.filters.requirementType.filter((type) => type !== kind)
  emit('change', { requirementType: on ? [...rest, kind] : rest })
}
const CAREER_OPTIONS = CAREER_CONDITIONS.filter((c) => c.value !== 'ANY')
const flag = (checked: boolean): string => (checked ? 'true' : '')
</script>

<template>
  <BaseCard
    as="form"
    gap="loose"
    class="w-full shrink-0 self-start"
    aria-label="공고 필터"
    @submit.prevent
  >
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

    <BaseSelect
      :model-value="filters.jobRoleId"
      label="직무"
      @update:model-value="$emit('change', { jobRoleId: String($event) })"
    >
      <option value="">전체</option>
      <option v-for="role in roles" :key="role.id" :value="String(role.id)">{{ role.name }}</option>
    </BaseSelect>

    <SkillPicker
      :skills="filters.skills"
      @select="$emit('select-skill', $event)"
      @remove="$emit('remove-skill', $event)"
    />

    <fieldset class="flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend class="mb-2 text-sm font-semibold text-text">필수 / 우대</legend>
      <FilterCheckbox
        label="필수"
        :model-value="filters.requirementType.includes('REQUIRED')"
        :disabled="!filters.skillId"
        @update:model-value="toggleRequirement('REQUIRED', $event)"
      />
      <FilterCheckbox
        label="우대"
        :model-value="filters.requirementType.includes('PREFERRED')"
        :disabled="!filters.skillId"
        @update:model-value="toggleRequirement('PREFERRED', $event)"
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
        label="상시채용"
        :model-value="filters.alwaysOpen"
        @update:model-value="$emit('change', { alwaysOpen: flag($event) })"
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
  </BaseCard>
</template>
