<script setup lang="ts">
// 랜딩 맨 위의 후크 문장. 한 화면 안에서 시간으로 재생된다(스크롤과 무관).
//   1막 "경험을 쌓았는데, / 방향은 아직인가요?" + 서비스 한 줄 → 머문 뒤 위로 빠짐
//   2막 "이제, 내 경험에서 / 가능성을 발견해보세요." + 보조 문구 → 그대로 남음
// 두 막은 grid 한 칸에 겹쳐 둔다. 시각(초)은 템플릿의 --wc-d(등장)와 1막의 --wc-out(퇴장)이다.
// 애니메이션은 CSS 뿐이라 이 컴포넌트를 다시 만들면(로고 클릭) 처음부터 재생된다. 동작 줄이기에서는 2막만 바로 보인다.
// 줄바꿈은 span 으로 직접 나눠 모바일에서도 어색하게 꺾이지 않는다.
</script>

<template>
  <section
    class="hook grid min-h-[calc(100svh-3.5rem)] place-items-center text-center md:min-h-[calc(100svh-4.5rem)]"
  >
    <div class="hook-out col-start-1 row-start-1">
      <h1
        class="m-0 font-heading text-[clamp(1.65rem,7vw,calc(var(--w-u)*72))] leading-[1.28] font-normal tracking-[-0.01em]"
      >
        <span class="hook-line"><span style="--wc-d: 0.1s">경험을 쌓았는데,</span></span>
        <span class="hook-line"><span style="--wc-d: 0.24s">방향은 아직인가요?</span></span>
      </h1>
      <!-- 서비스 한 줄 소개: 공공데이터와 생성형 AI를 첫 화면에서 말한다 -->
      <p
        class="hook-note m-0 mt-[4vh] text-[clamp(0.9375rem,2vw,calc(var(--w-u)*20))] leading-[1.7] text-[var(--w-mute)]"
        style="--wc-d: 0.38s"
      >
        공공데이터(NCS)와 생성형 AI로, 내 경험을 직무 근거로 바꿔 드려요.
      </p>
    </div>

    <div class="col-start-1 row-start-1">
      <p
        class="m-0 font-heading text-[clamp(1.65rem,7vw,calc(var(--w-u)*72))] leading-[1.28] tracking-[-0.01em]"
      >
        <span class="hook-line"
          ><span style="--wc-d: 2.9s"
            >이제, <em class="text-[var(--w-accent)] not-italic">내 경험</em>에서</span
          ></span
        >
        <span class="hook-line"
          ><span style="--wc-d: 3.04s"
            ><em class="text-[var(--w-accent)] not-italic">가능성</em>을 발견해보세요.</span
          ></span
        >
      </p>
      <p
        class="hook-note m-0 mt-[7vh] text-[clamp(1rem,2.4vw,calc(var(--w-u)*22))] leading-[1.7] text-[var(--w-mute)]"
        style="--wc-d: 3.6s"
      >
        <span class="block">작은 경험을 기록하고,</span>
        <span class="block">나에게 맞는 직무의 단서를 찾아보세요.</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
.hook {
  --wc-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
}
/* 줄 마스크: 글자가 마스크 아래에서 올라온다. 위아래 여백은 글자 꼬리(ㅈ·ㅂ 받침 등)가 잘리지 않게 한다 */
.hook-line {
  display: block;
  overflow: hidden;
  padding-block: 0.12em;
  margin-block: -0.12em;
}
.hook-line > span {
  display: block;
}
/* 모션 없이 보이는 기본 모양이 마지막 장면이다: 1막은 숨고(화면 읽기에는 남는다) 2막만 보인다 */
.hook-out .hook-line > span,
.hook-out .hook-note {
  opacity: 0;
}

@media (prefers-reduced-motion: no-preference) {
  .hook-out {
    --wc-out: 2.4s;
  }
  .hook-line > span {
    animation: hook-rise 0.85s var(--wc-ease) var(--wc-d) both;
  }
  .hook-note {
    animation: hook-fade 0.8s var(--wc-ease) var(--wc-d) both;
  }
  .hook-out .hook-line > span {
    animation:
      hook-rise 0.85s var(--wc-ease) var(--wc-d) both,
      hook-leave 0.5s ease-in var(--wc-out) forwards;
  }
  .hook-out .hook-note {
    animation:
      hook-fade 0.8s var(--wc-ease) var(--wc-d) both,
      hook-leave 0.5s ease-in var(--wc-out) forwards;
  }
}
@keyframes hook-rise {
  from {
    opacity: 0;
    transform: translateY(110%);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes hook-fade {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes hook-leave {
  from {
    opacity: 1;
    transform: none;
  }
  to {
    opacity: 0;
    transform: translateY(-110%);
  }
}
</style>
