<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import GithubStatusCard from '@/features/github/components/GithubStatusCard.vue'
import { useGithubConnection } from '@/features/github/composables/useGithubConnection'
import {
  GITHUB_DISCONNECT_CONFIRM,
  GITHUB_MOCK_BAND,
  GITHUB_MOCK_BAND_DETAIL,
  GITHUB_PRIVACY_DETAIL,
  GITHUB_PRIVACY_NOTE,
  githubConnectionErrorMessage,
} from '@/api/githubConnection'
import { cn } from '@/utils/cn'

// S-33 GitHub 연결 (JL16b, 회원 전용). 내 GitHub 계정(로그인 이름)을 연결·해제한다. 토큰은 저장하지 않고 공개 정보만 읽는다.
// 상태와 요청은 useGithubConnection 이 맡고 이 파일은 화면을 조립한다.
const page = useGithubConnection()
const { confirmOpen } = page
const useMock = import.meta.env.VITE_USE_MOCK === 'true'

// 결과 띠 색. 연한 빨간 배경 토큰이 아직 없어 오류 띠는 흰 배경에 테두리로 구분한다(확인 필요: danger-soft 토큰).
const BANNER_CLASSES = {
  success: 'bg-success-50 text-success-600',
  info: 'bg-primary-50 text-primary-800',
  error: 'border border-danger-line bg-white text-danger-ink',
} as const
</script>

<template>
  <div class="mx-auto flex w-full max-w-180 flex-col gap-6">
    <BasePageHeader
      eyebrow="마이 · GitHub"
      title="GitHub 연결"
      description="GitHub 계정을 연결하면 경험에 붙인 링크를 한곳에서 확인할 수 있어요."
    />

    <p
      v-if="useMock"
      class="flex flex-col gap-1 rounded-row bg-warning-50 px-4 py-3 text-sm text-warning-600"
      role="status"
    >
      <strong>{{ GITHUB_MOCK_BAND }}</strong>
      <span>{{ GITHUB_MOCK_BAND_DETAIL }}</span>
    </p>

    <p class="text-sm text-ink-muted">{{ GITHUB_PRIVACY_NOTE }}</p>

    <p
      v-if="page.banner.value"
      :class="cn('rounded-row px-4 py-3 text-sm', BANNER_CLASSES[page.banner.value.tone])"
      :role="page.banner.value.tone === 'error' ? 'alert' : 'status'"
    >
      {{ page.banner.value.message }}
    </p>

    <div v-if="page.loading.value" class="flex justify-center p-6"><BaseSpinner /></div>

    <LoadError
      v-else-if="page.loadError.value"
      :message="githubConnectionErrorMessage(page.loadError.value)"
      :request-id="page.loadError.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="page.load()">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="page.connection.value">
      <GithubStatusCard
        :connection="page.connection.value"
        :profile="page.profile.value"
        :since="page.since.value"
        :connected="page.connected.value"
        :not-configured="page.notConfigured.value"
        :can-start="page.canStart.value"
        :starting="page.starting.value"
        :disconnecting="page.disconnecting.value"
        :action-error="page.actionError.value"
        @start="page.onStart"
        @disconnect="page.askDisconnect"
      />

      <p class="text-sm text-ink-muted">{{ GITHUB_PRIVACY_DETAIL }}</p>
    </template>

    <p class="text-sm">
      <RouterLink class="font-semibold text-primary-600" to="/experiences"
        >내 경험으로 돌아가기</RouterLink
      >
    </p>

    <BaseConfirm
      v-model="confirmOpen"
      title="GitHub 연결 해제"
      :message="GITHUB_DISCONNECT_CONFIRM"
      confirm-label="해제"
      danger
      :loading="page.disconnecting.value"
      loading-text="해제 중…"
      :error="page.actionError.value"
      @confirm="page.onDisconnect"
    />
  </div>
</template>
