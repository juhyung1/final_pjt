<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  githubLinkErrorMessage,
  linkKindLabel,
  linkLabel,
  listMyGithubLinks,
  safeLinkHref,
} from '@/api/githubLinks'
import { toApiError } from '@/api/http'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePlusButton from '@/components/common/BasePlusButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { ApiError } from '@/types/api'
import type { GithubLinkGroup } from '@/types/github'
import GithubLinkAddModal from './GithubLinkAddModal.vue'

// S-33 "내 GitHub 링크": 내 모든 경험에 붙인 링크를 최근 순으로 모은다. 같은 주소는 한 줄이고 붙은 경험을 모두 보인다.
// 주소는 새 탭, 경험 제목은 경험 상세로 간다. 떼기는 경험 상세에서 한다.
const groups = ref<GithubLinkGroup[]>([])
const loading = ref(true)
const loadError = ref<ApiError | null>(null)
const addOpen = ref(false)

async function load() {
  loadError.value = null
  try {
    groups.value = await listMyGithubLinks()
  } catch (e) {
    loadError.value = toApiError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>

<template>
  <BaseCard radius="lg">
    <template #header>
      <div class="flex items-center justify-between gap-3 border-b border-line pb-3">
        <h2 class="font-heading text-title-sm text-ink">내 GitHub 링크</h2>
        <BasePlusButton label="링크 추가" size="sm" @click="addOpen = true" />
      </div>
    </template>

    <BaseSkeletonList v-if="loading" :count="1" item-class="h-16" />

    <LoadError
      v-else-if="loadError"
      :message="githubLinkErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </LoadError>

    <p v-else-if="!groups.length" class="text-sm text-ink-muted">
      아직 붙인 링크가 없어요. 오른쪽 위 + 버튼으로 저장소나 PR 주소를 경험에 붙여 보세요.
    </p>

    <ul v-else class="divide-y divide-line-soft" aria-label="내 GitHub 링크">
      <li v-for="group in groups" :key="group.link.id" class="flex flex-col gap-1 py-3">
        <p class="flex items-baseline gap-2 text-body-md">
          <a
            v-if="safeLinkHref(group.link)"
            class="min-w-0 font-medium wrap-anywhere text-ink hover:text-primary-600"
            :href="safeLinkHref(group.link)"
            target="_blank"
            rel="noopener noreferrer"
            >{{ linkLabel(group.link) }}<span class="sr-only"> (새 탭)</span></a
          >
          <span v-else class="min-w-0 wrap-anywhere">{{ linkLabel(group.link) }}</span>
          <span class="shrink-0 text-xs text-ink-muted">{{ linkKindLabel(group.link.kind) }}</span>
        </p>
        <p class="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <RouterLink
            v-for="experience in group.experiences"
            :key="experience.id"
            class="wrap-anywhere text-ink-soft hover:text-primary-600"
            :to="`/experiences/${experience.id}`"
            >{{ experience.title || '제목 없는 기록' }}</RouterLink
          >
        </p>
      </li>
    </ul>

    <GithubLinkAddModal v-model="addOpen" @added="load" />
  </BaseCard>
</template>
