import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  collectRetroLinks,
  mapRetroLinkErrors,
  parseRetroLinks,
  savedRetroLinks,
} from '../src/api/retroLinkRules.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('보낼 링크는 첫 칸과 추가 칸을 순서대로 모으고 공백·빈 칸을 버린다', () => {
  assert.deepEqual(
    collectRetroLinks({
      outputLink: ' https://a.test ',
      extraLinks: ['', 'https://b.test', '   ', 'https://c.test'],
    }),
    ['https://a.test', 'https://b.test', 'https://c.test'],
  )
  assert.deepEqual(collectRetroLinks({ outputLink: '', extraLinks: ['https://b.test'] }), [
    'https://b.test',
  ])
  assert.deepEqual(collectRetroLinks({}), [])
})

test('서버 규칙(mock): outputLinks 가 이기고 trim·빈 항목 제거, 빈 배열도 이긴다', () => {
  assert.deepEqual(
    parseRetroLinks({
      outputLinks: [' https://a.test ', '', 'http://b.test', '   '],
      outputLink: '옛 값은 보지 않는다',
    }),
    { links: ['https://a.test', 'http://b.test'], errors: [] },
  )
  assert.deepEqual(parseRetroLinks({ outputLinks: [], outputLink: 'https://x.test' }), {
    links: [],
    errors: [],
  })
})

test('서버 규칙(mock): outputLinks 가 없으면 예전 outputLink 가 한 개짜리 목록이다', () => {
  assert.deepEqual(parseRetroLinks({ outputLink: ' https://old.test ' }), {
    links: ['https://old.test'],
    errors: [],
  })
  assert.deepEqual(parseRetroLinks({ outputLink: '   ' }), { links: [], errors: [] })
  assert.deepEqual(parseRetroLinks({ outputLink: null, outputLinks: null }), {
    links: [],
    errors: [],
  })
  const bad = parseRetroLinks({ outputLink: 'ftp://x' })
  assert.deepEqual(
    bad.errors.map((e) => e.field),
    ['outputLink'],
  )
})

test('서버 규칙(mock): 6개 이상은 outputLinks, 항목 오류는 outputLinks[i] (버린 뒤 순서)', () => {
  const six = Array.from({ length: 6 }, (_, i) => `https://${i}.test`)
  assert.deepEqual(parseRetroLinks({ outputLinks: six }).errors, [
    { field: 'outputLinks', reason: '결과물 링크는 최대 5개까지 적을 수 있어요.' },
  ])
  // 빈 항목이 섞여 실제로는 5개면 통과한다
  assert.equal(parseRetroLinks({ outputLinks: ['', ...six.slice(0, 5)] }).errors.length, 0)

  const format = parseRetroLinks({ outputLinks: ['https://ok.test', '', 'ftp://bad'] })
  assert.deepEqual(format.errors, [
    { field: 'outputLinks[1]', reason: 'http:// 또는 https:// 로 시작하는 주소를 적어 주세요.' },
  ])
  const long = parseRetroLinks({ outputLinks: [`https://ok.test/${'a'.repeat(500)}`] })
  assert.deepEqual(
    long.errors.map((e) => e.field),
    ['outputLinks[0]'],
  )
  assert.equal(parseRetroLinks({ outputLinks: ['https://'] }).errors.length, 1)
  assert.equal(parseRetroLinks({ outputLinks: ['HTTPS://UP.test'] }).errors.length, 0)
})

test('서버의 outputLinks[i] 오류는 그 링크를 적은 칸으로 옮긴다', () => {
  const form = { outputLink: 'https://a.test', extraLinks: ['', 'ftp://bad', 'https://c.test'] }
  const mapped = mapRetroLinkErrors(
    [
      { field: 'outputLinks[1]', reason: '형식' },
      { field: 'outputLinks[0]', reason: '길이' },
      { field: 'outputLinks', reason: '최대 5개' },
      { field: 'actual', reason: '필수' },
    ],
    form,
  )
  // 빈 칸(extraLinks.0)은 서버에 가지 않았으므로 둘째 링크는 extraLinks.1 칸이다
  assert.deepEqual(
    mapped.map((e) => e.field),
    ['extraLinks.1', 'outputLink', 'outputLinks', 'actual'],
  )
  // 첫 칸을 비우고 추가 칸만 적은 경우: 0번째 링크는 첫 추가 칸이다
  assert.equal(
    mapRetroLinkErrors([{ field: 'outputLinks[0]', reason: 'x' }], {
      outputLink: '',
      extraLinks: ['ftp://bad'],
    })[0].field,
    'extraLinks.0',
  )
})

test('예전 회고(outputLink 만)는 한 개짜리 목록으로 읽고, 새 회고는 목록을 그대로 쓴다', () => {
  assert.deepEqual(savedRetroLinks({ outputLink: 'https://old.test' }), ['https://old.test'])
  assert.deepEqual(savedRetroLinks({ outputLink: 'https://old.test', outputLinks: [] }), [
    'https://old.test',
  ])
  assert.deepEqual(
    savedRetroLinks({
      outputLink: 'https://a.test',
      outputLinks: ['https://a.test', 'https://b.test'],
    }),
    ['https://a.test', 'https://b.test'],
  )
  assert.deepEqual(savedRetroLinks({ outputLink: null, outputLinks: null }), [])
})

