<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import { SUMMARY_LIMIT_OPTIONS, useAdminSummary } from '../composables/useAdminSummary'

// 공고 요약 만들기(운영자): 본문은 있고 AI 요약이 없는 공고를 최신순으로 골라 3줄 요약을 만든다. 회원 AI 한도를 쓰지 않는다.
// 만드는 중에 창을 닫아도 서버는 계속 만들고, 다시 열면 진행과 결과가 그대로 보인다(상태를 이 부품이 갖는다).
const open = defineModel<boolean>({ default: false })
const s = useAdminSummary()
</script>

<template>
  <BaseModal v-model="open" title="공고 요약 만들기" size="form" :guard-discard="false">
    <p class="text-label text-ink-soft">
      요약이 없는 공고를 최신순으로 골라 AI 3줄 요약을 만들어요. 회원의 AI 한도는 쓰지 않아요.
    </p>
    <BaseSelect
      label="한 번에 만들 건수"
      :model-value="s.limit.value"
      :disabled="s.running.value"
      @update:model-value="s.limit.value = Number($event)"
    >
      <option v-for="n in SUMMARY_LIMIT_OPTIONS" :key="n" :value="n">{{ n }}건</option>
    </BaseSelect>
    <p v-if="s.running.value" class="text-label text-ink-soft" role="status">
      공고 요약을 만들고 있어요. 창을 닫아도 계속 만들어요.
    </p>
    <p v-if="s.message.value" class="text-label text-ink" role="status">{{ s.message.value }}</p>
    <p v-if="s.error.value" class="text-label text-danger-600" role="alert">
      {{ s.error.value.message }}
    </p>
    <template #footer>
      <div class="ml-auto flex gap-2">
        <BaseButton variant="secondary" @click="open = false">닫기</BaseButton>
        <BaseButton :loading="s.running.value" loading-text="만드는 중…" @click="s.run">
          만들기
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
