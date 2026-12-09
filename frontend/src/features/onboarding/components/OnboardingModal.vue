<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import { cn } from '@/utils/cn'
import { useOnboarding } from '../composables/useOnboarding'

// 온보딩(화면 번호 없는 모달, Figma "온보딩 / 안내 카드" 4단계). 첫 로그인 뒤 홈에서 한 번 열린다.
const router = useRouter()
const auth = useAuthStore()
const { open, step, total, current, isFirst, isLast, next, prev, close } = useOnboarding(
  () => auth.user?.id ?? null,
)

// 단계가 바뀌면 안내 카드 내용이 진행 방향으로 8px 밀리며 바뀐다(다음은 오른쪽에서, 이전은 왼쪽에서; main.css 의 slide-next/prev).
const direction = ref<'next' | 'prev'>('next')
watch(step, (now, before) => {
  direction.value = now >= before ? 'next' : 'prev'
})

function onUpdate(value: boolean) {
  if (!value) close() // Esc·바깥 클릭도 건너뛰기와 같다
}

async function start() {
  close()
  await router.push({ name: 'ExperienceNew' })
}
</script>

<template>
  <BaseModal
    :model-value="open"
    size="card"
    labelled-by="onboarding-title"
    @update:model-value="onUpdate"
  >
    <Transition :name="`slide-${direction}`" mode="out-in">
      <div :key="step" class="flex w-full flex-col items-center gap-6">
        <div class="flex h-45 w-full items-center justify-center rounded-lg bg-primary-50">
          <img :src="current.icon" alt="" class="size-16" />
        </div>
        <div class="flex w-full flex-col items-center gap-2 text-center">
          <p class="font-component text-xs font-semibold text-primary-600">
            {{ step + 1 }} / {{ total }} · {{ current.tag }}
          </p>
          <h2 id="onboarding-title" class="font-heading text-xl text-text">{{ current.title }}</h2>
          <p class="text-sm text-text-muted">{{ current.description }}</p>
        </div>
      </div>
    </Transition>
    <ol class="flex items-center gap-1" :aria-label="`${total}단계 중 ${step + 1}단계`">
      <li
        v-for="n in total"
        :key="n"
        :class="
          cn(
            'h-2 rounded-full transition-colors duration-base ease-out-soft',
            n - 1 === step ? 'w-5 bg-primary-600' : 'w-2 bg-neutral-200',
          )
        "
      />
    </ol>
    <div class="flex w-full items-center justify-between">
      <BaseButton variant="ghost" @click="close">건너뛰기</BaseButton>
      <div class="flex gap-2">
        <BaseButton v-if="!isFirst" variant="secondary" @click="prev">이전</BaseButton>
        <BaseButton v-if="!isLast" @click="next">다음</BaseButton>
        <BaseButton v-else @click="start">첫 경험 기록하기</BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
