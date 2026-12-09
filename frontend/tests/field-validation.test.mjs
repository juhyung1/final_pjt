import assert from 'node:assert/strict'
import test from 'node:test'
import { applyBlurError, changedFields, refreshShownErrors } from '../src/utils/fieldValidation.ts'

test('applyBlurError: 벗어난 칸의 오류만 반영하고 다른 칸은 그대로 둔다', () => {
  const next = applyBlurError(
    { body: '본문을 적어 주세요.' },
    { title: '제목을 적어 주세요.', body: '본문을 적어 주세요.' },
    'title',
  )
  assert.deepEqual(next, { body: '본문을 적어 주세요.', title: '제목을 적어 주세요.' })
})

test('applyBlurError: 이미 고쳐진 칸이면 오류를 지운다', () => {
  assert.deepEqual(applyBlurError({ title: '제목을 적어 주세요.' }, {}, 'title'), { title: '' })
})

test('applyBlurError: 바뀐 게 없으면 같은 객체를 돌려준다', () => {
  const current = { title: '' }
  assert.equal(applyBlurError(current, {}, 'title'), current)
})

test('refreshShownErrors: 오류가 보이는 칸만 다시 검사한다(고치면 즉시 사라짐)', () => {
  const current = { title: '제목을 적어 주세요.', body: undefined }
  const next = refreshShownErrors(current, { body: '본문을 적어 주세요.' }, ['title', 'body'])
  assert.deepEqual(next, { title: '', body: undefined })
})

test('refreshShownErrors: 오류가 없던 칸에는 타이핑 중 새 오류를 띄우지 않는다', () => {
  const current = {}
  assert.equal(refreshShownErrors(current, { title: '너무 길어요' }, ['title']), current)
})

test('refreshShownErrors: 서버 오류도 그 칸을 고치면 사라진다', () => {
  assert.deepEqual(refreshShownErrors({ loginId: '이미 사용 중' }, {}, ['loginId']), {
    loginId: '',
  })
})

test('changedFields: 값이 달라진 칸 이름만 돌려준다', () => {
  assert.deepEqual(changedFields({ a: '1', b: [1], c: 'x' }, { a: '2', b: [1], c: 'x' }), ['a'])
  assert.deepEqual(changedFields({ b: [1] }, { b: [1, 2] }), ['b'])
})
