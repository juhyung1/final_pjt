<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { ApiError } from '@/types/api'

// 실험 하나를 못 읽었을 때의 안내. 없는 실험(404)이면 다시 시도 없이 목록으로만 보낸다.
interface Props {
  error: ApiError
}

defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

const router = useRouter()
</script>

<template>
  <LoadError
    :message="error.status === 404 ? '실험을 찾을 수 없어요.' : error.message"
    :request-id="error.requestId"
  >
    <BaseButton v-if="error.status !== 404" variant="secondary" @click="$emit('retry')">
      다시 시도
    </BaseButton>
    <BaseButton variant="secondary" @click="router.push({ name: 'ExperimentList' })">
      목록으로
    </BaseButton>
  </LoadError>
</template>
