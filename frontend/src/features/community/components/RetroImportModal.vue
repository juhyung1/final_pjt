<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import type { RetroPart, RetroPartKey } from '@/types/community'

// S-25 "회고에서 불러오기" 창. 옮길 칸을 고르고 본문에 붙을 모양을 미리 본다. 상태는 useRetroImport 가 맡는다.
interface Props {
  isLoading: boolean
  hasExperiment: boolean
  error: string
  choices: RetroPart[]
  preview: string
}

defineProps<Props>()
const open = defineModel<boolean>('open', { default: false })
const picks = defineModel<RetroPartKey[]>('picks', { default: () => [] })
defineEmits<{ (e: 'apply'): void }>()
</script>

<template>
  <BaseModal v-model="open" title="회고에서 불러오기">
    <div class="flex flex-col gap-3">
      <div v-if="isLoading" class="flex justify-center p-6"><BaseSpinner /></div>
      <template v-else-if="hasExperiment">
        <p class="text-body-sm text-ink-muted">
          공개할 칸만 골라 주세요. 본문 끝에 붙고, 붙인 뒤에도 고칠 수 있어요. 결과물 링크는 옮기지
          않아요.
        </p>
        <fieldset class="m-0 flex flex-wrap gap-x-4 gap-y-1 border-0 p-0">
          <legend class="mb-1 w-full text-body-sm font-medium">옮길 칸</legend>
          <label v-for="p in choices" :key="p.key" class="inline-flex min-h-9 items-center gap-1">
            <input v-model="picks" type="checkbox" :value="p.key" />
            {{ p.label }}
          </label>
        </fieldset>
        <p class="text-body-sm font-medium">미리 보기</p>
        <pre
          v-if="preview"
          class="m-0 max-h-64 overflow-auto rounded-row border border-line bg-surface-soft p-3 font-body text-body-sm wrap-anywhere whitespace-pre-wrap"
          >{{ preview }}</pre>
        <p v-else class="text-body-sm text-ink-muted">고른 칸이 없어요.</p>
      </template>
      <p v-if="error" class="text-body-sm text-danger-ink" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <BaseButton variant="ghost" @click="open = false">취소</BaseButton>
      <BaseButton :disabled="!preview || isLoading" @click="$emit('apply')">본문에 넣기</BaseButton>
    </template>
  </BaseModal>
</template>
