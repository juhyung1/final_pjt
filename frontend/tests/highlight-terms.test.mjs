import assert from 'node:assert/strict'
import test from 'node:test'
import { requirementTerms, splitByTerms } from '../src/utils/highlightTerms.ts'

const strongs = (pieces) => pieces.filter((p) => p.strong).map((p) => p.text)
const joined = (pieces) => pieces.map((p) => p.text).join('')

test('조각을 이어 붙이면 원문과 같다(공백·줄바꿈 포함)', () => {
  const text = '  Java 와 Spring\n\n  경험이 있고 <b>Kafka</b>도 써 봤다.  \t'
  const pieces = splitByTerms(text, ['Java', 'Spring', 'Kafka'])
  assert.equal(joined(pieces), text)
  assert.deepEqual(strongs(pieces), ['Java', 'Spring', 'Kafka'])
})

test('Java 는 JavaScript 안에서 굵어지지 않고 Java 단독·한글 조사 앞에서는 굵어진다', () => {
  assert.deepEqual(strongs(splitByTerms('JavaScript 와 TypeScript', ['Java'])), [])
  assert.deepEqual(strongs(splitByTerms('Java를 쓴다. (Java) java8', ['Java'])), ['Java', 'Java'])
  assert.deepEqual(strongs(splitByTerms('Core Java', ['Java'])), ['Java'])
})

test('영문·숫자 이름은 대소문자를 무시하고 원문 글자를 그대로 둔다', () => {
  const pieces = splitByTerms('JAVA 와 java 와 Java', ['java'])
  assert.deepEqual(strongs(pieces), ['JAVA', 'java', 'Java'])
})

test('겹치면 긴 이름만 굵게 한다', () => {
  const pieces = splitByTerms('Spring Boot 와 Spring', ['Spring', 'Spring Boot'])
  assert.deepEqual(strongs(pieces), ['Spring Boot', 'Spring'])
  assert.equal(pieces.length, 3)
})

test('C++ · .NET · Node.js 같은 특수문자 이름을 안전하게 찾는다', () => {
  const text = 'C++ 과 .NET, Node.js 를 쓰고 Nodexjs 는 아니다. C++17'
  const pieces = splitByTerms(text, ['C++', '.NET', 'Node.js'])
  assert.equal(joined(pieces), text)
  assert.deepEqual(strongs(pieces), ['C++', '.NET', 'Node.js', 'C++'])
  assert.doesNotThrow(() => splitByTerms('a', ['(', '[a', '*+', '\\d', '$^']))
})

test('한글 이름과 조사', () => {
  const pieces = splitByTerms('협업을 잘하고 프로젝트 협업 경험이 많다', ['협업'])
  assert.deepEqual(strongs(pieces), ['협업', '협업'])
})

test('빈 이름·공백·1글자 이름은 무시하고 중복은 한 번만 쓴다', () => {
  const text = 'C 와 가 와 Go 언어'
  assert.deepEqual(splitByTerms(text, ['', '  ', 'C', '가']), [{ text, strong: false }])
  assert.deepEqual(strongs(splitByTerms(text, ['Go', 'go', ' Go '])), ['Go'])
})

test('firstOnly 는 같은 이름의 첫 번째만 굵게 하고 글은 그대로다', () => {
  const text = 'Java 로 만들고 java 도 쓰고 Spring 도 쓰고 Java 로 끝낸다'
  const pieces = splitByTerms(text, ['Java', 'Spring'], { firstOnly: true })
  assert.deepEqual(strongs(pieces), ['Java', 'Spring'])
  assert.equal(joined(pieces), text)
  assert.deepEqual(strongs(splitByTerms(text, ['Java', 'Spring'])), ['Java', 'java', 'Spring', 'Java'])
})

test('이름 목록이 비었으면 한 조각(strong=false)', () => {
  assert.deepEqual(splitByTerms('아무 글', []), [{ text: '아무 글', strong: false }])
  assert.deepEqual(splitByTerms('', ['Java']), [])
})

test('이름이 수십 개여도 빠르다', () => {
  const terms = Array.from({ length: 80 }, (_, i) => `Skill${i}x`)
  const text = `${'Skill7x 와 Skill79x 를 쓴다. '.repeat(500)}`
  const started = Date.now()
  const pieces = splitByTerms(text, terms)
  assert.ok(Date.now() - started < 500)
  assert.equal(joined(pieces), text)
})

test('requirementTerms 는 이름·기술명·역량명을 모으고 빈 값은 건너뛴다', () => {
  assert.deepEqual(
    requirementTerms([
      { name: 'Java', skillName: 'Java', competencyName: '백엔드 개발' },
      { name: '', competencyName: null },
      { name: 'Kafka' },
    ]),
    ['Java', 'Java', '백엔드 개발', 'Kafka'],
  )
})
