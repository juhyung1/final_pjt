<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { GITHUB_NOT_CONFIGURED_MESSAGE } from '@/api/githubConnection'
import type { GithubConnection } from '@/types/github'

// "연결 상태" 카드: 연결됨(계정 이름·연결 시각)과 연결 안 됨(서버 준비 전이면 안내), 연결·해제 버튼.
interface Props {
  connection: GithubConnection
  profile: string
  since: string
  connected: boolean
  notConfigured: boolean
  canStart: boolean
  starting: boolean
  disconnecting: boolean
  actionError: string
}

const {
  connection,
  profile,
  since,
  connected,
  notConfigured,
  canStart,
  starting,
  disconnecting,
  actionError,
} = defineProps<Props>()
defineEmits<{ (e: 'start'): void; (e: 'disconnect'): void }>()
</script>

<template>
  <BaseCard radius="lg" title="연결 상태">
    <div v-if="connected" class="flex flex-col gap-2">
      <p class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <BaseStatus mark="on">연결됨</BaseStatus>
        <a
          v-if="profile"
          class="text-md font-medium wrap-anywhere text-primary-600"
          :href="profile"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ connection.login }}
        </a>
        <span v-else class="text-md font-medium wrap-anywhere text-ink">
          {{ connection.login }}
        </span>
      </p>
      <p v-if="since" class="text-sm text-ink-muted">{{ since }}에 연결했어요.</p>
    </div>
    <div v-else class="flex flex-col gap-2">
      <p class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <BaseStatus mark="todo">연결 안 됨</BaseStatus>
      </p>
      <p v-if="notConfigured" class="text-sm text-ink-muted" role="status">
        {{ GITHUB_NOT_CONFIGURED_MESSAGE }}
      </p>
      <p v-else class="text-sm text-ink-muted">
        GitHub 계정을 연결하면 경험에 붙인 링크를 한곳에서 확인할 수 있어요.
      </p>
    </div>

    <p v-if="actionError" class="text-sm text-danger-ink" role="alert">{{ actionError }}</p>

    <div class="flex flex-wrap justify-end gap-2">
      <BaseButton
        v-if="connected"
        variant="secondary"
        :disabled="disconnecting"
        @click="$emit('disconnect')"
      >
        연결 해제
      </BaseButton>
      <BaseButton
        v-else
        :loading="starting"
        loading-text="연결 중…"
        :disabled="!canStart"
        @click="$emit('start')"
      >
        GitHub 연결
      </BaseButton>
    </div>
  </BaseCard>
</template>
