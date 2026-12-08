<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { SCRAP_REASON_MAX, SCRAP_REASON_OPTIONS } from '@/api/postings'
import BaseRadio from '@/components/common/BaseRadio.vue'
import { controlClass } from '@/utils/field'

// 관심 공고 저장 이유: 선택지 3개 + 기타(직접 입력). v-model 은 서버에 보낼 reason 글자다.
// 이미 저장한 이유가 선택지와 같으면 그 선택지가, 다르면 기타와 그 글이 채워진다.
interface Props {
  error?: string
  disabled?: boolean
}

const { error = '', disabled = false } = defineProps<Props>()
const model = defineModel<string>({ default: '' })

const OTHER = '__other__'
const name = useId()
const otherId = useId()
const errorId = useId()

const options = [
  ...SCRAP_REASON_OPTIONS.map((reason) => ({ value: reason, label: reason })),
  { value: OTHER, label: '기타' },
]

const choice = ref<string | null>(null)
const other = ref('')
const isOther = computed(() => choice.value === OTHER)

// 바깥에서 값이 바뀌면(모달 열기, 수정할 항목 고르기) 선택과 기타 글을 다시 맞춘다.
watch(
  model,
  (value) => {
    const text = value ?? ''
    const current = choice.value === OTHER ? other.value : (choice.value ?? '')
    if (text === current) return
    if (!text) {
      choice.value = null
      other.value = ''
    } else if (SCRAP_REASON_OPTIONS.includes(text)) {
      choice.value = text
      other.value = ''
    } else {
      choice.value = OTHER
      other.value = text
    }
  },
  { immediate: true },
)

function pick(value: string | null) {
  if (value === null) return
  choice.value = value
  model.value = value === OTHER ? other.value : value
}

// 기타 입력칸의 v-model. 쓰는 대로 바깥 값(reason)도 함께 바뀐다.
const otherText = computed({
  get: () => other.value,
  set: (value: string) => {
    other.value = value
    model.value = value
  },
})
</script>

<template>
  <fieldset
    class="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
    :disabled="disabled"
    :aria-invalid="error ? 'true' : undefined"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend class="mb-2 p-0 text-sm font-semibold text-text">
      저장 이유 <span class="font-normal text-ink-muted">(필수)</span>
    </legend>
    <div class="flex flex-col gap-2" role="radiogroup" aria-label="저장 이유">
      <BaseRadio
        v-for="option in options"
        :key="option.value"
        :model-value="choice"
        :value="option.value"
        :name="name"
        :label="option.label"
        @update:model-value="pick"
      />
    </div>
    <div v-if="isOther" class="flex flex-col gap-1">
      <label :for="otherId" class="text-label font-semibold text-text-muted">입력</label>
      <input
        :id="otherId"
        :class="controlClass(false)"
        type="text"
        enterkeyhint="done"
        v-model="otherText"
        :maxlength="SCRAP_REASON_MAX"
        placeholder="내용을 입력하세요"
      />
    </div>
    <p v-if="error" :id="errorId" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
  </fieldset>
</template>
