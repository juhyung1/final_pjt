import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  EXPERIENCE_TASK_MAX,
  experienceFromExperimentLink,
  experimentToExperienceDraft,
  experimentDoneDate,
  parseFromExperiment,
} from '../src/utils/experimentToExperience.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const experiment = {
  task: '공개 데이터로 차트 두 개 그리기',
  jobRoleId: 3,
  retrospective: {
    actual: '막대와 선으로 그렸어요.',
    outputLink: 'https://example.com/charts',
    outputLinks: ['https://example.com/charts'],
    difficulty: '축 눈금 맞추기',
    retryIntent: 4,
    createdAt: null,
  },
}

test('parseFromExperiment 는 양의 정수 문자열만 받는다', () => {
  assert.equal(parseFromExperiment('12'), 12)
  assert.equal(parseFromExperiment(['7', '9']), 7)
  for (const bad of [undefined, null, '', '0', '-3', '1.5', 'abc', '12abc', '9'.repeat(30), 5]) {
    assert.equal(parseFromExperiment(bad), null)
  }
})

test('이 실험을 경험으로 기록하기 링크는 fromExperiment 하나만 싣는다', () => {
  assert.deepEqual(experienceFromExperimentLink(5), {
    name: 'ExperienceNew',
    query: { fromExperiment: '5' },
  })
})

test('실험 + 회고는 한 일 초안과 직무, 결과물 링크가 된다', () => {
  const draft = experimentToExperienceDraft(experiment)
  assert.equal(
    draft.task,
    '실험: 공개 데이터로 차트 두 개 그리기\n한 일: 막대와 선으로 그렸어요.\n어려웠던 점: 축 눈금 맞추기',
  )
  assert.equal(draft.title, '공개 데이터로 차트 두 개 그리기')
  assert.equal(draft.outputLink, 'https://example.com/charts')
  assert.equal(draft.jobRoleId, 3)
})

test('회고나 직무가 없으면 실험 이름만 채운다', () => {
  const draft = experimentToExperienceDraft({ task: '  로그인 테스트  ', jobRoleId: null, retrospective: null })
  assert.deepEqual(draft, {
    title: '로그인 테스트',
    task: '실험: 로그인 테스트',
    outputLink: '',
    doneDate: '',
    jobRoleId: null,
  })
})

test('회고의 빈 칸·http 가 아닌 링크는 건너뛴다', () => {
  const draft = experimentToExperienceDraft({
    ...experiment,
    retrospective: {
      ...experiment.retrospective,
      difficulty: '   ',
      outputLink: 'javascript:alert(1)',
      outputLinks: ['javascript:alert(1)', 'ftp://x.test/a', 'https://ok.test/a'],
    },
  })
  assert.doesNotMatch(draft.task, /어려웠던 점/)
  assert.equal(draft.outputLink, 'https://ok.test/a')
})

test('긴 회고는 한 일 제한에서 자르고 실험 이름은 남긴다', () => {
  const draft = experimentToExperienceDraft({
    ...experiment,
    retrospective: { ...experiment.retrospective, actual: '가'.repeat(5000) },
  })
  assert.ok(draft.task.length <= EXPERIENCE_TASK_MAX)
  assert.ok(draft.task.startsWith('실험: 공개 데이터로 차트 두 개 그리기\n'))
})

test('2048자를 넘는 결과물 링크는 채우지 않는다', () => {
  const link = `https://example.com/${'a'.repeat(2100)}`
  const draft = experimentToExperienceDraft({
    ...experiment,
    retrospective: { ...experiment.retrospective, outputLink: link, outputLinks: [link] },
  })
  assert.equal(draft.outputLink, '')
})

