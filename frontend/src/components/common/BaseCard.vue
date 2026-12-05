<script setup lang="ts">
interface Props {
  title?: string
  as?: string
}

const { title = '', as = 'section' } = defineProps<Props>()
</script>

<template>
  <component :is="as" class="flex flex-col gap-3 rounded-card border border-line-card bg-white p-6">
    <header v-if="title || $slots.header">
      <slot name="header">
        <h2 class="font-heading text-title-sm font-bold text-ink">{{ title }}</h2>
      </slot>
    </header>
    <slot />
  </component>
</template>
