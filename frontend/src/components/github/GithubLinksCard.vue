<script setup lang="ts">
import { computed, onMounted, reactive, ref, toRefs, useId } from 'vue'
import { toApiError } from '@/api/http'
import {
  MAX_GITHUB_LINKS,
  addGithubLink,
  emptyLinkState,
  githubLinkErrorMessage,
  githubLinkLimitReached,
  listGithubLinks,
  removeGithubLink,
  runAddLink,
  runLoadLinks,
  runRemoveLink,
} from '@/api/githubLinks'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseCollapse from '@/components/common/BaseCollapse.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import LoadError from '@/components/record/LoadError.vue'
import GithubLinkList from './GithubLinkList.vue'
import GithubLinkPicker from './GithubLinkPicker.vue'
import type { GithubLink } from '@/types/github'

// S-08 경험 기록 상세의 "GitHub 링크" 카드 (JL16a). 이 기록의 주인만 보는 화면이다.
// 평소에는 제목과 붙인 링크만 보이고, "링크 추가"를 누르면 전에 붙인 링크 고르기와 주소 입력칸이 열린다.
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

const formId = useId()
const isFormOpen = ref(false)
const isFull = computed(() => githubLinkLimitReached(items.value))

function toggleForm() {
  isFormOpen.value = !isFormOpen.value
  state.addError = ''
}

/** 직접 적은 주소나 전에 붙인 링크를 붙인다. 붙이면 입력칸을 비우고 닫는다. */
async function attach(address: string) {
  const added = await runAddLink(state, address, {
    send: (normalized) => addGithubLink(props.experienceId, normalized),
    toError: toApiError,
    reload: () => load({ quiet: true }),
  })
  if (!added) return
  url.value = ''
  isFormOpen.value = false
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
  <BaseCard padding="md">
    <template #header>
      <div class="flex min-h-8 items-center justify-between gap-3">
        <h2 class="font-heading text-title-sm text-ink">GitHub 링크</h2>
        <!-- 불러오는 동안에도 버튼 자리는 지키고 누르지만 못하게 둔다 -->
        <BaseButton
          v-if="!loadError"
          :disabled="loading"
          :variant="isFormOpen ? 'secondary' : 'primary'"
          size="sm"
          :aria-expanded="isFormOpen"
          :aria-controls="formId"
          @click="toggleForm"
        >
          {{ isFormOpen ? '닫기' : '링크 추가' }}
        </BaseButton>
      </div>
    </template>

    <LoadError
      v-if="loadError"
      :message="githubLinkErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="load()">다시 시도</BaseButton>
    </LoadError>

    <GithubLinkList
      v-if="items.length"
      :items="items"
      :removing-id="removingId"
      :busy="adding"
      @remove="onRemove"
    />
    <p v-if="removeError" class="text-sm text-danger-ink" role="alert">{{ removeError }}</p>

    <BaseCollapse :id="formId" class="-mt-3" :open="isFormOpen">
      <div class="flex flex-col gap-4 pt-3">
        <div v-if="isFormOpen && !isFull" class="flex flex-col gap-2">
          <p class="text-sm font-semibold text-ink">전에 붙인 링크에서 고르기</p>
          <GithubLinkPicker
            :exclude="items"
            :disabled="adding || removingId !== null"
            @pick="attach"
          />
        </div>
        <form class="flex flex-col gap-3" novalidate @submit.prevent="attach(url)">
          <BaseInput
            v-model="url"
            label="GitHub 저장소 또는 PR 주소"
            type="url"
            inputmode="url"
            autocomplete="off"
            placeholder="https://github.com/owner/repo"
            :hint="
              isFull
                ? `링크는 ${MAX_GITHUB_LINKS}개까지예요. 쓰지 않는 링크를 떼면 다시 붙일 수 있어요.`
                : ''
            "
            :error="addError"
            :disabled="adding || isFull"
            @input="onInput"
          />
          <div class="flex flex-wrap items-center justify-between gap-3">
            <span class="text-xs text-ink-muted"
              >{{ items.length }} / {{ MAX_GITHUB_LINKS }}개</span
            >
            <BaseButton
              type="submit"
              size="sm"
              :loading="adding"
              loading-text="붙이는 중"
              :disabled="isFull || removingId !== null"
            >
              붙이기
            </BaseButton>
          </div>
        </form>
      </div>
    </BaseCollapse>
  </BaseCard>
</template>
