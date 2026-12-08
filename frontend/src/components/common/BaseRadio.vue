<script setup lang="ts" generic="T extends string | number">
// Figma "폼 / 라디오": 원 18px, 체크되면 primary-600 5px 두께 테두리(가운데 흰색), 아니면 border-strong(Figma 1.5px, 클래스는 2px 로 맞춤). 라벨 14px.
// 묶음으로 쓸 때는 같은 name 을 준다. 칸 모양의 선택지는 BaseOptionGroup 을 쓴다.
interface Props {
  value: T
  name: string
  label?: string
  disabled?: boolean
}

const { label = '', disabled = false } = defineProps<Props>()
const model = defineModel<T | null>({ default: null })
</script>

<template>
  <label class="inline-flex items-center gap-2" :class="disabled ? 'opacity-50' : 'cursor-pointer'">
    <input
      v-model="model"
      class="peer sr-only"
      type="radio"
      :name="name"
      :value="value"
      :disabled="disabled"
    />
    <span
      class="size-4.5 shrink-0 rounded-full border-2 border-border-strong bg-surface transition-colors duration-fast ease-out-soft peer-checked:border-5 peer-checked:border-primary-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus"
      aria-hidden="true"
    />
    <span v-if="label || $slots.default" class="text-sm text-text">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>
