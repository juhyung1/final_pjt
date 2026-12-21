<script setup lang="ts">
// Figma "체크박스": 18×18(QA 12/12 에서 눈에 보이는 칸을 20×20 으로 키움), 모서리 4. 체크되면 primary-600 으로 채우고 흰 체크(1.5px 선)를 그린다. 안 체크됐을 때는 border-strong 테두리.
// 눈에 보이는 칸은 숨긴 <input type="checkbox"> 옆의 <span> 이라 키보드·스크린 리더가 그대로 동작한다.
// 모바일(768 미만)에서는 누르는 영역(label)의 세로를 44px 로 넓힌다. 칸과 글자 크기는 그대로다.
// v-model 은 true/false 이거나, value 를 같이 주면 선택된 값들의 배열이다(<input type="checkbox"> 의 v-model 과 같다).
// invalid 면 <input> 에 aria-invalid 를 달아 제출이 막혔을 때 focusFirstInvalid 가 이 칸으로 초점을 옮긴다(가입 약관 동의).
interface Props {
  label?: string
  value?: string | number
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
}

const {
  label = '',
  value = undefined,
  disabled = false,
  invalid = false,
  describedBy = undefined,
} = defineProps<Props>()
const model = defineModel<boolean | (string | number)[]>({ default: false })
</script>

<template>
  <label
    class="inline-flex items-center gap-2 max-md:min-h-11"
    :class="disabled ? 'opacity-50' : 'cursor-pointer'"
  >
    <input
      v-model="model"
      class="peer sr-only"
      type="checkbox"
      :value="value"
      :disabled="disabled"
      :aria-invalid="invalid || undefined"
      :aria-describedby="describedBy"
    />
    <span
      class="flex size-5 shrink-0 items-center justify-center rounded-sm border border-border-strong bg-surface text-transparent transition-colors duration-fast ease-out-soft peer-checked:border-primary-600 peer-checked:bg-primary-600 peer-checked:text-white peer-aria-invalid:border-danger-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus"
      aria-hidden="true"
    >
      <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
        <path
          d="M2.5 6.25 5 8.5l4.5-5"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
    <span v-if="label || $slots.default" class="text-sm text-text">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>
