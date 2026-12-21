<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'
import BaseButton from './BaseButton.vue'

// 입력한 내용이 있는 모달을 ×·바깥 클릭·Esc 로 닫으려 할 때 모달 안에서 한 번 더 묻는 칸(BaseModal 이 내용 대신 보여 준다).
// 닫으려는 뜻으로 바깥을 누른 것이므로 Enter 가 "닫기"를 누르게 초점을 둔다. Esc·"계속 작성"은 내용으로 돌아간다.
const emit = defineEmits<{ (e: 'discard'): void; (e: 'keep'): void }>()
const titleId = useId()
const root = ref<HTMLElement | null>(null)

onMounted(() => root.value?.querySelector<HTMLElement>('[data-autofocus]')?.focus())
</script>

<template>
  <div ref="root" role="group" :aria-labelledby="titleId" class="flex flex-col gap-3">
    <h2 :id="titleId" class="font-heading text-lg text-neutral-900">작성 중인 내용이 있어요</h2>
    <p class="text-label text-text-muted">지금 닫으면 입력한 내용이 사라져요.</p>
    <div class="ml-auto flex gap-2">
      <BaseButton variant="secondary" @click="emit('keep')">계속 작성</BaseButton>
      <BaseButton variant="danger" data-autofocus @click="emit('discard')"> 닫기 </BaseButton>
    </div>
  </div>
</template>
