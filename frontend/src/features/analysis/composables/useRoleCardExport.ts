import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useLeaveGuard } from '@/composables/useLeaveGuard'
import { useToast } from '@/features/notification/composables/useToast'
import { saveElementAsPng } from '@/utils/saveImage'

/**
 * 카드의 한 줄 소개와 이미지 저장. 소개는 서버에 저장하지 않으므로, 이미지 저장이나 인쇄로 남기지 않은 소개가 있으면
 * 나가기 전에 묻는다. 인쇄는 Ctrl+P 도 있어서 버튼이 아니라 브라우저의 afterprint 로 안다.
 */
export function useRoleCardExport(fileName: () => string) {
  const intro = ref('')
  const exportedIntro = ref('')
  const saving = ref(false)
  const cardEl = ref<HTMLElement | null>(null)
  const { showToast } = useToast()

  const cardIntro = computed(() => intro.value.trim())
  const { leaveOpen, confirmLeave } = useLeaveGuard(
    () => cardIntro.value !== '' && cardIntro.value !== exportedIntro.value,
  )

  async function saveImage() {
    if (!cardEl.value || saving.value) return
    const saved = cardIntro.value
    saving.value = true
    try {
      await saveElementAsPng(cardEl.value, fileName())
      exportedIntro.value = saved
      showToast({ title: '이미지로 저장했어요' })
    } catch {
      showToast({ title: '이미지를 저장하지 못했어요', description: '잠시 뒤 다시 눌러 주세요.' })
    } finally {
      saving.value = false
    }
  }

  const onAfterPrint = () => {
    exportedIntro.value = cardIntro.value
  }
  onMounted(() => window.addEventListener('afterprint', onAfterPrint))
  onBeforeUnmount(() => window.removeEventListener('afterprint', onAfterPrint))

  return { intro, cardIntro, cardEl, saving, saveImage, leaveOpen, confirmLeave }
}
