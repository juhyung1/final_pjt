import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  checkinValuesFrom,
  emptyCheckinValues,
  restoreCheckinValues,
  splitCheckinFieldErrors,
  toCheckinPayload,
  validateCheckin,
} from '../src/utils/checkinRules.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const filled = { reason: 'ASSIGNED', retryIntent: 4, immersion: 3, jobRole: 2, difficulty: '' }

test('새 체크아웃은 미리 골라 둔 값이 없고 필수 네 칸을 모두 검사한다', () => {
  const empty = emptyCheckinValues()
  assert.deepEqual(empty, {
    reason: null,
    retryIntent: null,
    immersion: null,
    jobRole: '',
    difficulty: '',
  })
  assert.deepEqual(Object.keys(validateCheckin(empty)), [
    'reason',
    'retryIntent',
    'immersion',
    'jobRoleId',
  ])
  for (const [key, missing] of [
    ['reason', { reason: null }],
    ['retryIntent', { retryIntent: null }],
    ['immersion', { immersion: null }],
    ['jobRoleId', { jobRole: '' }],
  ]) {
    assert.deepEqual(Object.keys(validateCheckin({ ...filled, ...missing })), [key])
  }
  // 어려웠던 이유는 선택이고, "아직 모르겠어요"는 직무를 고른 것으로 본다
  assert.deepEqual(validateCheckin({ ...filled, jobRole: 'none' }), {})
})

test('"아직 모르겠어요"는 jobRoleId null 로 보내고, 고른 직무는 그 id 로 보낸다', () => {
  assert.equal(toCheckinPayload({ ...filled, jobRole: 'none' }, 7, '2026-12-22').jobRoleId, null)
  assert.deepEqual(toCheckinPayload({ ...filled, difficulty: '  ' }, 7, '2026-12-22'), {
    experienceId: 7,
    doneDate: '2026-12-22',
    reason: 'ASSIGNED',
    jobRoleId: 2,
    immersion: 3,
    retryIntent: 4,
    difficulty: null,
  })
})

test('직무가 없는 옛 체크아웃은 "아직 모르겠어요"로, 빠진 점수는 안 고른 채로 보여 준다', () => {
  const values = checkinValuesFrom({
    id: 1,
    reason: 'VOLUNTARY',
    jobRoleId: null,
    immersion: null,
    retryIntent: 5,
    difficulty: null,
    doneDate: '2026-11-01',
  })
  assert.deepEqual(values, {
    reason: 'VOLUNTARY',
    retryIntent: 5,
    immersion: null,
    jobRole: 'none',
    difficulty: '',
  })
})

test('체크아웃 칸이 없는 옛 임시저장도 빈 값으로 불러온다', () => {
  assert.deepEqual(restoreCheckinValues(undefined), emptyCheckinValues())
  assert.equal(restoreCheckinValues({ jobRole: 'none' }).jobRole, 'none')
  assert.equal(restoreCheckinValues({ jobRole: 'none' }).reason, null)
})

test('서버의 칸별 오류는 그 칸에, 화면에 칸이 없는 오류는 따로 모은다', () => {
  const { errors, loose } = splitCheckinFieldErrors([
    { field: 'jobRoleId', reason: '직무를 확인해 주세요.' },
    { field: 'doneDate', reason: '날짜를 확인해 주세요.' },
  ])
  assert.deepEqual(errors, { jobRoleId: '직무를 확인해 주세요.' })
  assert.deepEqual(loose, ['doneDate: 날짜를 확인해 주세요.'])
})

test('나중에 더하는 체크아웃은 오늘(서울) 날짜, 고칠 때는 원래 날짜로 저장한다', () => {
  const modalForm = read('../src/features/experience/composables/useCheckinForm.ts')
  assert.match(modalForm, /checkin\?\.doneDate \?\? seoulToday\(\)/)
  const modal = read('../src/features/experience/components/CheckinModal.vue')
  assert.match(modal, /오늘 날짜로 저장돼요/)
  assert.doesNotMatch(read('../src/views/record/ExperienceDetailView.vue'), /:done-date/)
})

test('새 기록은 경험 → 체크아웃 순서로 저장하고, 다시 저장할 때 경험을 새로 만들지 않는다', () => {
  const form = read('../src/features/experience/composables/useExperienceForm.ts')
  const start = form.indexOf('async function saveNewRecord')
  const body = form.slice(start, form.indexOf('function goBack'))
  const order = [
    'saveExperience(payload)',
    'draft.markSubmitted()',
    'saveCheckin(',
    'leaveAfterSave(',
  ]
  const positions = order.map((word) => body.indexOf(word))
  assert.ok(positions.every((at) => at >= 0))
  assert.deepEqual(
    [...positions].sort((a, b) => a - b),
    positions,
  )
  // 체크아웃의 날짜는 경험 시작일이다
  assert.match(body, /saveCheckin\(values, id, payload\.doneDate\)/)
  // 저장 뒤 자동으로 창을 여는 쿼리를 붙이지 않는다
  assert.doesNotMatch(form, /checkin: 'new'/)
  const record = read('../src/features/experience/composables/useNewRecordCheckin.ts')
  assert.match(record, /if \(id === null\) id = \(await createExperience\(payload\)\)\.id/)
  assert.match(
    record,
    /else if \(serialized !== savedPayload\) await updateExperience\(id, payload\)/,
  )
  assert.match(record, /기록은 저장했어요\. 체크아웃을 저장하지 못했어요\. 다시 저장해 주세요\./)
})

test('체크아웃 칸은 새 기록에만 있고 임시저장에 들어간다', () => {
  const view = read('../src/views/record/ExperienceFormView.vue')
  assert.match(view, /<ExperienceCheckoutSection v-if="!isEdit" :checkout="checkout" \/>/)
  const form = read('../src/features/experience/composables/useExperienceForm.ts')
  assert.match(form, /checkin: isEdit\.value \? undefined : \{ \.\.\.checkout\.values \}/)
  assert.match(form, /checkout\.restore\(checkin\)/)
})
