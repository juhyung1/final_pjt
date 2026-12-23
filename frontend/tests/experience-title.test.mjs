import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  EXPERIENCE_TASK_MAX,
  experienceTitle,
  experienceTitleInput,
} from '../src/utils/experienceTitle.ts'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('제목이 있으면 제목을, 없으면 한 일 첫 줄을 쓴다', () => {
  assert.equal(
    experienceTitle({ title: ' 로그인 API 구현 ', task: '긴 설명\n둘째 줄' }),
    '로그인 API 구현',
  )
  assert.equal(experienceTitle({ title: '', task: '긴 설명\n둘째 줄' }), '긴 설명')
  assert.equal(experienceTitle({ task: '한 줄만' }), '한 줄만')
  assert.equal(experienceTitle({ title: null, task: '  앞뒤 공백  ' }), '앞뒤 공백')
})

test('제목 칸에 넣는 글은 보이는 제목과 같고 100자에서 자른다', () => {
  assert.equal(experienceTitleInput({ title: ' 제목 ', task: '한 일' }), '제목')
  assert.equal(experienceTitleInput({ title: '', task: '첫 줄\n둘째 줄' }), '첫 줄')
  assert.equal(experienceTitleInput({ task: '가'.repeat(150) }), '가'.repeat(100))
})

test('제목은 새 기록에서만 필수이고, 수정 화면은 빈 제목을 보이는 이름으로 채운다', () => {
  // api/experiences.ts 와 composable 은 http 를 불러서 node 테스트로 직접 부를 수 없어 글자로 확인한다
  assert.match(
    read('api/experiences.ts'),
    /if \(isTitleRequired && !title\) \{\s*errors\.push\(\{ field: 'title'/,
  )
  const form = read('features/experience/composables/useExperienceForm.ts')
  assert.equal(
    form.match(/validateExperience\((?:buildPayload\(\)|payload), !isEdit\.value\)/g)?.length,
    3,
  )
  assert.match(form, /form\.title = experienceTitleInput\(record\)/)
  assert.match(form, /title: isEdit\.value \? experienceTitleInput\(form\) : form\.title\.trim\(\)/)
  assert.match(read('views/record/ExperienceFormView.vue'), /:is-title-required="!isEdit"/)
})

test('진행 기록의 두 목록은 한 일이 아니라 제목을 보인다', () => {
  assert.match(
    read('features/progress/components/DayExperiences.vue'),
    /\{\{ experienceTitle\(item\) \}\}/,
  )
  assert.match(
    read('features/progress/components/WishRanking.vue'),
    /\{\{ experienceTitle\(experience\) \}\}/,
  )
})

test('한 일은 서버와 같이 5,000자까지다', () => {
  assert.equal(EXPERIENCE_TASK_MAX, 5000)
  const service = readFileSync(
    new URL(
      '../../backend/src/main/java/com/ssafy/jobslab/domain/experience/ExperienceService.java',
      import.meta.url,
    ),
    'utf8',
  )
  assert.match(service, /MAX_TASK = 5000;/)
  assert.match(read('api/experiences.ts'), /EXPERIENCE_TASK_MAX/)
})
