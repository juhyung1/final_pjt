// 관심 저장이 만드는 마감 일정 제목(mock). 서버 ScrapDeadlineTitleTest 와 같은 표로 두 규칙이 같은지 본다.
import assert from 'node:assert/strict'
import test from 'node:test'
import { scrapDeadlineTitle } from '../src/api/mock/scrapDeadlineTitle.js'

const CASES = [
  ['회사', '백엔드 공고', '회사 백엔드 공고 마감'],
  [
    '한국저작권보호원',
    '한국저작권보호원 2027년 기간제 채용 공고',
    '한국저작권보호원 2027년 기간제 채용 공고 마감',
  ],
  [
    '한국조폐공사',
    '2027년도 제1차 한국조폐공사 화폐본부 채용공고',
    '2027년도 제1차 한국조폐공사 화폐본부 채용공고 마감',
  ],
  [
    '한국수자원공사',
    '[한국수자원공사] 경남서부권지사 채용 공고',
    '[한국수자원공사] 경남서부권지사 채용 공고 마감',
  ],
  ['한전KDN', '한전KDN(주) 제천지사 모집공고', '한전KDN(주) 제천지사 모집공고 마감'],
  [
    '(재)우체국금융개발원',
    '우체국금융개발원 2027년 1차 공개채용',
    '우체국금융개발원 2027년 1차 공개채용 마감',
  ],
  [
    '재단법인 한국장기조직기증원',
    '(재)한국장기조직기증원 제5차 공개채용',
    '(재)한국장기조직기증원 제5차 공개채용 마감',
  ],
  ['㈜파인워크', '파인워크 백엔드 인턴', '파인워크 백엔드 인턴 마감'],
  ['Fitroute', 'FITROUTE 프론트엔드', 'FITROUTE 프론트엔드 마감'],
  ['토스', '토스뱅크 제휴 서버 개발자', '토스 토스뱅크 제휴 서버 개발자 마감'],
  ['KT', 'KTX 정비 시스템 운영', 'KT KTX 정비 시스템 운영 마감'],
  ['(주)', '신입 공채', '(주) 신입 공채 마감'],
  ['A+B(테스트)', 'A+B(테스트) 채용', 'A+B(테스트) 채용 마감'],
]

for (const [company, title, expected] of CASES) {
  test(`마감 일정 제목: ${company} / ${title}`, () => {
    assert.equal(scrapDeadlineTitle(company, title), expected)
  })
}

test('마감 일정 제목은 회사를 붙이든 안 붙이든 100자 안이다', () => {
  assert.equal(scrapDeadlineTitle('회사', '가'.repeat(200)).length, 98)
  assert.equal(scrapDeadlineTitle('회사', '회사 ' + '가'.repeat(200)).length, 98)
})
