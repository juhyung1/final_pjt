<script setup lang="ts">
// S-20 "내 공고 관리"의 저장·삭제 결과 안내. 입력을 고치면 부모가 notice 를 비워 사라진다.
interface Props {
  notice: '' | 'saved' | 'deleted'
}

defineProps<Props>()
</script>

<template>
  <p
    v-if="notice === 'saved'"
    class="flex flex-wrap gap-x-3 gap-y-2 rounded-row bg-success-soft px-4 py-3 text-body-sm text-success-ink"
    role="status"
  >
    저장했어요.
    <RouterLink
      class="text-success-ink underline"
      :to="{ name: 'ScrapList', query: { tab: 'applications' } }"
    >
      지원 현황 보기
    </RouterLink>
  </p>
  <p
    v-else-if="notice === 'deleted'"
    class="rounded-row bg-notice-soft px-4 py-3 text-body-sm text-notice-ink"
    role="status"
  >
    지웠어요.
  </p>
</template>
