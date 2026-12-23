<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listPostingChoices } from '@/api/schedules'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { useRecentCoverPostings } from '@/composables/useRecentCoverPostings'
import { coverSourceLink } from '@/features/posting/coverSourceLink'
import { useAuthStore } from '@/stores/auth'
import type { PostingChoice } from '@/types/schedule'
import { coverPostingOptions, rememberableCoverPosting } from '@/utils/coverPostings'

// 자소서 위쪽의 공고 줄: 회사·공고 이름, "공고 바꾸기"(누르면 고르기 칸이 열린다), 원문 링크(http(s) 주소일 때만).
interface Props {
  postingId: string
  label: string
  /** 지금 불러와 있는 공고의 id. 주소의 공고와 같을 때만 이름을 기억한다. */
  loadedPostingId: number
  sourceUrl?: string | null
}

const { postingId, label, loadedPostingId, sourceUrl = null } = defineProps<Props>()

const router = useRouter()
const isPicking = ref(false)
const sourceLink = computed(() => coverSourceLink(sourceUrl))
const postings = ref<PostingChoice[]>([])
onMounted(async () => {
  try {
    postings.value = await listPostingChoices()
  } catch {
    // 공고 목록을 못 받아도 지금 공고로 쓸 수 있다. 선택 칸에 지금 공고만 보인다.
  }
})
// 고르기 칸에는 지금 공고, 지원 현황·관심 공고, 이전에 자소서를 연 공고가 함께 보인다.
// 연 공고를 계정별로 기억해 두므로 다른 공고로 옮겼다가 돌아와도 목록에서 사라지지 않는다.
const auth = useAuthStore()
const recent = useRecentCoverPostings(() => String(auth.user?.id ?? 'guest'))
watch(
  () => [postingId, loadedPostingId, label] as const,
  ([id, loadedId, name]) => {
    const entry = rememberableCoverPosting(Number(id), loadedId, name)
    if (entry) recent.remember(entry)
  },
  { immediate: true },
)
const options = computed(() =>
  coverPostingOptions(
    { id: Number(postingId), label },
    postings.value.map((p) => ({ id: p.postingId, label: `${p.company} · ${p.title}` })),
    recent.postings.value,
  ),
)
function go(id: string | number) {
  isPicking.value = false
  void router.push({ name: 'CoverLetter', params: { id: String(id) } })
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
      <p class="min-w-0 text-body-md break-words text-ink-soft">{{ label }}</p>
      <BaseTextButton
        tone="muted"
        :aria-expanded="isPicking"
        aria-controls="cover-posting-picker"
        @click="isPicking = !isPicking"
        >공고 바꾸기</BaseTextButton
      >
      <a
        v-if="sourceLink"
        :href="sourceLink"
        target="_blank"
        rel="noopener noreferrer"
        class="text-label font-semibold text-ink-muted no-underline hover:text-ink"
        >원문 ↗<span class="sr-only"> (공고 원문, 새 탭에서 열려요)</span></a
      >
    </div>
    <div v-show="isPicking" id="cover-posting-picker" class="max-w-100">
      <BaseSelect label="지원 공고" :model-value="Number(postingId)" @update:model-value="go">
        <option v-for="o in options" :key="o.id" :value="o.id">{{ o.label }}</option>
      </BaseSelect>
    </div>
  </div>
</template>
