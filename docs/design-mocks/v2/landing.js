/* 랜딩 — 원본 포팅(vanilla).
 * 맨 위: feature/front-welcome-2nd (22e1d21a) features/welcome/closing/ParticleFinale.vue + composables/useParticleWord.ts
 * 아래:  3af1e5f3 features/welcome 의 WelcomeManifesto(클립패스 리빌) · WelcomeChapters(와이프 챕터) · WelcomeCylinder(실린더 캐러셀)
 *        + utils/cylinder.ts, composables/useScrollEngine.ts, welcomeContent.ts */
(function(){
'use strict';
var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
var $=function(s,r){return (r||document).querySelector(s)},$$=function(s,r){return [].slice.call((r||document).querySelectorAll(s))};
var clamp01=function(v){return Math.min(1,Math.max(0,v))};
var easeIO=function(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2};
function rangeProgress(p,r){var t=clamp01((p-r[0])/(r[1]-r[0]));return 1-Math.pow(1-t,3)}
/* ---- useScrollEngine ---- */
var listeners=[],raf=0,last=0,elapsed=0;
function tick(st){var dt=last?Math.min(.05,(st-last)/1000):.016;last=st;elapsed+=dt;var s={y:scrollY,vh:innerHeight,time:elapsed,dt:dt};listeners.forEach(function(f){f(s)});raf=requestAnimationFrame(tick)}
function sub(f){listeners.push(f);if(!raf)raf=requestAnimationFrame(tick)}
function pinned(el,vh){var r=el.getBoundingClientRect(),t=r.height-vh;return t<=0?0:clamp01(-r.top/t)}
function pass(el,vh){var r=el.getBoundingClientRect();return clamp01((vh-r.top)/(vh+r.height))}
/* ---- useParticleWord ---- */
function particleWord(cv,o){
 var cloud=null,w=0,h=0,dpr=1,vis=true,pt={x:-9999,y:-9999,on:false};
 function sample(width,height,text,maxP){
  var off=document.createElement('canvas');off.width=Math.max(1,Math.floor(width*dpr));off.height=Math.max(1,Math.floor(height*dpr));var cx=off.getContext('2d',{willReadFrequently:true});
  var fam='"Jalnan","Noto Sans KR",sans-serif';cx.font='100px '+fam;cx.textBaseline='alphabetic';var m1=cx.measureText(text),base=m1.width,gh=(m1.actualBoundingBoxAscent+m1.actualBoundingBoxDescent)/100||1;
  var size=Math.min(off.width*.9/(base/100),off.height*.8/gh);cx.font=size+'px '+fam;cx.textAlign='center';cx.fillStyle='#fff';var m=cx.measureText(text);
  cx.fillText(text,off.width/2,off.height/2+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
  var px=cx.getImageData(0,0,off.width,off.height).data,step=Math.max(2,Math.round(Math.min(3,size/dpr/40)*dpr)),pts=[];
  for(var g=0;g<12;g++){pts=[];for(var y=0;y<off.height;y+=step)for(var x=0;x<off.width;x+=step)if(px[(y*off.width+x)*4+3]>128)pts.push(x/dpr,y/dpr);if(pts.length/2<=maxP)break;step++}
  var n=pts.length/2,c={count:n,hx:new Float32Array(n),hy:new Float32Array(n),x:new Float32Array(n),y:new Float32Array(n),vx:new Float32Array(n),vy:new Float32Array(n),dx:new Float32Array(n),dy:new Float32Array(n),ph:new Float32Array(n),ac:new Uint8Array(n)};
  for(var i=0;i<n;i++){c.hx[i]=pts[i*2];c.hy[i]=pts[i*2+1];c.x[i]=Math.random()*width;c.y[i]=Math.random()*height;var a=Math.random()*6.2832,rc=180+Math.random()*Math.max(width,height)*.7;c.dx[i]=Math.cos(a)*rc;c.dy[i]=Math.sin(a)*rc-120;c.ph[i]=Math.random()*6.2832;c.ac[i]=Math.random()<.08?1:0}
  return c}
 function build(){var r=cv.getBoundingClientRect();w=r.width;h=r.height;if(!w||!h)return;dpr=Math.min(devicePixelRatio||1,2);cv.width=Math.floor(w*dpr);cv.height=Math.floor(h*dpr);
  (document.fonts&&document.fonts.load?document.fonts.load('100px "Jalnan"',o.text):Promise.resolve()).catch(function(){}).then(function(){cloud=sample(w,h,o.text,w<640?4200:9000);if(RM)draw(0)})}
 function draw(time){var c=cloud;if(!c)return;var ctx=cv.getContext('2d'),e=RM?0:(function(t){return 1-(1-t)*(1-t)})(clamp01(o.dissolve()));ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);var rad=120;
  for(var i=0;i<c.count;i++){var wb=e*14,tx=c.hx[i]+c.dx[i]*e+Math.sin(time*.9+c.ph[i])*wb,ty=c.hy[i]+c.dy[i]*e+Math.cos(time*.7+c.ph[i])*wb;
   if(!RM){c.vx[i]=(c.vx[i]+(tx-c.x[i])*.055)*.84;c.vy[i]=(c.vy[i]+(ty-c.y[i])*.055)*.84;if(pt.on&&e<.6){var ox=c.x[i]-pt.x,oy=c.y[i]-pt.y,d2=ox*ox+oy*oy;if(d2<rad*rad){var d=Math.sqrt(d2)||1,pu=Math.pow(1-d/rad,2)*7;c.vx[i]+=ox/d*pu;c.vy[i]+=oy/d*pu}}c.x[i]+=c.vx[i];c.y[i]+=c.vy[i]}else{c.x[i]=tx;c.y[i]=ty}}
  var al=1-e*.92,sz=w<640?1.5:1.9;ctx.globalAlpha=al;ctx.fillStyle='#0b1426';for(i=0;i<c.count;i++)if(!c.ac[i])ctx.fillRect(c.x[i],c.y[i],sz,sz);ctx.fillStyle='#4361ee';for(i=0;i<c.count;i++)if(c.ac[i])ctx.fillRect(c.x[i],c.y[i],sz+.6,sz+.6);ctx.globalAlpha=1}
 build();new ResizeObserver(build).observe(cv);new IntersectionObserver(function(en){vis=en[0].isIntersecting}).observe(cv);
 addEventListener('pointermove',function(ev){if(ev.pointerType==='touch')return;var r=cv.getBoundingClientRect();pt.x=ev.clientX-r.left;pt.y=ev.clientY-r.top;pt.on=true},{passive:true});cv.addEventListener('pointerleave',function(){pt.on=false});
 cv.addEventListener('pointerdown',function(ev){if(!cloud||RM)return;var r=cv.getBoundingClientRect(),px=ev.clientX-r.left,py=ev.clientY-r.top;for(var i=0;i<cloud.count;i++){var ox=cloud.x[i]-px,oy=cloud.y[i]-py,d=Math.hypot(ox,oy)||1;if(d<260){var f=(1-d/260)*34;cloud.vx[i]+=ox/d*f;cloud.vy[i]+=oy/d*f}}});
 if(!RM)sub(function(s){if(vis)draw(s.time)})}
/* ---- content (welcomeContent.ts) ---- */
var CH=[['01','record','기록','한 일을 그날 바로 적어 둡니다.','수업 과제, 실습, 프로젝트. 무엇을 했고 얼마나 스스로 했는지만 남기면 됩니다.'],
['02','checkin','체크인','질문은 딱 두 가지입니다.','얼마나 몰입했는지, 다시 하고 싶은지. 1분이면 끝나는 기록이 근거의 절반이 됩니다.'],
['03','matrix','분석','직무를 네 칸 위에 놓습니다.','해 본 정도와 다시 하고 싶은 정도로 위치를 정합니다. 근거가 모자라면 점수를 만들지 않고 ‘미확인’으로 둡니다.'],
['04','brief','브리핑','점수는 서버가 계산하고, AI는 풀어서 설명합니다.','같은 입력이면 같은 점수가 나옵니다. AI는 결과의 이유를 읽기 쉽게 정리할 뿐 점수를 바꾸지 않습니다.'],
['05','proposal','실험','다음에 해 볼 작은 과제를 제안합니다.','40분에서 몇 시간 안에 끝낼 수 있는 크기로, 지금 하는 수업과 프로젝트 안에서 해 봅니다.'],
['06','retro','회고','해 보고 나서, 어땠는지 적습니다.','막막하면 코칭 질문이 도와줍니다. 느낌이 아니라 한 일과 결과로 남깁니다.'],
['07','compare','비교','달라진 판단을 나란히 봅니다.','실험 전과 후를 다시 분석해서, 근거가 쌓이며 위치가 어떻게 움직였는지 확인합니다.']];
var TOOLS=[['A','채용 공고 분석','공고를 붙여 넣으면 요구 역량을 뽑아 줍니다.','/postings'],['B','직무 갭 분석','직무가 요구하는 것과 내가 쌓은 것의 차이를 봅니다.','/jobs/:id/gap'],['C','자기소개서','공고에 맞춰 문항별 초안을 쓰고 첨삭을 받습니다.','/postings/:id/cover-letter'],['D','챌린지','진행 중인 직무 실험에 다른 사람과 함께 도전합니다.','/experiments/challenges'],['E','커뮤니티','해 본 실험과 고민을 글로 나눕니다.','/community'],['F','일정 · 지원 현황','마감과 면접, 공고별 지원 상태를 한곳에서 봅니다.','/schedules'],['G','멘토 공유','읽기 전용 링크로 분석 결과를 멘토에게 보냅니다.','/shares'],['H','GitHub 연결','경험에 붙인 링크를 한곳에서 확인합니다.','/github'],['I','직무 카드','분석 결과를 카드 한 장으로 정리합니다.','/cards']];
var ROLES=['백엔드','프론트엔드','데이터 엔지니어링','QA'];
/* ---- 챕터 목업(ChapterMock 단순화) ---- */
function mock(k){var rows=function(n){var s='';for(var i=0;i<n;i++)s+='<i style="width:'+(88-i*17)+'%"></i>';return s};var b='<div class="mkw"><div class="mkb"><b></b><b></b><b></b><span>fitroute</span></div><div class="mkc">';
 var map={record:'<div class="mkl">경험 기록</div><div class="mkf">결제 서버 동시성 이슈 해결</div><div class="mkf tall">'+rows(3)+'</div><div class="mkr"><span class="chip">Spring</span><span class="chip">Redis</span></div>',
 checkin:'<div class="mkl">1분 체크인</div><div class="mkq">얼마나 몰입했나요</div><div class="mks"><u style="width:78%"></u></div><div class="mkq">다시 하고 싶나요</div><div class="mks"><u style="width:62%"></u></div><div class="mkr"><span class="chip on">저장</span></div>',
 matrix:'<div class="mkl">직무 4분면</div><div class="mkm"><span>더 해보기</span><span>다음 후보</span><span>나중에</span><span>취향 확인</span><em style="left:72%;top:18%"></em><em style="left:30%;top:30%;opacity:.5"></em><em style="left:22%;top:72%;opacity:.35"></em></div>',
 brief:'<div class="mkl">브리핑</div>'+rows(3)+'<div class="mkq">백엔드 87</div><div class="mks"><u style="width:87%"></u></div><div class="mkq">서버 76</div><div class="mks"><u style="width:76%"></u></div>',
 proposal:'<div class="mkl">실험 제안</div><div class="mkf">JWT 인증 직접 구현 · 3시간</div><div class="mkf">캐시로 응답 줄이기 · 2시간</div><div class="mkf">Docker 배포 · 40분</div>',
 retro:'<div class="mkl">회고</div><div class="mkf tall">'+rows(3)+'</div><div class="mkq">코칭 질문 · 가장 막힌 순간은?</div>',
 compare:'<div class="mkl">전 · 후 비교</div><div class="mks"><u style="width:48%"></u></div><div class="mks"><u style="width:73%;background:#4361ee"></u></div><div class="mkq">보안 +25 · 배포 +22</div>'};
 return b+(map[k]||'')+'</div></div>'}
/* ---- render ---- */
var app=$('#app');
app.innerHTML=
'<header class="lh"><a href="#hero"><img src="../assets/brand/fitroute-logo.svg" height="22" alt="fitroute"></a><nav><a href="#manifesto">소개</a><a href="#flow">흐름</a><a href="#tools">도구</a><a href="#start">시작</a></nav><div class="lhr"><a href="login.html" class="lgn">로그인</a><a href="signup.html" class="btn pri sm">시작하기</a></div></header>'
+'<section id="hero" class="hero" style="height:'+(RM?'auto':'260vh')+'"><div class="hpin'+(RM?' rm':'')+'"><div class="hcp"><p class="lb">Job Experiment Lab</p><p class="hk">흩어져 있던 경험이 나의 직무 방향이 됩니다</p></div><canvas id="word" aria-hidden="true"></canvas>'
+'<div class="hcta" id="hcta"><a class="btn acc lg" href="signup.html">내 경험으로 시작하기</a></div><div class="hft"><span>© 2026 Fitroute</span><span class="dm">'+ROLES.join(' · ')+'</span></div><button class="hsc" id="hsc" aria-label="아래로">Scroll</button></div></section>'
+'<section id="manifesto" class="man"><p class="lb">(01) Manifesto</p><div class="mg"><div class="ml">'+['직무 추천은 이유를 말해 주지 않습니다.','그래서 먼저 해 보기로 했습니다.','기록하고, 작게 실험하고,','달라진 판단을 눈으로 확인합니다.'].map(function(t,i){return '<p><span class="mln'+(i>1?' acc':'')+'">'+t+'</span></p>'}).join('')+'</div>'
+'<div class="mr"><div class="plate" id="plate"><div class="qc"><div class="qcc"><b>더 해보기<small>선호만 높음</small></b><b class="hi">다음 후보<small>둘 다 높음</small></b><b>나중에<small>둘 다 낮음</small></b><b>취향 확인<small>경험만 높음</small></b></div>'
+'<span class="qd" style="--x:78;--y:80">백엔드</span><span class="qd" style="--x:60;--y:30;--d:.5s">프론트엔드</span><span class="qd" style="--x:24;--y:70;--d:1.1s">데이터 엔지니어링</span><span class="qh">QA<em>미확인</em></span><span class="ax x">해 본 정도 →</span><span class="ax y">다시 하고 싶은 정도 →</span></div></div><p class="lb" style="margin-top:14px;text-transform:none;letter-spacing:.06em">예시 그림이며 실제 분석 결과가 아닙니다.</p></div></div></section>'
+'<section id="flow" class="flow" style="height:'+(RM?'auto':CH.length*100+'vh')+'"><div class="fpin">'+CH.map(function(c,i){return '<article class="pnl" style="z-index:'+(i+1)+';background:'+(i%2?'#e9effa':'#f4f7fc')+'"><div class="pt"><p class="lb">('+c[0]+' / 07)</p><h3>'+c[2]+'</h3><p class="pl">'+c[3]+'</p><p class="pn2">'+c[4]+'</p></div><div class="pm2">'+mock(c[1])+'</div></article>'}).join('')+'<ol class="fnum" aria-label="진행 단계">'+CH.map(function(c){return '<li><span>'+c[0]+'</span></li>'}).join('')+'</ol></div></section>'
+'<section id="tools" class="tools"><div class="tpin"><div class="th"><p class="lb">(02) Tools</p><h2>공고부터 일정까지, 지원 준비도 여기서.</h2></div><div class="tst" id="tst"><div class="ring" id="ring">'+TOOLS.map(function(t){return '<div class="tc"><div class="tcl"><span>'+t[0]+' / '+TOOLS.length+'</span><i></i></div><div><p class="tcn">'+t[0]+'</p><h3>'+t[1]+'</h3><p>'+t[2]+'</p></div><p class="tcr">'+t[3]+'</p></div>'}).join('')+'</div></div><div class="tft"><span id="tcur" aria-live="polite">A — '+TOOLS[0][1]+'</span><span>Drag · Scroll</span></div></div></section>'
+'<section id="start" class="end"><p class="lb">(03) Start</p><h2>내 경험으로<br>방향을 찾아보세요.</h2><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:28px"><a class="btn acc lg" href="signup.html">내 경험으로 시작하기</a><a class="btn lg" href="login.html">로그인</a></div><div class="efoot"><span>© 2026 Fitroute</span><span><a href="legal.html">소개</a> <a href="legal.html">이용약관</a> <a href="legal.html">개인정보 처리방침</a></span></div></section>';
/* ---- 동작 ---- */
var intro=RM?0:1;if(!RM){var t0=performance.now();(function f(n){var t=Math.min(1,(n-t0)/2400);intro=Math.pow(1-t,2.2);if(t<1)requestAnimationFrame(f)})(t0)}
var hero=$('#hero'),hcta=$('#hcta'),hk=$('.hk'),dissolveScroll=0;
particleWord($('#word'),{text:'FITROUTE',dissolve:function(){return Math.max(intro,dissolveScroll)}});
$('#hsc').onclick=function(){$('#manifesto').scrollIntoView({behavior:RM?'auto':'smooth'})};
var plate=$('#plate'),mlns=$$('.mln'),man=$('#manifesto'),flow=$('#flow'),pnls=$$('.pnl'),fn=$$('.fnum li span'),tools=$('#tools'),ringEl=$('#ring'),tcs=$$('.tc'),tcur=$('#tcur'),drag={o:0,v:0,d:false,x:0},cur=0,active=0;
var HOLD=.5,N=CH.length,TN=TOOLS.length,STEP=360/TN;
function cw(){return innerWidth<640?210:300}
var cyl=function(w){return Math.round((w+36)/(2*Math.tan(Math.PI/TN)))};
function layoutC(){var w=cw(),r=cyl(w);tcs.forEach(function(c,i){c.style.width=w+'px';c.style.height=w*1.32+'px';c.style.transform='translate(-50%,-50%) rotateY('+i*STEP+'deg) translateZ('+r+'px)'})}
layoutC();addEventListener('resize',layoutC);
var st=$('#tst');st.addEventListener('pointerdown',function(e){drag.d=true;drag.x=e.clientX;drag.v=0;st.setPointerCapture(e.pointerId)});st.addEventListener('pointermove',function(e){if(!drag.d)return;var dx=e.clientX-drag.x;drag.x=e.clientX;drag.o+=dx*.28;drag.v=dx*.28});st.addEventListener('pointerup',function(){drag.d=false});st.addEventListener('pointercancel',function(){drag.d=false});
var norm=function(a){return((a%360)+360)%360};
function frame(s){var vh=s.vh,y=s.y;
 /* 히어로: 스크롤하면 글자가 흩어지고 CTA 가 사라진다(되감기 가능) */
 if(!RM){var q=clamp01(y/(vh*1.05));dissolveScroll=rangeProgress(q,[.1,.8]);var show=(1-clamp01(Math.max(intro*1.2,dissolveScroll*1.6)));hcta.style.opacity=show.toFixed(3);hcta.style.transform='translateY('+((1-show)*16).toFixed(1)+'px)';hcta.style.visibility=show<.02?'hidden':'visible';hk.style.opacity=(1-clamp01(intro*1.4)).toFixed(3)}
 /* 매니페스토: 클립패스 리빌 */
 var p=pass(man,vh),open=clamp01((p-.18)/.32),e=1-Math.pow(1-open,3);plate.classList.toggle('ready',open>.85);var ins=(1-e)*48;plate.style.clipPath='inset('+ins+'% '+ins+'% '+ins+'% '+ins+'%)';
 mlns.forEach(function(l,i){var lc=clamp01((p-.14-i*.045)/.12);l.style.clipPath='inset(0 0 '+(1-lc)*100+'% 0)';l.style.transform='translateY('+(1-lc)*40+'%)'});
 /* 챕터: 와이프 */
 if(!RM){var t=pinned(flow,vh)*(N-1),gs=CH.map(function(_,i){return i===N-1?0:clamp01((t-i-HOLD)/(1-HOLD))});
  pnls.forEach(function(pn,i){var op=i===0?1:easeIO(gs[i-1]);pn.style.clipPath=op>=1?'none':'inset('+((1-op)*100).toFixed(2)+'% 0 0 0)';pn.style.transform='translateY('+(-5*easeIO(gs[i])).toFixed(2)+'vh)';pn.style.visibility=op<=0?'hidden':'visible'});
  var nx=Math.min(N-1,Math.floor(t+.2));if(nx!==active){active=nx;fn.forEach(function(x,i){x.classList.toggle('on',i===nx)})}
  /* 실린더 */
  if(!drag.d){drag.o+=drag.v;drag.v*=.94}var ang=-pinned(tools,vh)*STEP*(TN-1)+drag.o;ringEl.style.transform='translateZ('+(-cyl(cw()))+'px) rotateY('+ang+'deg)';
  tcs.forEach(function(c,i){var wd=norm(i*STEP+ang),f=(1+Math.cos(wd*Math.PI/180))/2;c.style.opacity=.14+.86*Math.pow(f,2.2);c.style.filter='brightness('+(.45+.55*f)+')'});
  var fr=Math.round(norm(Math.round(-ang/STEP)*STEP)/STEP)%TN;if(fr!==cur){cur=fr;tcur.textContent=TOOLS[fr][0]+' — '+TOOLS[fr][1]}}}
fn[0]&&fn[0].classList.add('on');
if(RM){pnls.forEach(function(p){p.style.position='relative';p.style.minHeight='70vh'})}
sub(frame);
$$('.lh nav a, .lh>a').forEach(function(a){a.addEventListener('click',function(e){var id=a.getAttribute('href');if(id&&id[0]==='#'){e.preventDefault();var el=$(id);if(id==='#start')scrollTo({top:document.documentElement.scrollHeight,behavior:RM?'auto':'smooth'});else if(id==='#hero')scrollTo({top:0,behavior:'smooth'});else if(el)scrollTo({top:el.getBoundingClientRect().top+scrollY,behavior:RM?'auto':'smooth'})}})});
})();
