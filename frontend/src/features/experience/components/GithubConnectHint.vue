<script setup lang="ts">
import { onMounted, ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { getGithubConnection } from '@/api/githubConnection'
import { GITHUB_HINT_TEXT, GITHUB_HINT_LINK_LABEL } from '@/features/experience/githubHint'

// 결과물 링크 옆 안내. 이미 연결된 회원에게는 숨긴다. 연결 상태를 못 읽으면(비로그인·오류) 짧은 안내만 보여 준다.
const connected = ref(false)
onMounted(async () => {
  try {
    connected.value = (await getGithubConnection()).connected
  } catch {
    connected.value = false
  }
})
</script>

<template>
  <div v-if="!connected" class="m-0 flex flex-wrap items-center gap-x-1 text-sm text-ink-muted">
    <p class="m-0">{{ GITHUB_HINT_TEXT }}</p>
    <BaseButton variant="ghost" :to="{ name: 'GithubConnect' }">
      {{ GITHUB_HINT_LINK_LABEL }}
    </BaseButton>
  </div>
</template>
