<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useDatePicker } from '@/composables/useDatePicker'
import { usePopupPosition } from '@/composables/usePopupPosition'
import { isOutOfRange } from '@/utils/dateInput'
import { createWheelStep } from '@/utils/wheelStep'
import BaseButton from './BaseButton.vue'
import BaseDatePickerDays from './BaseDatePickerDays.vue'
import BaseDatePickerHeader from './BaseDatePickerHeader.vue'
import BaseDatePickerList from './BaseDatePickerList.vue'

// BaseDateInput 의 선택 창. <dialog showModal> 이라 모달 위에서도 잘리지 않고, 초점이 창 안에 머문다.
// 키 입력은 여기서 멈춘다. 그러지 않으면 Esc 가 바깥 BaseModal 까지 닫는다.
interface Props {
  value: string
  min: string
  max: string
  name: string
  anchor: HTMLElement
  canClear: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ (e: 'pick', date: string): void; (e: 'close'): void }>()

const dialogRef = ref<HTMLDialogElement | null>(null)
// 창이 쓰는 범위(bounds)는 칸이 준 min·max 에 기본 범위를 채운 것이다.
const picker = useDatePicker({
  value: props.value,
  min: props.min,
  max: props.max,
  root: dialogRef,
})
const { today, bounds, view, cursor, month, year, years, months, title } = picker
const { position } = usePopupPosition(dialogRef, props.anchor)
onMounted(picker.focusCursor)

// 먼저 dialog 를 닫아야 바깥 칸이 다시 초점을 받을 수 있다(열려 있는 동안 바깥은 inert).
function close() {
  dialogRef.value?.close()
  emit('close')
}
function pick(date: string) {
  dialogRef.value?.close()
  emit('pick', date)
}
function onKeydown(event: KeyboardEvent) {
  event.stopPropagation()
  if (event.key !== 'Escape') return
  event.preventDefault()
  close()
}
// 날짜 화면에서 휠을 올리면 이전 달, 내리면 다음 달. 제목도 함께 바뀐다. 연도·월 목록은 목록이 스크롤된다.
// 화면이 낮아 창 자체에 스크롤이 생겼으면 창을 스크롤하게 두고, Ctrl+휠(확대)도 막지 않는다.
const wheelStep = createWheelStep()
function onWheel(event: WheelEvent) {
  const dialog = dialogRef.value
  if (view.value !== 'days' || event.ctrlKey || !dialog) return
  if (dialog.scrollHeight > dialog.clientHeight) return
  event.preventDefault()
  const step = wheelStep(event)
  if (!step || !picker.canMove(step)) return
  picker.moveMonth(step)
  picker.focusCursor()
}
// 바깥(backdrop)을 누르면 닫는다. 안에서 끌다가 바깥에서 뗀 것은 닫지 않는다.
const isPressedOutside = ref(false)
</script>

<template>
  <dialog
    ref="dialogRef"
    class="fixed right-auto bottom-auto m-0 max-h-full w-80 max-w-full overflow-y-auto rounded-lg border border-border bg-surface p-3 font-body text-text shadow-lg backdrop:bg-transparent"
    :style="position"
    :aria-label="`${name} 날짜 선택`"
    @keydown="onKeydown"
    @cancel.prevent="close"
    @pointerdown="isPressedOutside = $event.target === dialogRef"
    @click.self="isPressedOutside && close()"
  >
    <div class="flex flex-col gap-2" @wheel="onWheel">
      <BaseDatePickerHeader
        :title="title"
        :is-days="view === 'days'"
        :has-previous="picker.canMove(-1)"
        :has-next="picker.canMove(1)"
        @move="picker.moveMonth"
        @toggle="picker.show(view === 'days' ? 'years' : 'days')"
      />
      <!-- 세 화면(날짜·연도·월)의 높이를 6주인 달에 맞춰 고정한다. 화면·달을 바꿔도 창이 출렁이지 않는다. -->
      <div class="h-67">
        <BaseDatePickerDays
          v-if="view === 'days'"
          :month="month"
          :cursor="cursor"
          :value="value"
          :today="today"
          :min="bounds.min"
          :max="bounds.max"
          @move="
            (date) => {
              picker.moveTo(date)
              picker.focusCursor()
            }
          "
          @pick="pick"
        />
        <BaseDatePickerList
          v-else-if="view === 'years'"
          label="연도"
          :items="years"
          :selected="year"
          @pick="picker.pickYear"
        />
        <BaseDatePickerList
          v-else
          label="월"
          :items="months"
          :selected="Number(month.slice(5))"
          @pick="picker.pickMonth"
        />
      </div>
      <div class="flex justify-between gap-2 border-t border-line pt-2">
        <BaseButton v-if="canClear && value" variant="ghost" size="sm" @click="pick('')">
          지우기
        </BaseButton>
        <BaseButton
          class="ml-auto"
          variant="secondary"
          size="sm"
          :disabled="isOutOfRange(today, bounds.min, bounds.max)"
          @click="pick(today)"
        >
          오늘
        </BaseButton>
      </div>
    </div>
  </dialog>
</template>
