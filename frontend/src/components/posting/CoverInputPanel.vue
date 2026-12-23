<script setup lang="ts">
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { MAX_QUESTION_CHARS } from '@/api/coverLetter'
import { listPostingChoices } from '@/api/schedules'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseStickyActions from '@/components/common/BaseStickyActions.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import { useRecentCoverPostings } from '@/composables/useRecentCoverPostings'
import { useAuthStore } from '@/stores/auth'
import { coverPostingOptions } from '@/utils/coverPostings'
import { AI_INPUT_NOTICE } from '@/utils/aiInputNotice'
import { coverSourceLink } from '@/features/posting/coverSourceLink'
import type { PostingChoice } from '@/types/schedule'
import type { HelperRef } from '@/types/posting'
import { rememberableCoverPosting } from '@/utils/coverPostings'
import { cn } from '@/utils/cn'
import { submitOnShortcut } from '@/utils/formShortcut'
import BaseCard from '@/components/common/BaseCard.vue'

// S-35 왼쪽 입력 카드(너비 340, 안쪽 24): 지원 공고(고르면 그 공고의 자소서 화면으로) · 공고 원문 보기(http(s) 주소일 때만) · 문항 · 사용할 경험(눌러서 빼고 "되돌리기") · 초안 만들기.
interface Props {
  postingId: string
  postingLabel: string
  /** 지금 불러와 있는 공고의 id. 주소의 공고와 같을 때만 이름을 기억한다. */
  loadedPostingId?: number | null
  sourceUrl?: string | null
  limit: number
  choices: HelperRef[]
  excluded: number[]
  isBusy: boolean
  error: string
}

const props = defineProps<Props>()
defineEmits<{ (e: 'toggle', id: number): void; (e: 'submit'): void }>()
const question = defineModel<string>('question', { required: true })

const router = useRouter()
const sourceLink = computed(() => coverSourceLink(props.sourceUrl))
const postings = ref<PostingChoice[]>([])
onMounted(async () => {
  try {
    postings.value = await listPostingChoices()
  } catch {
    // 공고 목록을 못 받아도 지금 공고로 쓸 수 있다. 선택 칸에 지금 공고만 보인다.
  }
})
// 지원 공고 칸에는 지금 공고, 지원 현황·관심 공고, 이전에 자소서를 연 공고가 함께 보인다.
// 연 공고를 계정별로 기억해 두므로 다른 공고로 옮겼다가 돌아와도 목록에서 사라지지 않는다.
const auth = useAuthStore()
const recent = useRecentCoverPostings(() => String(auth.user?.id ?? 'guest'))
watch(
  () => [props.postingId, props.loadedPostingId, props.postingLabel] as const,
  ([id, loadedId, label]) => {
    const entry = rememberableCoverPosting(Number(id), loadedId, label)
    if (entry) recent.remember(entry)
  },
  { immediate: true },
)
const options = computed(() =>
  coverPostingOptions(
    { id: Number(props.postingId), label: props.postingLabel },
    postings.value.map((p) => ({ id: p.postingId, label: `${p.company} · ${p.title}` })),
    recent.postings.value,
  ),
)
const go = (id: string | number) => router.push({ name: 'CoverLetter', params: { id: String(id) } })
</script>

<template>
  <BaseCard
    as="form"
    gap="md"
    class="w-full shrink-0 lg:w-85"
    novalidate
    @submit.prevent="$emit('submit')"
  >
    <div class="flex flex-col gap-1">
      <BaseSelect label="지원 공고" :model-value="Number(postingId)" @update:model-value="go">
        <option v-for="o in options" :key="o.id" :value="o.id">{{ o.label }}</option>
      </BaseSelect>
      <BaseButton v-if="sourceLink" variant="ghost" size="sm" class="self-start" :href="sourceLink"
        >공고 원문 보기 ↗</BaseButton
      >
    </div>

    <BaseTextarea
      v-model="question"
      label="문항"
      rows="4"
      placeholder="지원 동기와 직무 역량을 구체적인 경험과 함께 작성해 주세요."
      :hint="`글자 수 제한 ${limit}자 · ${AI_INPUT_NOTICE}`"
      :counter="MAX_QUESTION_CHARS"
      :error="error"
      :disabled="isBusy"
      @keydown="submitOnShortcut"
    />

    <fieldset v-if="choices.length" class="flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend class="mb-2 text-sm font-semibold text-text">사용할 경험</legend>
      <ul class="flex flex-wrap gap-2">
        <li v-for="c in choices" :key="c.id" class="max-w-full min-w-0">
          <button
            type="button"
            :class="
              cn(
                'inline-flex max-w-full cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-label font-semibold',
                excluded.includes(c.id)
                  ? 'bg-neutral-100 text-text-muted'
                  : 'bg-primary-600 text-text-inverse',
              )
            "
            :title="c.name"
            :aria-pressed="!excluded.includes(c.id)"
            @click="$emit('toggle', c.id)"
          >
            <span :class="cn('min-w-0 truncate', excluded.includes(c.id) && 'line-through')">{{
              c.name
            }}</span>
            <span v-if="excluded.includes(c.id)" class="text-xs font-normal text-primary-600">
              되돌리기
            </span>
          </button>
        </li>
      </ul>
    </fieldset>

    <BaseStickyActions class="justify-start">
      <BaseButton type="submit" size="md" :loading="isBusy" loading-text="초안 만드는 중…"
        >초안 만들기</BaseButton
      >
      <!-- 이 화면의 AI(초안·첨삭)가 함께 쓰는 횟수라 여기 한 번만 보인다 -->
      <AiQuotaNotice class="self-center" />
    </BaseStickyActions>
  </BaseCard>
</template>
