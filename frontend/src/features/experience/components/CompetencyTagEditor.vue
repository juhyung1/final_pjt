<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import type { CompetencyLevel, CompetencyOption, CompetencyTag } from '@/types/experience'
import { useAiCompetencySuggestions } from '../composables/useAiCompetencySuggestions'
import { useCompetencySearch } from '../composables/useCompetencySearch'
import type { AiSuggestion, AiSuggestionState } from '../types/ai'
import AiCompetencySuggestions from './AiCompetencySuggestions.vue'
import CompetencyTagRow from './CompetencyTagRow.vue'

// S-07 역량 태그 영역: 검색해서 추가하고, 고른 태그마다 수준을 정한다. "AI 역량 추천 받기"는 한 일 글을 보고 칩 3개를 제안한다.
interface Props {
  error?: string
  task?: string // AI 추천이 읽는 "한 일" 글
}

const { error = '', task = '' } = defineProps<Props>()
const tags = defineModel<CompetencyTag[]>({ required: true })
const emit = defineEmits<{ (e: 'change'): void }>()

const { search, searching, searchError, availableSuggestions, fetchSuggestions } =
  useCompetencySearch(tags)
const searchWrap = ref<HTMLElement | null>(null)
const ai = useAiCompetencySuggestions(
  () => task,
  (id) => tags.value.some((t) => t.competencyId === id),
)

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
  const [removed] = tags.value.splice(index, 1)
  if (removed) ai.release(removed.competencyId)
  emit('change')
}

// ✓ 확정은 태그로 연결하고, 확정을 취소하면 태그에서 뺀다.
function onAiState(item: AiSuggestion, state: AiSuggestionState) {
  if (state === 'confirmed') addTag(item.competency)
  else if (item.state === 'confirmed') {
    const index = tags.value.findIndex((t) => t.competencyId === item.competency.id)
    if (index >= 0) tags.value.splice(index, 1)
    emit('change')
  }
  ai.setState(item, state)
}

// 태그 영역 오류는 입력칸이 아니라서 부모가 역량 검색칸으로 포커스를 옮길 수 있게 연다.
defineExpose({ focusSearch: () => searchWrap.value?.querySelector('input')?.focus() })
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
    <legend class="mb-2.5 flex items-baseline gap-2 p-0 text-label font-semibold text-ink">
      역량 태그<span class="font-bold text-coral-500" aria-hidden="true">*</span>
      <span class="text-xs font-normal text-ink-muted">1개 이상 골라 주세요</span>
    </legend>

    <div ref="searchWrap" class="flex items-center gap-2">
      <div class="min-w-0 flex-1">
        <BaseInput
          v-model="search"
          type="search"
          aria-label="역량 검색"
          placeholder="역량 검색 (예: REST API)"
          autocomplete="off"
          @keydown.enter.prevent="addFirstSuggestion"
        />
      </div>
      <BaseButton variant="outline" size="frame" @click="addFirstSuggestion">+ 추가</BaseButton>
      <BaseButton variant="secondary" :loading="ai.loading.value" @click="ai.request">
        AI 역량 추천 받기
      </BaseButton>
    </div>
    <p v-if="ai.error.value" class="text-xs text-danger-ink" role="alert">{{ ai.error.value }}</p>

    <p v-if="searchError" class="text-xs text-danger-ink" role="alert">
      {{ searchError }}
      <BaseButton variant="ghost" size="sm" @click="fetchSuggestions">다시 시도</BaseButton>
    </p>
    <template v-else-if="search.trim()">
      <p v-if="searching && !availableSuggestions.length" class="text-xs text-ink-muted">
        <BaseSpinner size="sm" /> 불러오는 중이에요.
      </p>
      <p v-else-if="!availableSuggestions.length" class="text-xs text-ink-muted">
        추가할 수 있는 역량이 없어요.
      </p>
      <ul v-else class="flex max-h-32 flex-wrap gap-2 overflow-y-auto" aria-label="역량 검색 결과">
        <li v-for="c in availableSuggestions" :key="c.id">
          <button
            type="button"
            class="min-h-8 cursor-pointer rounded-full border border-line bg-white px-3 text-label text-ink-soft hover:border-primary-600 hover:bg-primary-50"
            @click="addTag(c)"
          >
            + {{ c.name }}
          </button>
        </li>
      </ul>
    </template>

    <ul v-if="tags.length" class="flex flex-col gap-2.5">
      <CompetencyTagRow
        v-for="(tag, index) in tags"
        :key="tag.competencyId"
        :tag="tag"
        :ai="ai.confirmedIds.value.has(tag.competencyId)"
        :level="tag.level"
        @update:level="setLevel(tag, $event)"
        @remove="removeTag(index)"
      />
    </ul>

    <AiCompetencySuggestions
      v-if="ai.requested.value"
      :items="ai.items.value"
      :confirmed-count="ai.confirmedCount.value"
      :excluded-count="ai.excludedCount.value"
      @set-state="onAiState"
    />

    <p v-if="error" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
  </fieldset>
</template>
