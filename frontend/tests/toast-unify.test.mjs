import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test, { mock } from 'node:test'
import { TOAST_SHOW_MS, useToast } from '../src/features/notification/composables/useToast.ts'
import { scrapToast } from '../src/features/posting/scrapSignal.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const exists = (p) => existsSync(new URL(p, import.meta.url))

test('모든 토스트는 5초 뒤에 사라지고, 멈춘 동안의 시간은 세지 않는다', (t) => {
  assert.equal(TOAST_SHOW_MS, 5000)
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  t.after(() => mock.timers.reset())
  const { toast, showToast, pauseToast, resumeToast } = useToast()

  showToast({ title: '안내' })
  mock.timers.tick(4999)
  assert.equal(toast.value.title, '안내')
  mock.timers.tick(1)
  assert.equal(toast.value, null)

  showToast({ title: '알림', placement: 'top-right' })
  mock.timers.tick(3000)
  pauseToast()
  mock.timers.tick(60_000)
  assert.equal(toast.value.title, '알림')
  resumeToast()
  mock.timers.tick(1999)
  assert.equal(toast.value.title, '알림')
  mock.timers.tick(1)
  assert.equal(toast.value, null)
})

test('관심 공고 저장 토스트의 문구와 링크', () => {
  const saved = scrapToast({ isSaved: true, scheduleAdded: false })
  assert.equal(saved.closeLabel, '관심 공고 알림 닫기')
  assert.equal(saved.action, undefined)
  const undo = () => {}
  assert.deepEqual(scrapToast({ isSaved: true, scheduleAdded: false, undo }).action, {
    label: '실행 취소',
    onClick: undo,
    isUndo: true,
  })
  assert.equal(saved.title, '관심 공고에 저장했어요')
  assert.deepEqual(saved.link, { label: '관심 공고 보기 →', to: { name: 'ScrapList' } })
  assert.equal(saved.description, undefined)
  assert.equal(saved.descriptionLink, undefined)

  const scheduled = scrapToast({ isSaved: true, scheduleAdded: true })
  assert.equal(scheduled.description, '마감일을 내 일정에 추가했어요')
  assert.deepEqual(scheduled.descriptionLink, { label: '일정 보기', to: { name: 'Schedules' } })

  assert.deepEqual(scrapToast({ isSaved: false, scheduleAdded: false }), {
    title: '관심 공고에서 뺐어요',
    closeLabel: '관심 공고 알림 닫기',
  })
})

test('띄운 쪽은 자기 안내만 닫는다', () => {
  const { toast, showToast, hideToast } = useToast()
  const first = showToast({ title: '처음' })
  const second = showToast({ title: '다음' })
  first()
  assert.equal(toast.value.title, '다음')
  second()
  assert.equal(toast.value, null)
  hideToast()
})

test('토스트 모양은 하나다: 어두운 알약이고 빨간 테두리·빛·남은 시간 막대가 없다', () => {
  const view = read('../src/features/notification/components/NotificationToast.vue')
  assert.match(view, /rounded-dialog bg-ink [^']*text-sm text-white shadow-toast/)
  assert.doesNotMatch(view, /danger|animate-toast-glow|animate-timer-shrink|animate-bell/)
  assert.equal(exists('../src/components/posting/ScrapSavedToast.vue'), false)
  assert.equal(exists('../src/components/common/BaseSnackbar.vue'), false)
  assert.equal(exists('../src/features/notification/components/NotificationAlertBody.vue'), false)
})
