<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'

// S-16 비교할 수 없을 때의 안내. reanalyzing: 회고 후 분석이 아직 없어 새로고침을 권한다. no-before: 시작 전 분석이 없다.
interface Props {
  kind: 'reanalyzing' | 'no-before'
  loading?: boolean
}

const { kind, loading = false } = defineProps<Props>()
defineEmits<{ (e: 'refresh'): void }>()

const router = useRouter()
</script>

<template>
  <BaseCard>
    <div class="flex flex-col items-start gap-2" role="status">
      <template v-if="kind === 'reanalyzing'">
        <p class="font-medium">재분석 중이에요.</p>
        <p class="text-ink-muted">
          회고를 저장하면 새 기록으로 다시 분석해요. 끝나면 비교가 보여요.
        </p>
        <BaseButton variant="secondary" :loading="loading" @click="$emit('refresh')">
          새로고침
        </BaseButton>
      </template>
      <template v-else>
        <p class="font-medium">비교할 이전 분석이 없어요.</p>
        <p class="text-ink-muted">
          이 실험을 시작할 때의 분석 기록이 없어서 전후를 비교할 수 없어요.
        </p>
        <BaseButton variant="secondary" @click="router.push({ name: 'Analysis' })">
          분석 보기
        </BaseButton>
      </template>
    </div>
  </BaseCard>
</template>
