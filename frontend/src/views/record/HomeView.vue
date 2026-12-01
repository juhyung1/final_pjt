<script setup>
import { useAiJob } from '@/composables/useAiJob'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'

// TODO: 공통 레이아웃·AI 폴링 동작 확인용 임시 데모. S-05 홈을 만들 때 이 카드와 아래 코드를 지운다.
const demo = useAiJob()
const demoFail = useAiJob()

function cancelAll() {
  demo.cancel()
  demoFail.cancel()
}
</script>

<template>
  <h1>S-05 홈</h1>

  <BaseCard title="[임시 데모] AI 작업 폴링" class="demo">
    <p class="demo__desc">
      mock 모드(<code>VITE_USE_MOCK=true</code>)에서 약 4초 뒤 완료돼요. 실패 버튼은 일부러 실패시켜
      재시도를 확인해요.
    </p>
    <div class="demo__actions">
      <BaseButton
        :loading="demo.status.value === 'pending' || demo.status.value === 'running'"
        @click="demo.start('BRIEFING')"
      >
        AI 요청 보내기
      </BaseButton>
      <BaseButton variant="secondary" @click="demoFail.start('BRIEFING', { fail: true })">
        실패하는 요청
      </BaseButton>
      <BaseButton variant="ghost" @click="cancelAll">취소</BaseButton>
    </div>
    <AiStatus :status="demo.status.value" :error="demo.error.value" @retry="demo.retry()" />
    <AiStatus
      :status="demoFail.status.value"
      :error="demoFail.error.value"
      @retry="demoFail.retry()"
    />
    <pre v-if="demo.result.value" class="demo__result">{{ demo.result.value }}</pre>
  </BaseCard>
</template>

<style scoped>
.demo {
  margin-top: var(--space-6);
}

.demo__desc {
  margin-bottom: var(--space-3);
  color: var(--color-text-muted);
}

.demo__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.demo__result {
  margin-top: var(--space-3);
  padding: var(--space-3);
  background: var(--color-neutral-100);
  border-radius: var(--radius-md);
  overflow-x: auto;
}
</style>