// --- 소스 가드: 처음 한 번만 채운다 ---
test('작성 폼은 실험 이름을 제목에 채우고 복원한 임시저장·입력을 덮어쓰지 않는다', () => {
  const form = read('../src/features/experience/composables/useExperienceForm.ts')
  const start = form.indexOf('async function prefillFromExperiment')
  const body = form.slice(start, form.indexOf('async function init()'))
  assert.match(body, /form\.title = experienceTitleInput\(filled\)/)
  assert.match(body, /draft\.restored\.value \|\| serialize\(\) !== snapshot\.value/)
  assert.match(body, /form\.task = filled\.task/)
})

test('비교·회고 화면의 버튼과 안내 문구', () => {
  const button = read('../src/components/experiment/RecordAsExperience.vue')
  assert.match(button, /이 실험을 경험으로 기록하기/)
  assert.match(button, /실험한 내용을 경험으로 기록해야 분석에 반영돼요/)
  assert.match(read('../src/views/record/ExperimentRetroView.vue'), /<RecordAsExperience/)
  const compare = read('../src/views/record/ExperimentCompareView.vue')
  assert.match(compare, /<RecordAsExperience/)
  assert.match(compare, /새 기록 반영해 다시 비교/)
})

test('역량 태그 영역에는 실험의 직무를 이인지의 jobRoleId 속성으로 넘긴다', () => {
  const editor = read('../src/features/experience/components/CompetencyTagEditor.vue')
  assert.match(editor, /jobRoleId\?: number \| string \| null/)
  assert.doesNotMatch(editor, /jobId/)
  assert.match(read('../src/views/record/ExperienceFormView.vue'), /:job-role-id="experimentJobId"/)
})

