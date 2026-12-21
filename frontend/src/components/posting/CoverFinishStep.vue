<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { countChars, isOverLimit, saveOutcome, type CoverVersion } from '@/features/posting/coverReviewFlow'
import { useToast } from '@/features/notification/composables/useToast'
import { cn } from '@/utils/cn'
import { copyText } from '@/utils/copyText'

// 자소서 첨삭 3단계: 글자 수(공백 포함·제외)와 제한 비교, 이 화면에서 만든 버전 목록(되돌리기), 최종본 저장·복사.
interface Props {
  text: string
  limit: number
  versions: CoverVersion[]
  /** 최종본 저장을 누른 글. 지금 글과 같으면 "저장됨" 으로 보인다 */
  savedText: string | null
  /** 글을 보관할 곳(임시저장)이 있는지. false 면 저장했다고 말하지 않고 복사를 권한다 */
  canSave: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ (e: 'save'): void; (e: 'restore', id: number): void; (e: 'edit'): void }>()
const count = computed(() => countChars(props.text))
const over = computed(() => isOverLimit(props.text, props.limit))
const { showToast } = useToast()

function save() {
  const out = saveOutcome(props.canSave)
  if (out.saved) emit('save')
  showToast({ title: out.title, description: out.description, icon: out.saved ? undefined : 'ai-fail' })
}
async function copy() {
  const ok = await copyText(props.text)
  showToast(
    ok
      ? { title: '복사했어요', description: '최종 글을 클립보드에 담았어요.' }
      : { title: '복사하지 못했어요', description: '글을 직접 선택해 복사해 주세요.', icon: 'ai-fail' },
  )
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-1" aria-live="polite">
      <p :class="cn('text-sm text-ink', over && 'font-semibold text-danger-600')">
        공백 포함 {{ count.withSpaces }} / {{ limit }}자 · 공백 제외 {{ count.withoutSpaces }}자
      </p>
      <p v-if="over" role="alert" class="text-sm text-danger-600">
        제한보다 {{ count.withSpaces - limit }}자 넘었어요. 줄인 뒤 제출해 주세요.
      </p>
    </div>
    <p
      class="rounded-row bg-neutral-50 p-4 text-sm leading-7 break-words whitespace-pre-wrap text-ink"
      aria-label="최종 글"
    >
      {{ text }}
    </p>

    <section class="flex flex-col gap-2" aria-label="버전 기록">
      <h3 class="text-sm font-semibold text-ink">버전 기록 (이 화면을 벗어나면 사라져요)</h3>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        <li
          v-for="v in [...versions].reverse()"
          :key="v.id"
          class="flex items-center justify-between gap-3 rounded-row border border-neutral-200 px-3 py-2 text-sm"
        >
          <span class="min-w-0 break-words text-ink"
            >{{ v.label }} · {{ countChars(v.text).withSpaces }}자</span
          >
          <BaseButton
            variant="ghost"
            size="sm"
            :disabled="v.text === text"
            :aria-label="`${v.label} 버전으로 되돌리기`"
            @click="$emit('restore', v.id)"
            >{{ v.text === text ? '현재' : '이 버전으로' }}</BaseButton
          >
        </li>
      </ul>
    </section>

    <p v-if="!canSave" role="status" class="text-sm text-danger-600">
      이 화면에서는 글을 저장할 수 없어요. 복사해서 따로 보관해 주세요.
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <BaseButton :success="canSave && savedText === text" success-text="저장됨" @click="save">
        최종본 저장
      </BaseButton>
      <BaseButton
        :variant="canSave ? 'secondary' : 'primary'"
        aria-label="최종 글 복사"
        @click="copy"
        >복사</BaseButton
      >
      <BaseButton variant="ghost" @click="$emit('edit')">다시 고치기</BaseButton>
    </div>
  </div>
</template>
