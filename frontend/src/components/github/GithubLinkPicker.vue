<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  githubLinkErrorMessage,
  hasGithubLink,
  linkKindLabel,
  linkLabel,
  listMyGithubLinks,
} from '@/api/githubLinks'
import { toApiError } from '@/api/http'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { GithubLink, GithubLinkGroup } from '@/types/github'

// "전에 붙인 링크에서 고르기": 내 모든 경험에 붙인 GitHub 링크(GET /github-links)를 최근 순으로 보이고, 누르면 그 주소를 부모에게 알린다.
// exclude 에 있는 주소(이미 이 기록에 붙은 것)는 뺀다. 열릴 때 그려져서 그때 한 번 불러온다.
interface Props {
  exclude?: Pick<GithubLink, 'url'>[]
  disabled?: boolean
}

const { exclude = [], disabled = false } = defineProps<Props>()
defineEmits<{ (e: 'pick', url: string): void }>()

const groups = ref<GithubLinkGroup[]>([])
const loading = ref(true)
const loadError = ref('')
const choices = computed(() =>
  groups.value.map((group) => group.link).filter((link) => !hasGithubLink(exclude, link.url)),
)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    groups.value = await listMyGithubLinks()
  } catch (e) {
    loadError.value = githubLinkErrorMessage(toApiError(e))
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>

<template>
  <div class="flex flex-col gap-2">
    <p class="text-sm font-semibold text-ink">전에 붙인 링크에서 고르기</p>
    <p v-if="loading" class="text-sm text-ink-muted" role="status">불러오는 중…</p>
    <p v-else-if="loadError" class="flex flex-wrap gap-2 text-sm text-danger-ink" role="alert">
      {{ loadError }}
      <BaseTextButton @click="load">다시 시도</BaseTextButton>
    </p>
    <p v-else-if="!choices.length" class="text-sm text-ink-muted">고를 수 있는 링크가 없어요.</p>
    <ul
      v-else
      class="max-h-44 divide-y divide-line-soft overflow-y-auto rounded-row border border-line"
      aria-label="전에 붙인 GitHub 링크"
    >
      <li v-for="link in choices" :key="link.id">
        <button
          type="button"
          class="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-primary-50 focus-visible:-outline-offset-2 disabled:opacity-50"
          :disabled="disabled"
          @click="$emit('pick', link.url)"
        >
          <span class="min-w-0 flex-1 wrap-anywhere">{{ linkLabel(link) }}</span>
          <span class="shrink-0 text-xs text-ink-muted">{{ linkKindLabel(link.kind) }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
