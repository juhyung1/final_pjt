<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import type { EvidenceItem } from '@/types/analysis'
import type { ApiError } from '@/types/api'
import EvidenceListItem from './EvidenceListItem.vue'

// S-11 근거 목록: 불러오는 중 · 오류(다시 시도) · 비어 있음(기록하러 가기) · 카드 목록(간격 14).
interface Props {
  items: EvidenceItem[]
  loading: boolean
  error: ApiError | null
}

defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

const router = useRouter()
</script>

<template>
  <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

  <LoadError
    v-else-if="error"
    :message="error.status === 404 ? '이 직무의 근거를 찾을 수 없어요.' : error.message"
    :request-id="error.requestId"
  >
    <BaseButton
      v-if="error.status !== 404"
      variant="outline"
      size="frame-sm"
      @click="$emit('retry')"
    >
      다시 시도
    </BaseButton>
  </LoadError>

  <BaseEmpty v-else-if="items.length === 0" message="아직 근거가 없어요.">
    <BaseButton variant="outline" size="frame" @click="router.push({ name: 'ExperienceNew' })">
      기록하러 가기
    </BaseButton>
  </BaseEmpty>

  <ul v-else class="m-0 flex list-none flex-col gap-3.5 p-0">
    <li v-for="item in items" :key="item.key"><EvidenceListItem :item="item" /></li>
  </ul>
</template>
