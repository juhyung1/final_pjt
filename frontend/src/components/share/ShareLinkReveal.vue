<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { dateTimeText } from '@/api/shareRules'
import BaseButton from '@/components/common/BaseButton.vue'

// 방금 만든 링크를 한 번 보여 주고 복사하게 한다(S-10 공유 모달, S-31 다시 만들기 뒤).
// 서버에는 토큰의 해시만 남아서 이 화면을 닫으면 같은 링크를 다시 볼 수 없다. 주소·저장소에는 넣지 않고 부모의 화면 상태에서만 들고 있는다.
interface Props {
  url: string
  expiresAt?: string | null
  title?: string
}

const { url, expiresAt = null, title = '링크를 만들었어요' } = defineProps<Props>()

type CopyState = '' | 'done' | 'failed'
const copyState = ref<CopyState>('')
let copyTimer: ReturnType<typeof setTimeout> | undefined
const inputRef = ref<HTMLInputElement | null>(null)

async function onCopy() {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(url)
    copyState.value = 'done'
  } catch {
    // 클립보드를 못 쓰는 환경: 주소를 골라 두고 직접 복사하게 한다
    inputRef.value?.select()
    copyState.value = 'failed'
  }
  copyTimer = setTimeout(() => (copyState.value = ''), 4000)
}
onBeforeUnmount(() => clearTimeout(copyTimer))

const expiryText = computed(() => dateTimeText(expiresAt))
</script>

<template>
  <section
    class="flex flex-col gap-2 rounded-row border border-line-card bg-primary-50 p-4"
    aria-labelledby="reveal-title"
  >
    <h3 id="reveal-title" class="font-heading text-md font-bold text-primary-800">
      {{ title }}
    </h3>
    <p class="text-sm">
      지금 복사해서 멘토에게 보내 주세요. 닫은 뒤에는 화면에 보이지 않고, 공유 관리의 '복사'로 가져올 수 있어요(복사가 안 되는 링크는 다시 만들어 주세요).
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <input
        ref="inputRef"
        class="min-h-10 min-w-0 basis-full rounded-row border border-line bg-white px-3 text-sm text-ink sm:flex-1 sm:basis-auto"
        type="text"
        readonly
        :value="url"
        aria-label="공유 링크"
        @focus="inputRef?.select()"
      />
      <BaseButton size="sm" @click="onCopy">복사</BaseButton>
    </div>
    <p class="min-h-6 text-sm text-ink-muted" role="status">
      <template v-if="copyState === 'done'">복사했어요</template>
      <template v-else-if="copyState === 'failed'">
        복사하지 못했어요. 주소를 직접 선택해 복사해 주세요.
      </template>
    </p>
    <p v-if="expiryText" class="text-sm text-ink-muted">
      {{ expiryText }}까지 볼 수 있어요. 언제든 회수할 수 있어요.
    </p>
  </section>
</template>
