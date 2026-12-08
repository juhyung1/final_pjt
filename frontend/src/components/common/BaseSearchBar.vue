<script setup lang="ts">
import BaseButton from './BaseButton.vue'
import BaseInput from './BaseInput.vue'

// Figma "검색" 줄: 입력칸 하나 + 오른쪽 "검색" 버튼(간격 8). 눈에 보이는 라벨 없이 placeholder 만 있어서
// 스크린 리더용 이름은 label 로 따로 받아 aria-label 에 붙인다. 입력칸 높이에 맞춰 버튼이 늘어난다.
interface Props {
  label: string
  placeholder?: string
  buttonLabel?: string
  maxlength?: number
}

const { placeholder = '', buttonLabel = '검색', maxlength = undefined } = defineProps<Props>()
defineEmits<{ (e: 'search'): void }>()
const keyword = defineModel<string>({ default: '' })
</script>

<template>
  <form
    class="flex items-stretch gap-2"
    role="search"
    :aria-label="label"
    @submit.prevent="$emit('search')"
  >
    <div class="min-w-0 flex-1">
      <BaseInput
        v-model="keyword"
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        :aria-label="label"
        :placeholder="placeholder"
        :maxlength="maxlength"
      />
    </div>
    <BaseButton type="submit">{{ buttonLabel }}</BaseButton>
  </form>
</template>
