<script setup lang="ts">
import { ref } from 'vue'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import type { CompetencyLevel, CompetencyOption, CompetencyTag } from '@/types/experience'
import {
  useAiCompetencySuggestions,
  type SkillDraft,
} from '../composables/useAiCompetencySuggestions'
import { useCompetencySearch } from '../composables/useCompetencySearch'
import type { AiSuggestion } from '../types/ai'
import AiCompetencySuggestions from './AiCompetencySuggestions.vue'
import CompetencyPicker from './CompetencyPicker.vue'
import CompetencyTagRow from './CompetencyTagRow.vue'

// S-07 역량 태그 영역: 직무 탭이나 검색에서 눌러 추가하고, 고른 태그마다 수준을 정한다. "AI 역량 추천 받기"는 저장된 기록을 서버가 읽어 칩 최대 3개를 제안한다.
interface Props {
  error?: string
  jobRoleId?: number | string | null
  experienceId?: number | null // 저장된 기록의 id. 새로 쓰는 중이면 없어서 draft(지금 입력한 글)로 추천을 받는다
  draft?: SkillDraft
}

const props = withDefaults(defineProps<Props>(), {
  error: '',
  experienceId: null,
  jobRoleId: null,
  draft: () => ({ type: '', text: '' }),
})
const tags = defineModel<CompetencyTag[]>({ required: true })
const emit = defineEmits<{ (e: 'change'): void }>()

const {
  search,
  searching,
  searchError,
  availableSuggestions,
  groups,
  isSearchResult,
  firstMatch,
  fetchSuggestions,
} = useCompetencySearch(tags)
const searchWrap = ref<HTMLElement | null>(null)
const ai = useAiCompetencySuggestions(
  () => props.experienceId,
  (id) => tags.value.some((t) => t.competencyId === id),
  applyConfirmed,
  () => props.draft,
)

function addTag(competency: CompetencyOption) {
  if (tags.value.some((t) => t.competencyId === competency.id)) return
  tags.value.push({ competencyId: competency.id, name: competency.name, level: null })
  emit('change')
}

function addFirstSuggestion() {
  if (firstMatch.value) addTag(firstMatch.value)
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

// 서버가 확정한 추천은 이미 경험 태그가 됐다. 폼에도 같은 태그를 넣어, 저장할 때 태그 목록이 서버와 어긋나지 않게 한다.
function applyConfirmed(item: AiSuggestion) {
  const existing = tags.value.find((t) => t.competencyId === item.competency.id)
  if (existing) existing.level = item.level
  else
    tags.value.push({
      competencyId: item.competency.id,
      name: item.competency.name,
      level: item.level,
    })
  emit('change')
}

// 태그 영역 오류는 입력칸이 아니라서 부모가 역량 검색칸으로 포커스를 옮길 수 있게 연다.
defineExpose({ focusSearch: () => searchWrap.value?.querySelector('input')?.focus() })
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
    <legend
      class="mb-2.5 flex flex-wrap items-baseline gap-x-2 p-0 text-label font-semibold text-ink"
    >
      역량 태그
      <span class="text-xs font-normal text-ink-muted"
        >없어도 저장할 수 있어요 · 도움받아: 설명이나 예시를 보며 · 혼자: 혼자 힘으로 끝까지</span
      >
    </legend>

    <div ref="searchWrap">
      <BaseInput
        v-model="search"
        type="search"
        enterkeyhint="search"
        aria-label="역량 검색"
        placeholder="역량 검색 (예: 서버, 테스트, 화면)"
        autocomplete="off"
        @keydown.enter.prevent="addFirstSuggestion"
      />
    </div>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="ai.isBusy.value"
        loading-text="추천 중…"
        @click="ai.request"
      >
        AI 역량 추천 받기
      </BaseButton>
      <span class="text-xs text-ink-muted">{{
        props.experienceId === null
          ? '지금 쓴 내용으로 추천해요. 하루 AI 한도 1회를 써요.'
          : '저장된 기록으로 추천해요. 고친 내용은 저장한 뒤에 반영돼요.'
      }}</span>
    </div>
    <AiQuotaNotice class="block text-right" />
    <AiStatus
      v-if="
        ['pending', 'running', 'failed', 'timeout'].includes(ai.job.status.value) ||
        ai.job.stoppedWaiting.value
      "
      :status="ai.job.status.value"
      :error="ai.job.error.value"
      feature="SKILL_TAG"
      cancelable
      :resumable="ai.job.stoppedWaiting.value"
      @retry="ai.job.retry"
      @cancel="ai.job.cancel"
      @resume="ai.job.resume"
    >
      역량은 직접 골라 추가할 수 있어요.
    </AiStatus>
    <p v-if="ai.error.value" class="text-xs text-danger-ink" role="alert">{{ ai.error.value }}</p>

    <p v-if="searchError" class="text-xs text-danger-ink" role="alert">
      {{ searchError }}
      <BaseButton
        variant="ghost"
        size="sm"
        :loading="searching"
        loading-text="불러오는 중…"
        @click="fetchSuggestions"
      >
        다시 시도
      </BaseButton>
    </p>
    <p v-else-if="searching && !availableSuggestions.length" class="text-xs text-ink-muted">
      불러오는 중이에요.
    </p>
    <CompetencyPicker
      v-else
      :options="availableSuggestions"
      :groups="groups"
      :is-search-result="isSearchResult"
      :job-role-id="props.jobRoleId"
      @add="addTag"
    />

    <TransitionGroup v-if="tags.length" tag="ul" name="chip" class="relative flex flex-col gap-2.5">
      <CompetencyTagRow
        v-for="(tag, index) in tags"
        :key="tag.competencyId"
        class="w-full"
        :tag="tag"
        :ai="ai.confirmedIds.value.has(tag.competencyId)"
        :level="tag.level"
        @update:level="setLevel(tag, $event)"
        @remove="removeTag(index)"
      />
    </TransitionGroup>

    <AiCompetencySuggestions
      v-if="ai.requested.value"
      :items="ai.items.value"
      :confirmed-count="ai.confirmedCount.value"
      :excluded-count="ai.excludedCount.value"
      :is-stale="ai.isStale.value"
      :is-deciding="ai.isDeciding.value"
      :is-draft="props.experienceId === null"
      @decide="ai.decide"
    />

    <p v-if="error" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
  </fieldset>
</template>
