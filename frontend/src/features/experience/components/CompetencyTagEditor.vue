<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import type { CompetencyLevel, CompetencyOption, CompetencyTag } from '@/types/experience'
import { useCompetencySearch } from '../composables/useCompetencySearch'
import CompetencyTagRow from './CompetencyTagRow.vue'

// S-07 역량 태그 영역: 검색해서 추가하고, 고른 태그마다 수준을 정한다.
interface Props {
  error?: string
}

const { error = '' } = defineProps<Props>()
const tags = defineModel<CompetencyTag[]>({ required: true })
const emit = defineEmits<{ (e: 'change'): void }>()

const { search, searching, searchError, availableSuggestions, fetchSuggestions } =
  useCompetencySearch(tags)
const searchWrap = ref<HTMLElement | null>(null)

function addTag(competency: CompetencyOption) {
  if (tags.value.some((t) => t.competencyId === competency.id)) return
  tags.value.push({ competencyId: competency.id, name: competency.name, level: null })
  emit('change')
}

function addFirstSuggestion() {
  const first = availableSuggestions.value[0]
  if (first) addTag(first)
}

function setLevel(tag: CompetencyTag, level: CompetencyLevel | null) {
  tag.level = level
  emit('change')
}

function removeTag(index: number) {
  tags.value.splice(index, 1)
  emit('change')
}

// 태그 영역 오류는 입력칸이 아니라서 부모가 역량 검색칸으로 포커스를 옮길 수 있게 연다.
defineExpose({ focusSearch: () => searchWrap.value?.querySelector('input')?.focus() })
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
    <legend class="mb-2.5 flex items-baseline gap-2 p-0 text-label font-semibold text-ink">
      역량 태그<span class="font-bold text-required" aria-hidden="true">*</span>
      <span class="text-caption font-normal text-ink-muted">1개 이상 골라 주세요</span>
    </legend>

    <div ref="searchWrap" class="flex items-center gap-2">
      <div class="min-w-0 flex-1">
        <BaseInput
          v-model="search"
          type="search"
          aria-label="역량 검색"
          placeholder="역량 검색 (예: SQL)"
          autocomplete="off"
          @keydown.enter.prevent="addFirstSuggestion"
        />
      </div>
      <BaseButton variant="secondary" @click="addFirstSuggestion">+ 추가</BaseButton>
    </div>

    <p v-if="searchError" class="text-caption text-danger-ink" role="alert">
      {{ searchError }}
      <BaseButton variant="ghost" size="sm" @click="fetchSuggestions">다시 시도</BaseButton>
    </p>
    <p v-else-if="searching && !availableSuggestions.length" class="text-caption text-ink-muted">
      <BaseSpinner size="sm" /> 불러오는 중이에요.
    </p>
    <p v-else-if="!availableSuggestions.length" class="text-caption text-ink-muted">
      추가할 수 있는 역량이 없어요.
    </p>
    <ul v-else class="flex max-h-32 flex-wrap gap-2 overflow-y-auto" aria-label="역량 검색 결과">
      <li v-for="c in availableSuggestions" :key="c.id">
        <button
          type="button"
          class="min-h-8 cursor-pointer rounded-full border border-line bg-white px-3 text-label text-ink-soft hover:border-primary hover:bg-primary-soft"
          @click="addTag(c)"
        >
          + {{ c.name }}
        </button>
      </li>
    </ul>

    <ul v-if="tags.length" class="flex flex-col gap-2.5">
      <CompetencyTagRow
        v-for="(tag, index) in tags"
        :key="tag.competencyId"
        :tag="tag"
        :level="tag.level"
        @update:level="setLevel(tag, $event)"
        @remove="removeTag(index)"
      />
    </ul>

    <p v-if="error" class="text-caption text-danger-ink" role="alert">{{ error }}</p>
  </fieldset>
</template>
