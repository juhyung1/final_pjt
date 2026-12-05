<script setup>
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
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-08 경험 기록 상세의 "GitHub 근거" 카드 (JL16a). 이 기록의 주인만 보는 화면이다.
// 저장소·PR 주소를 붙여 넣어 링크로 남긴다(OAuth 연결 없음, 서버가 주소를 열지 않는다). 표시만 하고 분석 점수·AI 브리핑에는 쓰지 않는다.
// 규칙(주소 검사·문구·한도)은 githubLinkRules.js, 겹친 요청 처리는 githubLinkFlows.js 에 있고 node 테스트로 확인한다.
const props = defineProps({
  experienceId: { type: [Number, String], required: true },
})

const state = reactive(emptyLinkState())
const { loading, loadError, items, adding, removingId, addError, removeError } = toRefs(state)
const url = ref('')

function load(options) {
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

function onRemove(item) {
  return runRemoveLink(state, item.id, { send: removeGithubLink, toError: toApiError })
}

// 입력을 고치면 이전 오류 문구를 지운다
function onInput() {
  state.addError = ''
}
</script>

<template>
  <BaseCard title="GitHub 근거">
    <div v-if="loading && items.length === 0 && !loadError" class="links__center">
      <BaseSpinner />
    </div>

    <LoadError
      v-else-if="loadError"
      :message="githubLinkErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="load()">다시 시도</BaseButton>
    </LoadError>

    <div v-else class="links">
      <p class="links__note">{{ GITHUB_LINK_NOTE }}</p>

      <ul v-if="items.length" class="links__list" aria-label="붙인 GitHub 링크">
        <li v-for="item in items" :key="item.id" class="links__item">
          <span class="links__kind">{{ linkKindLabel(item.kind) }}</span>
          <a
            v-if="safeLinkHref(item)"
            class="links__label"
            :href="safeLinkHref(item)"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ linkLabel(item) }}
          </a>
          <span v-else class="links__label">{{ linkLabel(item) }}</span>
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
      <p v-else class="links__empty">아직 붙인 링크가 없어요.</p>

      <p v-if="removeError" class="links__error" role="alert">{{ removeError }}</p>

      <form class="links__form" novalidate @submit.prevent="onAdd">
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
        <div class="links__actions">
          <BaseButton
            type="submit"
            variant="secondary"
            :loading="adding"
            :disabled="githubLinkLimitReached(items) || removingId !== null"
          >
            붙이기
          </BaseButton>
          <span class="links__count">{{ items.length }} / {{ MAX_GITHUB_LINKS }}개</span>
        </div>
      </form>
    </div>
  </BaseCard>
</template>

<style scoped>
.links {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.links__center {
  display: flex;
  justify-content: center;
  padding: var(--space-4);
}

.links__note,
.links__empty {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.links__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.links__item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.links__kind {
  flex: none;
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-neutral-100);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.links__label {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.links__error {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-danger-50);
  color: var(--color-danger-700);
  font-size: var(--font-size-sm);
}

.links__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.links__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.links__count {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
</style>
