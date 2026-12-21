<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { SCRAP_REASON_MAX, SCRAP_REASON_OPTIONS } from '@/api/postings'
import BaseField from '@/components/common/BaseField.vue'
import BaseRadio from '@/components/common/BaseRadio.vue'
import { controlClass } from '@/utils/field'

// 관심 공고 저장 이유: 선택지 3개 + 기타(직접 입력). v-model 은 서버에 보낼 reason 글자다.
// 이미 저장한 이유가 선택지와 같으면 그 선택지가, 다르면 기타와 그 글이 채워진다.
// 기타를 고르면 그 내용이 저장 이유라 필수다(12/21 QA): 다른 입력칸과 같은 * 표시를 달고, 고르자마자 입력칸으로 초점을 옮긴다.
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
const otherInput = useTemplateRef<HTMLInputElement>('otherInput')
// 기타를 골랐는데 비어 있는 채로 저장하려 하면 입력칸도 오류 모양으로 보인다
const otherInvalid = computed(() => isOther.value && Boolean(error) && !other.value.trim())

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
  if (value === OTHER) nextTick(() => otherInput.value?.focus())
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
    <BaseField v-if="isOther" :id="otherId" label="기타 내용" required>
      <input
        :id="otherId"
        ref="otherInput"
        :class="controlClass(otherInvalid)"
        type="text"
        enterkeyhint="done"
        v-model="otherText"
        required
        aria-required="true"
        :aria-invalid="otherInvalid ? 'true' : undefined"
        :aria-describedby="otherInvalid ? errorId : undefined"
        :maxlength="SCRAP_REASON_MAX"
        placeholder="저장 이유를 직접 적어 주세요"
      />
    </BaseField>
    <p v-if="error" :id="errorId" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
  </fieldset>
</template>
