<script setup lang="ts">
import { ref } from 'vue'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import type { CompetencyLevel, CompetencyOption, CompetencyTag } from '@/types/experience'
import { AI_INPUT_NOTICE } from '@/utils/aiInputNotice'
import {
  useAiCompetencySuggestions,
  type SkillDraft,
} from '../composables/useAiCompetencySuggestions'
import { useCompetencySearch } from '../composables/useCompetencySearch'
import type { AiSuggestion } from '../types/ai'
import AiCompetencySuggestions from './AiCompetencySuggestions.vue'
import CompetencyTagRow from './CompetencyTagRow.vue'

// S-07 역량 태그 영역: 검색해서 추가하고, 고른 태그마다 수준을 정한다. "AI 역량 추천 받기"는 저장된 기록을 서버가 읽어 칩 최대 3개를 제안한다.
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
  roleError,
  roleIds,
  availableSuggestions,
  groups,
  fetchSuggestions,
  fetchRoleCompetencies,
} = useCompetencySearch(tags, () => props.jobRoleId)
const searchWrap = ref<HTMLElement | null>(null)
const ai = useAiCompetencySuggestions(
  () => props.experienceId,
  (id) => tags.value.some((t) => t.competencyId === id),
  applyConfirmed,
  () => props.draft,
)

// 고를 수 있는 역량 버튼 모양(묶음 목록과 한 줄 목록이 같이 쓴다).
const TAG_BUTTON =
  'min-h-8 max-w-full cursor-pointer wrap-anywhere rounded-full border border-line bg-white px-3 text-label text-ink-soft transition-colors duration-fast ease-out-soft hover:border-primary-600 hover:bg-primary-50'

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
    <legend class="mb-2.5 flex items-baseline gap-2 p-0 text-label font-semibold text-ink">
      역량 태그
      <span class="text-xs font-normal text-ink-muted"
        >없어도 저장할 수 있어요 · 고른 태그마다 참여 수준은 골라야 해요</span
      >
    </legend>

    <div ref="searchWrap" class="flex flex-wrap items-center gap-2">
      <div class="min-w-full flex-1 sm:min-w-0">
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
      <BaseButton variant="secondary" @click="addFirstSuggestion">추가</BaseButton>
      <BaseButton
        variant="secondary"
        :loading="ai.isBusy.value"
        loading-text="추천 중…"
        @click="ai.request"
      >
        AI 역량 추천 받기
      </BaseButton>
    </div>
    <AiQuotaNotice class="block text-right" />
    <p v-if="props.experienceId === null" class="text-xs text-ink-muted">
      역량 태그 없이 먼저 저장해도 돼요. 저장하지 않아도 지금 쓴 종류·제목·한 일로 AI 추천을 받을 수
      있고, 하루 AI 한도에 1회로 세요. {{ AI_INPUT_NOTICE }}.
    </p>
    <p v-else class="text-xs text-ink-muted">
      저장된 기록의 종류와 한 일을 바탕으로 추천해요. 고친 내용은 저장한 뒤에 반영돼요.
    </p>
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
      역량은 위 검색에서 직접 골라 추가할 수 있어요.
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
    <template v-else>
      <p v-if="roleError" class="text-xs text-ink-muted">
        직무 관련 역량을 불러오지 못했어요. 전체 역량에서 선택할 수 있어요.
        <button type="button" class="underline" @click="fetchRoleCompetencies">다시 시도</button>
      </p>
      <p v-if="searching && !availableSuggestions.length" class="text-xs text-ink-muted">
        <BaseSpinner size="sm" /> 불러오는 중이에요.
      </p>
      <p v-else-if="!availableSuggestions.length" class="text-xs text-ink-muted">
        추가할 수 있는 역량이 없어요.
      </p>
      <!-- 직무별 머리글로 묶어 한눈에 보이게 펼친다(작은 스크롤 상자 대신). 직무 정보를 못 읽었으면 아래 한 줄 목록이다. -->
      <div
        v-else-if="groups.length"
        class="flex flex-col gap-3"
        role="group"
        aria-label="역량 검색 결과"
      >
        <section
          v-for="group in groups"
          :key="group.key"
          class="flex flex-col gap-1.5"
          :aria-labelledby="`competency-group-${group.key}`"
        >
          <h4 :id="`competency-group-${group.key}`" class="m-0 text-xs font-semibold text-ink-soft">
            {{ group.title }}
          </h4>
          <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
            <li v-for="c in group.items" :key="c.id">
              <button type="button" :class="TAG_BUTTON" @click="addTag(c)">+ {{ c.name }}</button>
            </li>
          </ul>
        </section>
      </div>
      <ul v-else class="flex max-h-32 flex-wrap gap-2 overflow-y-auto" aria-label="역량 검색 결과">
        <li v-for="c in availableSuggestions" :key="c.id">
          <button type="button" :class="TAG_BUTTON" @click="addTag(c)">
            + {{ c.name
            }}<span v-if="roleIds.has(c.id)" class="ml-1 text-primary-600"> · 직무 관련</span>
          </button>
        </li>
      </ul>
    </template>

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
