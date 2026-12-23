<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseSwitch from '@/components/common/BaseSwitch.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAssistantSwitch } from '@/features/admin/composables/useAssistantSwitch'

// A-05 챗봇 스위치: "회원에게 챗봇 열기" 한 줄과 아래 작은 상태 글 하나. AI 키가 없으면 스위치를 막고 그 이유를 상태 글로 적는다.
const s = useAssistantSwitch()
const { view } = s
</script>

<template>
  <BaseCard aria-label="AI 챗봇" aria-live="polite">
    <BaseSkeletonList
      v-if="s.loading.value && !s.state.value"
      :count="1"
      item-class="h-19 md:h-13"
    />
    <LoadError
      v-else-if="s.loadError.value"
      :message="s.loadError.value.message"
      :request-id="s.loadError.value.requestId"
    >
      <BaseButton variant="secondary" @click="s.load">다시 시도</BaseButton>
    </LoadError>
    <template v-else-if="s.state.value">
      <div class="flex items-center justify-between gap-4">
        <div class="flex flex-col gap-1">
          <span id="assistant-switch-label" class="text-body-md font-semibold text-ink">
            회원에게 챗봇 열기
          </span>
          <span id="assistant-switch-note" class="text-sm text-text-muted">{{ view.note }}</span>
        </div>
        <BaseSwitch
          :checked="view.checked"
          :disabled="view.disabled"
          aria-labelledby="assistant-switch-label"
          aria-describedby="assistant-switch-note"
          @toggle="s.toggle"
        />
      </div>

      <p v-if="s.saveError.value" class="text-danger-ink" role="alert">{{ s.saveError.value }}</p>
    </template>
  </BaseCard>
</template>
