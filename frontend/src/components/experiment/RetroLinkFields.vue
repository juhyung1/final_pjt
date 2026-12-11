<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { RETRO_LINK_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { RetroFormValues } from '@/features/experiment/types/view'

// S-15 결과물 링크 칸: 첫 링크 + "+ 링크 추가"로 더 적는 링크들(Figma 는 칸 둘 + 추가 버튼). 적은 링크는 모두 outputLinks(최대 5개)로
// 서버에 저장된다(api/experiments.ts saveRetrospective). 서버가 알려 주는 outputLinks[i] 오류는 mapRetroLinkErrors 가 이 칸들로 이어 준다.
interface Props {
  fieldErrors: Record<string, string>
  disabled?: boolean
}

const MAX_LINKS = 5
const { fieldErrors, disabled = false } = defineProps<Props>()
defineEmits<{ (e: 'edit', field: string): void; (e: 'blur', field: string): void }>()
const form = defineModel<RetroFormValues>({ required: true })

const root = useTemplateRef<HTMLElement>('root')

// 새 칸을 열고 바로 입력할 수 있게 마지막 칸에 커서를 둔다. 앞 칸에 커서가 있었다면 이때 칸을 벗어나(blur) 그 칸의 오류가 이제야 보인다.
async function addLink() {
  if (form.value.extraLinks.length >= MAX_LINKS - 1) return
  form.value.extraLinks.push('')
  await nextTick()
  const fields = root.value?.querySelectorAll<HTMLInputElement>('input[aria-label^="결과물 링크 "]')
  fields?.[fields.length - 1]?.focus()
}
function removeLink(index: number) {
  form.value.extraLinks.splice(index, 1)
}
</script>

<template>
  <div ref="root" class="flex flex-col gap-2">
    <BaseInput
      v-model="form.outputLink"
      label="결과물 링크"
      type="url"
      inputmode="url"
      placeholder="https://"
      :maxlength="RETRO_LINK_MAX"
      :error="fieldErrors.outputLink"
      :disabled="disabled"
      @input="$emit('edit', 'outputLink')"
      @blur="$emit('blur', 'outputLink')"
    />
    <div v-for="(_, index) in form.extraLinks" :key="index" class="flex items-start gap-2">
      <!-- BaseInput 은 inheritAttrs: false 라 여기 class 는 바깥 틀이 아니라 안쪽 <input> 으로 간다. 그래서 줄(flex)에서 남는 폭을 채우는 flex-1 은 이 감싸는 div 에 둔다. -->
      <div class="min-w-0 flex-1">
        <BaseInput
          v-model="form.extraLinks[index]"
          type="url"
          inputmode="url"
          placeholder="https://"
          :aria-label="`결과물 링크 ${index + 2}`"
          :maxlength="RETRO_LINK_MAX"
          :error="fieldErrors[`extraLinks.${index}`]"
          :disabled="disabled"
          @input="$emit('edit', `extraLinks.${index}`)"
          @blur="$emit('blur', `extraLinks.${index}`)"
        />
      </div>
      <BaseButton variant="ghost" :disabled="disabled" @click="removeLink(index)">삭제</BaseButton>
    </div>
    <div v-if="form.extraLinks.length < MAX_LINKS - 1">
      <!-- mousedown 의 기본 동작(커서 옮기기)을 막아 칸에서 커서가 빠지지 않게 한다. 누르는 동안 오류 문구가 생겨 버튼이 밀리면 클릭이 빗나가기 때문이다. -->
      <BaseTextButton :disabled="disabled" @mousedown.prevent @click="addLink">
        + 링크 추가
      </BaseTextButton>
    </div>
  </div>
</template>