test('회고 후 분석 다시 만들기 API 와 mock 이 같은 경로를 쓴다', () => {
  assert.match(read('../src/api/experiments.ts'), /\/experiments\/\$\{id\}\/after-snapshot/)
  const mock = read('../src/api/mock/experiments.js')
  assert.match(mock, /after-snapshot/)
  // 서버(#453)와 같은 코드: 완료 전 409 EXPERIMENT_NOT_COMPLETED, 없으면 404 EXPERIMENT_NOT_FOUND
  assert.match(mock, /status !== 'COMPLETED'[\s\S]{0,80}error\(409, 'EXPERIMENT_NOT_COMPLETED'/)
  assert.doesNotMatch(mock, /afterMatch[\s\S]{0,900}INVALID_STATUS_TRANSITION/)
  assert.match(mock, /EXPERIMENT_NOT_FOUND/)
})

test('다시 만들기는 실험 응답을 돌려주고, 이미 최신이면 같은 분석 id 를 그대로 둔다', () => {
  const api = read('../src/api/experiments.ts')
  assert.match(api, /rebuildAfterSnapshot\(id: number \| string\): Promise<Experiment>/)
  const mock = read('../src/api/mock/experiments.js')
  assert.match(mock, /isCurrentBuilt\(current\)/)
  assert.match(mock, /data: view\(experiment\)/)
  assert.doesNotMatch(mock, /병합 전|추정/)
})

test('화면을 떠나면 늦게 끝난 다시 만들기가 전후 비교로 끌고 가지 않는다', () => {
  const src = read('../src/features/experience/composables/useExperimentReturn.ts')
  assert.match(src, /onBeforeUnmount\(\(\) => \{\s*cancelled = true/)
  assert.match(src, /await rebuild\(id\)\s*if \(cancelled\) return\s*await router\.replace/)
})

test('다시 만든 분석도 분석 이력 mock 에 나온다', () => {
  assert.match(read('../src/api/mock/compare.js'), /export function builtSnapshots\(\)/)
  assert.match(read('../src/api/mock/analyses.js'), /\.\.\.builtSnapshots\(\)\.map/)
})

test('체크아웃 칸은 직무 목록을 읽는 동안에도 미리 고른 직무를 비우지 않고, 읽기에 실패하면 보이지 않는 값을 비운다', () => {
  const options = read('../src/features/experience/composables/useJobRoleOptions.ts')
  assert.match(options, /rolesLoading\.value = true[\s\S]*?finally \{\s*rolesLoading\.value = false/)
  // 미리 고른 직무는 새 기록(실험에서 온 기록)에만 있고, 실패해서 목록에 안 보이면 비운다
  const record = read('../src/features/experience/composables/useNewRecordCheckin.ts')
  assert.match(record, /rolesError\.value === '' \|\| typeof id !== 'number'\) return false/)
  assert.match(record, /if \(isHidden\) values\.jobRole = ''/)
  // 사용자가 이미 고른 값은 덮어쓰지 않는다
  assert.match(record, /jobRoleId !== null && values\.jobRole === ''\) values\.jobRole = jobRoleId/)
  const fields = read('../src/features/experience/components/ExperienceCheckinFields.vue')
  assert.match(
    fields,
    /v-if="rolesLoading && !roles\.length && typeof values\.jobRole === 'number'"\s+:value="values\.jobRole"/,
  )
  // 선택 칸의 값 타입이 직무 id(숫자)와 같아서 목록이 오면 그 직무가 골라진다
  assert.match(fields, /<option v-for="role in roles" :key="role\.id" :value="role\.id">/)
})

test('체크아웃 저장 중에는 X·Esc 로 닫히지 않고, 작성 화면은 체크아웃을 저장한 뒤에 다시 만든다', () => {
  const modal = read('../src/features/experience/components/CheckinModal.vue')
  // 닫으려는 값(false)은 저장 중이면 버리고, 모달은 v-model 대신 이 함수를 거친다
  assert.match(modal, /function onModalUpdate\(value: boolean\) \{\s*if \(!value && saving\.value\) return\s*open\.value = value/)
  assert.match(modal, /:model-value="open"[\s\S]{0,120}@update:model-value="onModalUpdate"/)
  assert.doesNotMatch(modal, /<BaseModal v-model="open"/)
  assert.match(modal, /:busy="saving"/)
  // 다시 만들기는 경험과 체크아웃 저장이 끝난 뒤에만 시작한다
  const form = read('../src/features/experience/composables/useExperienceForm.ts')
  assert.match(
    form,
    /const isSaved = await checkout\.saveCheckin\([\s\S]*?if \(isSaved\) await checkout\.leaveAfterSave\(id, experimentId\)/,
  )
  const record = read('../src/features/experience/composables/useNewRecordCheckin.ts')
  assert.match(record, /if \(experimentId !== null\) await experimentReturn\.finish\(experimentId\)/)
  // 상세 화면에는 더 이상 다시 만들기가 없다
  assert.doesNotMatch(read('../src/views/record/ExperienceDetailView.vue'), /useExperimentReturn|fromExperiment/)
})

test('다시 만들기가 실패했으면 비교 결과가 없거나 불러오지 못했어도 "새 기록 반영해 다시 비교"가 보인다', () => {
  const view = read('../src/views/record/ExperimentCompareView.vue')
  const button = view.indexOf('v-if="canRecompare"')
  assert.ok(button > 0)
  // 안내와 버튼은 헤더 바로 아래, 상태별 분기(비교 불가·불러오는 중·오류·결과 없음·결과) 앞에 있다
  assert.ok(view.indexOf('<CompareHeader') < button)
  for (const branch of ['<CompareBlocked', '<BaseSkeletonList v-else-if="loading && !compare"', '<LoadError', '<BaseEmpty v-else-if="compare && !role"', '<template v-else-if="compare && role">']) {
    assert.ok(button < view.indexOf(branch), `${branch} 앞에 있어야 한다`)
  }
  // 결과가 있는 분기 안에는 같은 버튼이 다시 없다(두 번 보이지 않는다)
  assert.equal(view.split('새 기록 반영해 다시 비교').length - 1, 1)
  // 실패해서 돌아왔다는 사실만으로 보인다. 비교 결과(compare)에 기대지 않는다
  const src = read('../src/features/experiment/composables/useExperimentCompare.ts')
  assert.match(src, /canRecompare = computed\(\s*\(\) => rebuildFailed\.value \|\| compare\.value\?\.after\?\.status === 'STALE'/)
  // 누르면 다시 만든 뒤 비교를 새로 읽는다(결과가 없었거나 읽기에 실패했어도 다시 읽는다)
  assert.match(src, /async function recompare\(\) \{\s*const ok = await afterRebuild\.rebuild\(id\.value\)\s*if \(ok\) rebuildFailed\.value = false\s*await load\(\)/)
})

test('다시 만들기 실패 + 비교 결과 없음, 다시 만들기 실패 + 비교 읽기 오류 모두 같은 버튼을 쓴다', () => {
  const view = read('../src/views/record/ExperimentCompareView.vue')
  // 결과 없음: 후 분석 id 가 없어 비교를 건너뛰는 경우(CompareBlocked)와 직무 정보가 없는 경우(BaseEmpty)
  const blocked = view.indexOf('<CompareBlocked')
  const empty = view.indexOf('<BaseEmpty')
  // 읽기 오류: 비교 오류 분기(LoadError)
  const loadError = view.indexOf('<LoadError')
  const notice = view.indexOf('v-if="canRecompare"')
  assert.ok(notice < blocked && notice < empty && notice < loadError)
  // 비교 읽기 오류는 error 에 담기고, 버튼은 error 에도 기대지 않는다
  const notWrapped = view.slice(notice - 40, notice + 40)
  assert.doesNotMatch(notWrapped, /error|compare &&/)
})

test('경험 날짜는 오늘이 아니라 실험을 끝낸(회고를 저장한) 날로 채운다', () => {
  const today = new Date(2026, 11, 12, 10, 0, 0)
  assert.equal(experimentDoneDate('2026-12-11T09:30:00', today), '2026-12-11')
  assert.equal(experimentDoneDate('2026-12-12T01:00:00', today), '2026-12-12')
  const draft = experimentToExperienceDraft({
    ...experiment,
    retrospective: { ...experiment.retrospective, createdAt: '2020-01-02T09:30:00' },
  })
  assert.equal(draft.doneDate, '2020-01-02')
})

test('끝낸 날을 모르거나 미래이면 날짜를 비워 오늘로 남긴다', () => {
  const today = new Date(2026, 11, 12, 10, 0, 0)
  for (const bad of [null, undefined, '', '날짜아님', '2026-12-20T00:00:00']) {
    assert.equal(experimentDoneDate(bad, today), '')
  }
  assert.equal(experimentToExperienceDraft(experiment).doneDate, '')
})

test('작성 화면은 끝낸 날이 있을 때만 날짜 칸을 채우고, 비교 화면은 "후"가 다시 만들어진다고 알린다', () => {
  const form = read('../src/features/experience/composables/useExperienceForm.ts')
  assert.match(form, /if \(filled\.doneDate\) form\.doneDate = filled\.doneDate/)
  const compare = read('../src/views/record/ExperimentCompareView.vue')
  assert.match(compare, /이 비교의 "후"는 지금 저장된 후 분석/)
  assert.doesNotMatch(compare, /끝낸 시점|바뀌지 않아요|고정/) // 후 분석은 경험을 기록하거나 다시 비교하면 새로 만들어진다
  assert.match(compare, /후"도 새 분석으로 다시 만들어져요/)
  assert.match(compare, /:hint="COMPARE_RECORD_HINT"/)
  const quadrant = read('../src/components/experiment/CompareQuadrant.vue')
  assert.doesNotMatch(quadrant, /\(근거 부족\)/)
  assert.match(quadrant, /: info\.label,/)
  const chart = read('../src/components/analysis/QuadrantChart.vue')
  // 점 자리는 칸 제목 높이만큼 들이고, 아래 두 칸은 제목을 아래쪽에 둔다(점과 제목이 겹치지 않게).
  assert.match(chart, /absolute inset-x-5 inset-y-18 sm:inset-y-10/)
  assert.equal(chart.match(/class: 'flex items-end /g)?.length, 2)
})
