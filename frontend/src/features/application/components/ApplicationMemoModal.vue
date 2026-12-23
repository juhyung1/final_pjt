<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { APPLICATION_MEMO_MAX } from '@/api/applications'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'

// 공고 메모 창. 메모는 공고 하나에 하나뿐이고 지원 상태와 함께 저장된다(관심 공고와 지원 관리가 같은 메모를 본다).
interface Props {
  title: string
  memo: string
  /** 지원 상태가 아직 없는 공고. 저장하면 "지원 예정"이 되는 것을 미리 알린다. */
  isNew: boolean
  save: (memo: string) => Promise<string>
}

const { memo, save, title, isNew } = defineProps<Props>()
const open = defineModel<boolean>({ default: false })

const text = ref('')
const saving = ref(false)
const error = ref('')
const isTooLong = computed(() => text.value.trim().length > APPLICATION_MEMO_MAX)

watch(open, (isOpen) => {
  if (!isOpen) return
  text.value = memo
  error.value = ''
})

async function submit() {
  if (saving.value || isTooLong.value) return
  saving.value = true
  error.value = await save(text.value)
  saving.value = false
  if (!error.value) open.value = false
}
</script>

<template>
  <BaseModal v-model="open" title="메모" size="form" :subtitle="title" :busy="saving">
    <form id="application-memo-form" class="flex flex-col gap-2" @submit.prevent="submit">
      <BaseTextarea
        v-model="text"
        label="메모"
        :rows="4"
        :error="isTooLong ? `메모는 ${APPLICATION_MEMO_MAX}자까지 적을 수 있어요.` : error"
      />
      <p class="text-xs text-text-muted">
        {{ isNew ? '저장하면 지원 관리에도 지원 예정으로 보여요.' : '지원 관리와 같은 메모예요.' }}
        나만 볼 수 있어요.
      </p>
    </form>
    <template #footer>
      <div class="ml-auto flex items-center gap-2">
        <BaseButton variant="ghost" :disabled="saving" @click="open = false">취소</BaseButton>
        <BaseButton
          type="submit"
          form="application-memo-form"
          :loading="saving"
          loading-text="저장 중…"
          :disabled="isTooLong"
          >저장</BaseButton
        >
      </div>
    </template>
  </BaseModal>
</template>