test('saveRetrospective 는 적은 링크 전체를 outputLinks 로 항상 보내고 "서버가 무시한다"는 말이 없다', () => {
  const api = read('../src/api/experiments.ts')
  assert.match(api, /outputLinks: links,/)
  assert.match(api, /collectRetroLinks\(payload\)/)
  assert.doesNotMatch(api, /outputLinks 를 무시/)
  assert.doesNotMatch(api, /mock 이 저장한다/)
  assert.doesNotMatch(read('../src/types/experiment.ts'), /서버에는 없는 칸/)
  assert.doesNotMatch(read('../src/components/experiment/RetroLinkFields.vue'), /mock 만 저장/)
})

test('mock 회고 저장은 서버 규칙을 따른다: 400 VALIDATION_FAILED → 404 → 409, 같은 회고 재시도는 200', () => {
  const mock = read('../src/api/mock/experiments.js')
  assert.match(mock, /parseRetroLinks\(body\)/)
  assert.match(mock, /'VALIDATION_FAILED'/)
  assert.match(mock, /'EXPERIMENT_NOT_IN_PROGRESS'/)
  assert.doesNotMatch(mock, /실제 서버는 outputLinks 를 모른다/)
  const validation = mock.indexOf('validationFailed(errors)')
  const notFoundAt = mock.indexOf('if (!experiment) return notFound()', validation)
  const conflict = mock.indexOf("'EXPERIMENT_NOT_IN_PROGRESS'")
  assert.ok(validation > 0 && notFoundAt > validation && conflict > notFoundAt)
  assert.match(mock, /sameRetro\(saved, retro\)/)
  // 응답에는 outputLinks 가 항상 배열이고 outputLink 는 첫 링크다
  assert.match(mock, /outputLink: savedRetroLinks\(e\.retrospective\)\[0\] \?\? null/)
  assert.match(mock, /outputLinks: savedRetroLinks\(e\.retrospective\)/)
})

test('회고 저장 실패의 링크 오류는 칸으로 옮겨 보이고, 되살리기 비교는 링크 전체로 한다', () => {
  const retro = read('../src/features/experiment/composables/useExperimentRetro.ts')
  assert.match(retro, /mapRetroLinkErrors\(err\.fieldErrors, form\)/)
  assert.match(
    retro,
    /retro\.outputLinks\.join\('\\n'\) === collectRetroLinks\(form\)\.join\('\\n'\)/,
  )
})

test('회고 보기는 링크를 모두 보여 주고 예전 outputLink 만 있는 회고도 연다', () => {
  const panel = read('../src/components/experiment/ExperimentStatusPanel.vue')
  assert.match(panel, /retro\.value\?\.outputLinks \?\? \[\]/)
  assert.match(panel, /links: retroLinks\.value/)
  const api = read('../src/api/experiments.ts')
  assert.match(
    api,
    /outputLinks: r\.outputLinks\?\.length \? r\.outputLinks : r\.outputLink \? \[r\.outputLink\] : \[\]/,
  )
})

test('"+ 링크 추가"는 누르는 순간 칸에서 커서를 빼지 않아(mousedown 기본 동작 막음) 오류 문구 때문에 밀려 클릭이 빗나가지 않는다', () => {
  const fields = read('../src/components/experiment/RetroLinkFields.vue')
  const button =
    /<BaseTextButton\b[^>]*>\s*\+ 링크 추가\s*<\/BaseTextButton>/.exec(fields)?.[0] ?? ''
  assert.match(button, /@mousedown\.prevent/)
  assert.match(button, /@click="addLink"/)
  // 오류 문구는 그대로 칸 아래에 붙는다(칸마다 error 로 넘김)
  assert.match(fields, /:error="fieldErrors\.outputLink"/)
  assert.match(fields, /:error="fieldErrors\[`extraLinks\.\$\{index\}`\]"/)
  // 새 칸을 열면 그 칸으로 커서를 옮긴다. 최대 5개(첫 칸 + 추가 4칸) 한도는 그대로다
  assert.match(fields, /const MAX_LINKS = 5/)
  assert.match(fields, /if \(form\.value\.extraLinks\.length >= MAX_LINKS - 1\) return/)
  assert.match(fields, /await nextTick\(\)/)
  assert.match(fields, /\.focus\(\)/)
  assert.match(fields, /v-if="form\.extraLinks\.length < MAX_LINKS - 1"/)
})

test('추가 링크 칸은 첫 칸과 같은 폭이 되도록 flex-1 을 감싸는 div 에 둔다(BaseInput 은 class 를 안쪽 input 으로 넘긴다)', () => {
  // 원인: BaseInput 은 inheritAttrs: false 라 class 가 바깥 틀(BaseField)이 아니라 <input> 으로 간다
  assert.match(read('../src/components/common/BaseInput.vue'), /inheritAttrs: false/)
  const fields = read('../src/components/experiment/RetroLinkFields.vue')
  const row = /<div v-for="\(_, index\) in form\.extraLinks"[^>]*>([\s\S]*?)<BaseButton\b/.exec(
    fields,
  )
  const rowBody = row?.[1] ?? ''
  // 줄 안에서 BaseInput 은 `min-w-0 flex-1` 감싸는 div 의 자식이어야 하고, BaseInput 자신에는 class 를 주지 않는다
  assert.match(rowBody, /<div class="min-w-0 flex-1">\s*<BaseInput\b/)
  const input = /<BaseInput\b[^>]*>/.exec(rowBody)?.[0] ?? ''
  assert.doesNotMatch(input, /\bclass=/)
  // 삭제 버튼은 그대로 감싸는 div 밖(같은 줄)에 있다
  assert.match(
    fields,
    /<\/div>\s*<BaseButton variant="ghost" :disabled="disabled" @click="removeLink\(index\)"/,
  )
})
