<script setup lang="ts">
import { linkKindLabel, linkLabel, safeLinkHref } from '@/api/githubLinks'
import BaseButton from '@/components/common/BaseButton.vue'
import type { GithubLink } from '@/types/github'

// GitHub 근거 카드의 붙인 링크 목록. 종류 칩 + 링크 + "떼기" 버튼. 없애는 동작은 부모(GithubLinksCard)가 맡는다.
interface Props {
  items: GithubLink[]
  removingId: number | null
  busy: boolean
}

defineProps<Props>()
defineEmits<{ (e: 'remove', item: GithubLink): void }>()
</script>

<template>
  <ul v-if="items.length" class="flex flex-col gap-2" aria-label="붙인 GitHub 링크">
    <li
      v-for="item in items"
      :key="item.id"
      class="flex items-center gap-3 rounded-row border border-line px-3 py-2"
    >
      <span class="flex-none rounded-md bg-chip-neutral px-2 text-xs text-ink-muted">
        {{ linkKindLabel(item.kind) }}
      </span>
      <a
        v-if="safeLinkHref(item)"
        class="min-w-0 flex-1 text-primary-600 wrap-anywhere"
        :href="safeLinkHref(item)"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ linkLabel(item) }}
      </a>
      <span v-else class="min-w-0 flex-1 wrap-anywhere">{{ linkLabel(item) }}</span>
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="removingId === item.id"
        loading-text="떼는 중…"
        :disabled="busy || removingId !== null"
        :aria-label="`${linkLabel(item)} 링크 떼기`"
        @click="$emit('remove', item)"
      >
        떼기
      </BaseButton>
    </li>
  </ul>
  <p v-else class="text-sm text-ink-muted">아직 붙인 링크가 없어요.</p>
</template>
