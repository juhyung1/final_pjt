<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { REPORT_MEMO_MAX, REPORT_REASONS } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { ReportReason } from '@/types/community'

// 글·댓글 신고 입력창 (WT-07): 사유 하나(필수) + 메모(선택, 500자). 보내기는 부모(usePostEngagement·useCommentReport)가 하고, 닫는 것은 v-model 이다.
// target 이 'comment' 면 제목·안내 문구만 댓글용으로 바뀐다(사유·메모 규칙은 글 신고와 같다).
// 열 때마다 입력을 비운다. 처리 중에는 닫히지 않는다. 입력은 <form> 이라 사유를 고른 뒤 Enter 로도 신고된다(12/21).
interface Props {
  loading?: boolean
  error?: string
  target?: 'post' | 'comment'
}

const { loading = false, error = '', target = 'post' } = defineProps<Props>()
const noun = computed(() => (target === 'comment' ? '댓글' : '글'))
const emit = defineEmits<{ (e: 'submit', reason: ReportReason, memo: string): void }>()
const open = defineModel<boolean>({ default: false })

const reason = ref<ReportReason | null>(null)
const memo = ref('')
const reasonMissing = ref(false)
const formId = useId()

watch(open, (value) => {
  if (value) {
    reason.value = null
    memo.value = ''
    reasonMissing.value = false
  }
})

function onUpdate(value: boolean) {
  if (!loading) open.value = value
}

function submit() {
  if (!reason.value) {
    reasonMissing.value = true
    return
  }
  emit('submit', reason.value, memo.value)
}
</script>

<template>
  <BaseModal
    :model-value="open"
    :title="`${noun}을 신고할까요?`"
    size="dialog"
    :close-on-backdrop="!loading"
    @update:model-value="onUpdate"
  >
    <form :id="formId" class="contents" @submit.prevent="submit">
      <p class="text-xs text-text-muted">
        신고한 내용은 운영진이 확인할 수 있게 기록돼요. {{ noun }}이 바로 숨겨지지는 않아요.
      </p>
      <BaseOptionGroup
        v-model="reason"
        name="report-reason"
        label="신고 사유"
        :options="REPORT_REASONS"
      />
      <p v-if="reasonMissing && !reason" class="text-label text-danger-600" role="alert">
        신고 사유를 골라 주세요.
      </p>
      <BaseTextarea
        v-model="memo"
        label="자세한 내용 (선택)"
        rows="3"
        :maxlength="REPORT_MEMO_MAX"
        :counter="REPORT_MEMO_MAX"
      />
      <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <div class="ml-auto flex gap-2">
        <BaseButton variant="secondary" :disabled="loading" @click="open = false">취소</BaseButton>
        <BaseButton
          type="submit"
          :form="formId"
          variant="danger"
          :loading="loading"
          loading-text="신고 중…"
        >
          신고
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
