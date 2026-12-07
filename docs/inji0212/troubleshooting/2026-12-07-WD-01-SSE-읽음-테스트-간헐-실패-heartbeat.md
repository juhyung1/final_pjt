# SSE 읽음 테스트 간헐 실패: 원인은 커밋 뒤 전송 순서가 아니라 heartbeat 주석

## 1. 한 줄 요약

`NotificationStreamApiTest`의 "읽음 처리하면 그 회원의 모든 탭에 줄어든 unread count가 온다"가 CI에서 두 번 실패했다. 처음 의심한 원인은 "커밋 뒤 별도 스레드(AfterCommit)가 보내는 옛 이벤트가 읽음 이벤트보다 늦게 와서 본문 끝이 옛 값이 된다"였다. 로컬에서 재현해 보니 이벤트 순서는 늘 맞았고, 본문 끝에 25초마다 가는 heartbeat 주석 `: ping`이 붙어 `endsWith`가 거짓이 된 것이 원인이었다. 테스트만 고쳤다(운영 코드 변경 없음).

- 관련: WD-01 알림 SSE, 브랜치 `fix/WD-01-sse-flaky-test`

## 2. 증상

- 테스트: `NotificationStreamApiTest.읽음_처리하면_그_회원의_모든_탭에_줄어든_unread_count가_온다`
- 실패 위치: `awaitBody`(5초 대기)에서 `b.endsWith("event:unread-count\ndata: {\"count\":1}\n\n")`가 끝까지 거짓.
- CI에서 두 번 실패, 다시 돌리면 통과(간헐).

## 3. 조사 근거

1. CI 로그는 이미 지워져 있어(`gh run list`에 테스트 실패 실행 없음) 로컬 재현으로 갔다. 이 클래스는 H2라 Docker 없이 돈다.
2. 읽음 테스트 한 메서드에 임시로 `@RepeatedTest(300)`을 붙여(커밋하지 않고 되돌림) 한 번의 Gradle 실행에서 300번 돌렸다.
3. 결과: 300번 중 6번 실패(2%). 실패한 반복 번호가 37, 72, 107, 142, 265, 300번이다. 앞의 네 개가 정확히 35 간격이다.
4. `awaitBody`가 실패 메시지에 찍는 실제 본문(XML 리포트):

```
retry:3000

event:unread-count
data: {"count":2}

event:unread-count
data: {"count":1}

:ping

```

   실패한 6건 모두 이벤트는 `2 → 1`(또는 `2 → 1 → 0`)로 순서가 맞고, 끝에 `:ping`이 한 줄 붙어 있었다. 옛 값(2)이 새 값(1) 뒤에 온 본문은 한 건도 없었다.

## 4. 원인

- 직접 원인: `NotificationStream`은 25초마다 모든 열린 연결에 `: ping` 주석을 보낸다(`HEARTBEAT_SECONDS = 25`). 테스트가 `endsWith(... count:1 ...)`로 "마지막 이벤트"를 보는데, count:1 도착 직후 ping이 붙으면 본문 끝이 `:ping\n\n`이라 5초를 기다려도 통과할 수 없다.
- 근본 원인: 이 클래스는 같은 Spring 컨텍스트와 같은 `NotificationStream` 빈을 쓰고, 테스트가 끝나도 연결을 닫지 않는다. 그래서 ping이 어느 테스트의 어느 순간에든 끝에 붙는다. 반복 35번 간격은 반복 한 번이 약 0.7초라 25초마다 한 번 ping이 어떤 반복의 짧은 구간에 겹친 것과 맞는다(간격과 시간은 추정, 본문의 `:ping`은 확인).
- 처음 가설(커밋 뒤 전송 스레드의 순서 역전)은 근거가 없었다. `AfterCommit`은 단일 스레드 실행기라 등록(커밋) 순서대로 실행되고, 안 읽은 수는 전송 직전에 회원별 잠금 안에서 새로 세므로(`NotificationStream.refreshUnreadCount`, `UnreadCounter`) 늦게 도착한 작업도 옛 값을 보내지 않는다. 운영 코드의 순서 문제는 아니다.

## 5. 시도와 결과

- 옛 이벤트가 늦게 오는 상황을 만들려고 AfterCommit에 인위적 지연을 넣는 방법은 쓰지 않았다. 300번 반복에서 이미 실제 본문으로 원인이 확정돼 불필요했다.
- 버린 방식: 운영 코드에 순번(sequence)·합치기를 넣는 방안. 순서 역전이 관찰되지 않았고 단일 실행기와 잠금이 이미 순서를 보장하므로 근거 없는 변경이다.

## 6. 해결과 검증

`NotificationStreamApiTest.body()`가 본문에서 heartbeat 주석을 뺀다. 같은 헬퍼를 쓰는 다른 `endsWith`·`isEqualTo` 확인도 함께 안전해진다. heartbeat 자체는 `NotificationStreamTest`가 따로 본다.

```java
String body(MvcResult stream) throws Exception {
    return stream.getResponse().getContentAsString(StandardCharsets.UTF_8).replace(":ping\n\n", "");
}
```

| 구분 | 읽음 테스트 `@RepeatedTest(300)`(한 번의 Gradle 실행, 약 3분) |
|---|---|
| 수정 전 | 6/300 실패 (2%) |
| 수정 후 | 0/300 실패 (같은 약 3분 동안 heartbeat 7번 이상 지남) |

수정 후 전체 테스트와 클래스 30회 연속 실행 결과는 PR 본문에 적었다.

## 7. 개념 메모와 재발 방지

- 열린 SSE 연결에는 데이터 이벤트 말고도 주기적인 주석(heartbeat)이 섞여 들어온다. "본문의 마지막 줄 = 마지막 이벤트"라는 가정은 시간이 지나면 깨지므로, 테스트는 주석을 빼거나 이벤트를 파싱해서 비교한다.
- 간헐 실패는 먼저 반복 실행으로 재현률을 재고, 실패했을 때의 실제 값을 찍어 본다. 이번처럼 그럴듯한 가설(비동기 순서)이 틀릴 수 있다.
- 단일 스레드 실행기 + 회원별 잠금 안에서 세기와 보내기를 같이 하는 설계는 "옛 값이 새 값을 덮어쓰는" 순서 역전을 막는다. 앞서 본 `AfterCommit`·`UnreadCounter`와 같은 설계다.
- 재발 방지: 시간이 흐르면 끼어드는 자동 전송(주기 작업)이 있는 대상의 출력은 `endsWith`로 단정하지 않는다.
