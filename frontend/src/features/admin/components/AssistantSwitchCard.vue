<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAssistantSwitch } from '@/features/admin/composables/useAssistantSwitch'
import { cn } from '@/utils/cn'

// A-05 "AI 챗봇" 카드: 켜짐/꺼짐 스위치와 AI 키 설정 여부. 키가 없으면 스위치를 막고 이유를 적는다.
const s = useAssistantSwitch()
const { view } = s
</script>

<template>
  <BaseCard title="AI 챗봇" aria-live="polite">
    <BaseSkeletonList v-if="s.loading.value && !s.state.value" :count="1" item-class="h-12" />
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
          <span class="text-sm text-text-muted">{{ view.statusLabel }}</span>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="view.checked"
          aria-labelledby="assistant-switch-label"
          aria-describedby="assistant-switch-note"
          :disabled="view.disabled"
          :class="
            cn(
              'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-transparent transition-colors duration-fast ease-out-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50',
              view.checked ? 'bg-primary-600' : 'bg-border-strong',
              view.disabled ? 'cursor-not-allowed' : 'cursor-pointer',
            )
          "
          @click="s.toggle"
        >
          <span
            :class="
              cn(
                'inline-block size-5 rounded-full bg-white shadow-sm transition-transform duration-fast ease-out-soft',
                view.checked ? 'translate-x-6' : 'translate-x-1',
              )
            "
            aria-hidden="true"
          />
        </button>
      </div>

      <div class="flex items-center gap-2 text-sm text-text-muted">
        AI 키
        <BaseChip :tone="s.state.value.keyConfigured ? 'primary' : 'danger'" shape="pill">
          {{ s.state.value.keyConfigured ? '설정됨' : '설정 안 됨' }}
        </BaseChip>
      </div>

      <p v-if="view.note" id="assistant-switch-note" class="text-sm text-text-muted">
        {{ view.note }}
      </p>
      <p v-if="s.saveError.value" class="text-danger-ink" role="alert">{{ s.saveError.value }}</p>
    </template>
  </BaseCard>
</template>
