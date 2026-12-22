<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { FOOTER_PAGES, type FooterPage } from '@/views/legal/footerPages'

// 가입 필수 동의: [필수] 이용약관, [필수] 개인정보 수집·이용, 그리고 둘을 한 번에 고르는 "전체 동의".
// 선택 항목(마케팅 수신 등)은 쓰는 기능이 없어 두지 않았다. 각 항목의 "보기"는 하단 링크와 같은 본문(footerPages.ts)을 모달로 연다.
// 서버도 두 값을 다시 확인하고 동의 시각을 남긴다(AccountService.requireAgreements).
interface Props {
  errors: Record<string, string>
}

defineProps<Props>()
const agreeTerms = defineModel<boolean>('terms', { required: true })
const agreePrivacy = defineModel<boolean>('privacy', { required: true })

const isAllAgreed = computed({
  get: () => agreeTerms.value && agreePrivacy.value,
  set: (value: boolean) => {
    agreeTerms.value = value
    agreePrivacy.value = value
  },
})

const ITEMS = [
  { key: 'agreeTerms', page: 'terms', label: '[필수] 이용약관에 동의해요' },
  { key: 'agreePrivacy', page: 'privacy', label: '[필수] 개인정보 수집·이용에 동의해요' },
] as const

const errorId = useId()
const shown = ref<FooterPage | null>(null)
const isOpen = computed({
  get: () => shown.value !== null,
  set: (value: boolean) => {
    if (!value) shown.value = null
  },
})

function open(key: FooterPage['key']) {
  shown.value = FOOTER_PAGES.find((p) => p.key === key) ?? null
}
</script>

<template>
  <fieldset class="flex flex-col gap-2 rounded-md border border-line p-4">
    <legend class="sr-only">약관 동의</legend>
    <BaseCheckbox v-model="isAllAgreed" class="font-semibold">전체 동의</BaseCheckbox>
    <hr class="border-line" />
    <div v-for="item in ITEMS" :key="item.key" class="flex items-center justify-between gap-2">
      <BaseCheckbox
        v-if="item.key === 'agreeTerms'"
        v-model="agreeTerms"
        :invalid="!!errors.agreeTerms"
        :described-by="errors.agreeTerms ? `${errorId}-${item.key}` : undefined"
        :label="item.label"
      />
      <BaseCheckbox
        v-else
        v-model="agreePrivacy"
        :invalid="!!errors.agreePrivacy"
        :described-by="errors.agreePrivacy ? `${errorId}-${item.key}` : undefined"
        :label="item.label"
      />
      <BaseTextButton type="button" @click="open(item.page)">보기</BaseTextButton>
    </div>
    <template v-for="item in ITEMS" :key="item.key">
      <p
        v-if="errors[item.key]"
        :id="`${errorId}-${item.key}`"
        class="text-xs text-danger-600"
        role="alert"
      >
        {{ errors[item.key] }}
      </p>
    </template>
    <BaseModal v-model="isOpen" :title="shown?.label ?? ''" size="md">
      <div v-if="shown" class="flex flex-col gap-4">
        <section v-for="section in shown.sections" :key="section.heading" class="flex flex-col gap-1">
          <h3 class="text-body-md font-semibold text-ink">{{ section.heading }}</h3>
          <p class="text-sm text-ink-soft">{{ section.body }}</p>
        </section>
      </div>
    </BaseModal>
  </fieldset>
</template>
