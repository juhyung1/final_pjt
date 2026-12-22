<script setup lang="ts">
import { ref } from 'vue'
import { cn } from '@/utils/cn'
import BaseIcon from './BaseIcon.vue'
import BaseIconSwap from './BaseIconSwap.vue'
import BaseInput from './BaseInput.vue'

// 비밀번호 입력칸: 눈 아이콘 보기/숨기기 전환과 Caps Lock 안내가 붙은 BaseInput. 나머지 속성(label·error·autocomplete 등)은 BaseInput 으로 넘어간다.
// 눈 아이콘은 지금 상태를 그린다(12/22 QA): 숨김이면 슬래시 있는 연한 눈, 보임이면 슬래시 없는 굵은 눈.
// 눈 버튼은 글자가 없어 aria-label("비밀번호 보기"/"비밀번호 숨기기")로 읽히고 aria-pressed 로 상태를 알린다. Caps Lock 안내는 role=status 라 나타날 때 낭독된다.
// Caps Lock 은 키를 누르거나 뗄 때 getModifierState('CapsLock') 으로 읽고, 칸을 벗어나면 안내를 지운다.
defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ default: '' })
const isShown = ref(false)
const isCapsLockOn = ref(false)

function readCapsLock(event: KeyboardEvent) {
  // 조합 입력 키 등 getModifierState 가 없는 이벤트는 무시한다
  if (typeof event.getModifierState === 'function') {
    isCapsLockOn.value = event.getModifierState('CapsLock')
  }
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <BaseInput
      v-bind="$attrs"
      v-model="model"
      :type="isShown ? 'text' : 'password'"
      @keydown="readCapsLock"
      @keyup="readCapsLock"
      @blur="isCapsLockOn = false"
    >
      <template #trailing>
        <button
          type="button"
          :class="
            cn(
              'absolute top-1/2 right-1 flex min-h-8 min-w-10 -translate-y-1/2 items-center justify-center rounded-sm px-2 hover:text-text',
              isShown ? 'text-text' : 'text-text-muted',
            )
          "
          :aria-label="isShown ? '비밀번호 숨기기' : '비밀번호 보기'"
          :aria-pressed="isShown"
          @click="isShown = !isShown"
        >
          <BaseIconSwap :state="isShown">
            <BaseIcon :name="isShown ? 'eye' : 'eye-off'" />
          </BaseIconSwap>
        </button>
      </template>
    </BaseInput>
    <p v-if="isCapsLockOn" class="text-xs text-warning-600" role="status">
      Caps Lock 이 켜져 있어요.
    </p>
  </div>
</template>
