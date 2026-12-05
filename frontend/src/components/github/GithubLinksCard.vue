<script setup lang="ts">
import { onMounted, reactive, ref, toRefs } from 'vue'
import { toApiError } from '@/api/http'
import {
  GITHUB_LINK_HINT,
  GITHUB_LINK_NOTE,
  MAX_GITHUB_LINKS,
  addGithubLink,
  emptyLinkState,
  githubLinkErrorMessage,
  githubLinkLimitReached,
  linkKindLabel,
  linkLabel,
  listGithubLinks,
  removeGithubLink,
  runAddLink,
  runLoadLinks,
  runRemoveLink,
  safeLinkHref,
} from '@/api/githubLinks'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { GithubLink } from '@/types/github'

// S-08 경험 기록 상세의 "GitHub 근거" 카드 (JL16a). 이 기록의 주인만 보는 화면이다.
// 저장소·PR 주소를 붙여 넣어 링크로 남긴다(OAuth 연결 없음, 서버가 주소를 열지 않는다). 표시만 하고 분석 점수·AI 브리핑에는 쓰지 않는다.
// 규칙(주소 검사·문구·한도)은 githubLinkRules.ts, 겹친 요청 처리는 githubLinkFlows.ts 에 있고 node 테스트로 확인한다.
interface Props {
  experienceId: number | string
}

const props = defineProps<Props>()

const state = reactive(emptyLinkState())
const { loading, loadError, items, adding, removingId, addError, removeError } = toRefs(state)
const url = ref('')

function load(options?: { quiet?: boolean }) {
  return runLoadLinks(state, () => listGithubLinks(props.experienceId), toApiError, options)
}
onMounted(() => load())

async function onAdd() {
  const added = await runAddLink(state, url.value, {
    send: (normalized) => addGithubLink(props.experienceId, normalized),
    toError: toApiError,
    reload: () => load({ quiet: true }),
  })
  if (added) url.value = ''
}

function onRemove(item: GithubLink) {
  return runRemoveLink(state, item.id, { send: removeGithubLink, toError: toApiError })
}

// 입력을 고치면 이전 오류 문구를 지운다
function onInput() {
  state.addError = ''
}
</script>

<template>
  <BaseCard title="GitHub 근거">
    <div v-if="loading && items.length === 0 && !loadError" class="flex justify-center p-4">
      <BaseSpinner />
    </div>

    <LoadError
      v-else-if="loadError"
      :message="githubLinkErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="load()">다시 시도</BaseButton>
    </LoadError>

    <div v-else class="flex flex-col gap-4">
      <p class="text-body-sm text-ink-muted">{{ GITHUB_LINK_NOTE }}</p>

      <ul v-if="items.length" class="flex flex-col gap-2" aria-label="붙인 GitHub 링크">
        <li
          v-for="item in items"
          :key="item.id"
          class="flex items-center gap-3 rounded-row border border-line px-3 py-2"
        >
          <span class="flex-none rounded-control bg-chip-neutral px-2 text-caption text-ink-muted">
            {{ linkKindLabel(item.kind) }}
          </span>
          <a
            v-if="safeLinkHref(item)"
            class="min-w-0 flex-1 text-primary wrap-anywhere"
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
            :disabled="adding || removingId !== null"
            :aria-label="`${linkLabel(item)} 링크 떼기`"
            @click="onRemove(item)"
          >
            떼기
          </BaseButton>
        </li>
      </ul>
      <p v-else class="text-body-sm text-ink-muted">아직 붙인 링크가 없어요.</p>

      <p
        v-if="removeError"
        class="rounded-row border border-danger-line bg-white px-4 py-3 text-body-sm text-danger-ink"
        role="alert"
      >
        {{ removeError }}
      </p>

      <form class="flex flex-col gap-3" novalidate @submit.prevent="onAdd">
        <BaseInput
          v-model="url"
          label="GitHub 저장소 또는 PR 주소"
          type="url"
          inputmode="url"
          autocomplete="off"
          placeholder="https://github.com/owner/repo"
          :hint="
            githubLinkLimitReached(items)
              ? `링크는 ${MAX_GITHUB_LINKS}개까지예요. 쓰지 않는 링크를 떼면 다시 붙일 수 있어요.`
              : GITHUB_LINK_HINT
          "
          :error="addError"
          :disabled="adding || githubLinkLimitReached(items)"
          @input="onInput"
        />
        <div class="flex flex-wrap items-center gap-3">
          <BaseButton
            type="submit"
            variant="secondary"
            :loading="adding"
            :disabled="githubLinkLimitReached(items) || removingId !== null"
          >
            붙이기
          </BaseButton>
          <span class="text-body-sm text-ink-muted"
            >{{ items.length }} / {{ MAX_GITHUB_LINKS }}개</span
          >
        </div>
      </form>
    </div>
  </BaseCard>
</template>
