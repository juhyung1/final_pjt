/* fitroute 목업 v2 — 메가 메뉴 + 절제된 모션 + SVG/입자 차트 (외부 의존 없음) */
(function(){
'use strict';
var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
var BASE=(function(){var s=document.currentScript;return s?s.src.replace(/mock\.js.*$/,''):'';})();
var M=window.Mock={charts:{},base:BASE};
var $=function(s,r){return (r||document).querySelector(s)},$$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var NS='http://www.w3.org/2000/svg';
function S(tag,attrs,parent){var e=document.createElementNS(NS,tag);for(var k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e}
var ease=function(t){return 1-Math.pow(1-t,4)};
function lerp(a,b,t){return Array.isArray(b)?b.map(function(x,i){return lerp(a&&a[i]!=null?a[i]:0,x,t)}):a+(b-a)*t}
function zero(v){return Array.isArray(v)?v.map(zero):0}
function tween(from,to,dur,cb){if(RM||dur<=0){cb(to);return function(){}}var t0=performance.now(),raf;(function step(n){var p=Math.min(1,(n-t0)/dur);cb(lerp(from,to,ease(p)));if(p<1)raf=requestAnimationFrame(step)})(t0);return function(){cancelAnimationFrame(raf)}}
function max(a){return Math.max.apply(null,a.flat(Infinity))}
var ICON={
bell:'<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
menu:'<path d="M4 8h16M4 16h16"/>',
close:'<path d="M5 5l14 14M19 5L5 19"/>',
down:'<path d="M6 9l6 6 6-6"/>'};
M.icon=function(n){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(ICON[n]||'')+'</svg>'};
/* ---- charts ---- */
var PAL=['#4361ee','#0b1426','#8a97ad','#a8b4e8','#5a75ef','#c3c9d3'];
function Chart(el){
 this.el=el;this.type=el.dataset.chart;this.sets=JSON.parse(el.dataset.sets||'{}');this.labels=JSON.parse(el.dataset.labels||'[]');this.key=el.dataset.key||Object.keys(this.sets)[0];
 this.cur=null;this.started=false;this.unit=el.dataset.unit||'';this.names=JSON.parse(el.dataset.names||'[]');this.cols=JSON.parse(el.dataset.colors||'null')||PAL;
 this.tip=document.createElement('div');this.tip.className='tip';el.appendChild(this.tip);if(el.id)M.charts[el.id]=this;
 this.build();
}
Chart.prototype.vals=function(k){return this.sets[k||this.key]};
Chart.prototype.set=function(k){var self=this,to=this.vals(k);this.key=k;if(this.stop)this.stop();this.stop=tween(this.cur||zero(to),to,900,function(v){self.cur=v;self.draw(v)})};
Chart.prototype.showTip=function(vx,vy,html){var r=this.svg.getBoundingClientRect(),vb=this.svg.viewBox.baseVal,sx=r.width/vb.width,sy=r.height/vb.height;var t=this.tip;t.innerHTML=html;t.classList.add('show');var x=Math.min(vx*sx+14,r.width-t.offsetWidth-4),y=Math.max(vy*sy-t.offsetHeight-12,0);t.style.transform='translate('+Math.max(x,0)+'px,'+y+'px)'};
Chart.prototype.hideTip=function(){this.tip.classList.remove('show')};
Chart.prototype.mk=function(W,H){this.W=W;this.H=H;this.svg=S('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':this.el.dataset.label||'차트'});this.el.insertBefore(this.svg,this.tip);var self=this;this.svg.addEventListener('pointerleave',function(){self.hideTip();self.onLeave&&self.onLeave()})};
Chart.prototype.px=function(ev){var r=this.svg.getBoundingClientRect();return (ev.clientX-r.left)*this.W/r.width};
Chart.prototype.build=function(){this['b_'+this.type]()};
Chart.prototype.draw=function(v){this['d_'+this.type](v)};
function smooth(pts){if(pts.length<2)return '';var d='M'+pts[0][0]+','+pts[0][1];for(var i=1;i<pts.length;i++){var a=pts[i-1],b=pts[i],mx=(a[0]+b[0])/2;d+=' C'+mx+','+a[1]+' '+mx+','+b[1]+' '+b[0]+','+b[1]}return d}
Chart.prototype.axes=function(all,H){var W=this.W;this.L=36;this.R=12;this.T=14;this.B=26;var st=+this.el.dataset.step||10;var m=this.ymax=+this.el.dataset.max||Math.ceil(max(all)*1.12/st)*st;
 var g=S('g',{},this.svg);for(var i=0;i<=4;i++){var y=this.T+(H-this.T-this.B)*i/4;S('line',{x1:this.L,x2:W-this.R,y1:y,y2:y,class:'grid-l','stroke-dasharray':i===4?'0':'3 5'},g);var t=S('text',{x:this.L-8,y:y+4,'text-anchor':'end'},g);t.textContent=Math.round(m*(1-i/4))}
 var n=this.labels.length,self=this;this.xs=this.labels.map(function(_,i){return self.L+i*(W-self.L-self.R)/Math.max(1,n-1)});
 this.labels.forEach(function(l,i){var t=S('text',{x:self.xs[i],y:H-6,'text-anchor':'middle'},self.svg);t.textContent=l})};
Chart.prototype.Y=function(v){return this.T+(this.H-this.T-this.B)*(1-v/this.ymax)};
Chart.prototype.b_line=function(){var self=this;this.mk(600,240);var all=Object.keys(this.sets).map(function(k){return self.sets[k]});this.axes(all,240);var s=this.vals(),ser=Array.isArray(s[0])?s:[s];
 var df=S('defs',{},this.svg);this.paths=[];this.areas=[];this.dots=[];
 ser.forEach(function(_,k){var id='g'+Math.random().toString(36).slice(2,7);var lg=S('linearGradient',{id:id,x1:0,x2:0,y1:0,y2:1},df);S('stop',{offset:0,'stop-color':self.cols[k],'stop-opacity':.1},lg);S('stop',{offset:1,'stop-color':self.cols[k],'stop-opacity':0},lg);
  self.areas.push(S('path',{fill:'url(#'+id+')',opacity:0,style:'transition:opacity 1.2s ease .5s'},self.svg));self.paths.push(S('path',{class:'ln',stroke:self.cols[k]},self.svg));self.dots.push([])});
 this.guide=S('line',{y1:this.T,y2:this.H-this.B,stroke:'#4361ee','stroke-opacity':0,'stroke-width':1.5,'stroke-dasharray':'4 4',style:'transition:stroke-opacity .25s'},this.svg);
 this.hov=ser.map(function(_,k){return S('circle',{r:6,fill:'#fff',stroke:self.cols[k],'stroke-width':3,opacity:0,style:'transition:opacity .2s'},self.svg)});
 this.svg.addEventListener('pointermove',function(ev){if(!self.cur)return;var x=self.px(ev),i=0,b=1e9;self.xs.forEach(function(xx,j){var d=Math.abs(xx-x);if(d<b){b=d;i=j}});var v=self.cur,ser=Array.isArray(v[0])?v:[v];
  self.guide.setAttribute('x1',self.xs[i]);self.guide.setAttribute('x2',self.xs[i]);self.guide.setAttribute('stroke-opacity',.5);
  self.hov.forEach(function(h,k){h.setAttribute('cx',self.xs[i]);h.setAttribute('cy',self.Y(ser[k][i]));h.setAttribute('opacity',1)});
  self.showTip(self.xs[i],self.Y(Math.max.apply(null,ser.map(function(s){return s[i]}))),self.labels[i]+ser.map(function(s,k){return '<b style="color:'+(k?'#a8b4e8':'#fff')+'">'+(self.names[k]?self.names[k]+' ':'')+Math.round(s[i])+self.unit+'</b>'}).join(''))});
 this.onLeave=function(){self.guide.setAttribute('stroke-opacity',0);self.hov.forEach(function(h){h.setAttribute('opacity',0)})}};
Chart.prototype.d_line=function(v){var ser=Array.isArray(v[0])?v:[v],self=this,H=this.H,base=H-this.B;
 ser.forEach(function(s,k){var pts=s.map(function(y,i){return [self.xs[i],self.Y(y)]}),d=smooth(pts);self.paths[k].setAttribute('d',d);self.areas[k].setAttribute('d',d+' L'+pts[pts.length-1][0]+','+base+' L'+pts[0][0]+','+base+'Z');
  var ds=self.dots[k];if(!ds.length)pts.forEach(function(){ds.push(S('circle',{r:0,fill:self.cols[k],style:'transition:r .4s var(--ease)'},self.svg))});pts.forEach(function(p,i){ds[i].setAttribute('cx',p[0]);ds[i].setAttribute('cy',p[1])})})};
Chart.prototype.start_line=function(){var self=this,v=this.vals();this.cur=v;this.draw(v);
 this.paths.forEach(function(p,k){var L=p.getTotalLength();if(RM){self.areas[k].setAttribute('opacity',1);self.dots[k].forEach(function(d){d.setAttribute('r',3)});return}p.style.strokeDasharray=L;p.style.strokeDashoffset=L;p.getBoundingClientRect();p.style.transition='stroke-dashoffset 1.6s cubic-bezier(.65,0,.35,1)';p.style.strokeDashoffset=0;self.areas[k].setAttribute('opacity',1);self.dots[k].forEach(function(d,i){setTimeout(function(){d.setAttribute('r',3)},300+i*(1300/self.dots[k].length))})})};
Chart.prototype.b_bars=function(){var self=this;this.mk(600,240);var all=Object.keys(this.sets).map(function(k){return self.sets[k]});this.axes(all,240);var s=this.vals(),ser=Array.isArray(s[0])?s:[s];this.rects=[];
 var n=this.labels.length,slot=(this.W-this.L-this.R)/n,bw=Math.min(40,slot*.62/ser.length);this.bw=bw;this.slot=slot;
 ser.forEach(function(_,k){self.rects.push(self.labels.map(function(){return S('rect',{rx:1,width:bw,fill:self.cols[k],'fill-opacity':k?.85:1,style:'transition:opacity .25s'},self.svg)}))});
 this.svg.addEventListener('pointermove',function(ev){if(!self.cur)return;var x=self.px(ev),i=Math.max(0,Math.min(n-1,Math.floor((x-self.L)/slot)));var v=self.cur,ser=Array.isArray(v[0])?v:[v];self.rects.forEach(function(r){r.forEach(function(e,j){e.style.opacity=j===i?1:.45})});
  self.showTip(self.L+slot*i+slot/2,self.Y(Math.max.apply(null,ser.map(function(s){return s[i]}))),self.labels[i]+ser.map(function(s,k){return '<b>'+(self.names[k]?self.names[k]+' ':'')+Math.round(s[i])+self.unit+'</b>'}).join(''))});
 this.onLeave=function(){self.rects.forEach(function(r){r.forEach(function(e){e.style.opacity=1})})}};
Chart.prototype.d_bars=function(v){var ser=Array.isArray(v[0])?v:[v],self=this,base=this.H-this.B;ser.forEach(function(s,k){s.forEach(function(y,i){var yy=self.Y(y),x=self.L+self.slot*i+(self.slot-self.bw*ser.length-3*(ser.length-1))/2+k*(self.bw+3);var r=self.rects[k][i];r.setAttribute('x',x);r.setAttribute('y',yy);r.setAttribute('height',Math.max(0,base-yy))})})};
Chart.prototype.start_bars=function(){this.cur=zero(this.vals());this.set(this.key)};
Chart.prototype.b_donut=function(){var self=this;this.mk(220,220);this.segs=[];this.vals().forEach(function(_,i){var sg=S('circle',{cx:110,cy:110,r:84,fill:'none',stroke:self.cols[i%self.cols.length],'stroke-width':14,style:'transition:stroke-width .3s var(--ease);cursor:pointer'},self.svg);self.segs.push(sg);
  sg.addEventListener('pointerenter',function(){sg.setAttribute('stroke-width',20);var v=self.cur||self.vals(),t=v.reduce(function(a,b){return a+b},0);self.ctr.textContent=Math.round(v[i]/t*100)+'%';self.ctrl.textContent=self.labels[i]});sg.addEventListener('pointerleave',function(){sg.setAttribute('stroke-width',14);self.cc()})});
 this.svg.style.transform='rotate(-90deg)';
 this.ctr=S('text',{x:110,y:112,'text-anchor':'middle',style:'font:700 30px var(--f-comp);fill:var(--fg);transform:rotate(90deg);transform-origin:110px 110px'},this.svg);this.ctrl=S('text',{x:110,y:134,'text-anchor':'middle',style:'font:500 12px var(--f-comp);transform:rotate(90deg);transform-origin:110px 110px'},this.svg);
 var lg=document.createElement('div');lg.className='legend';lg.style.justifyContent='center';lg.innerHTML=this.labels.map(function(l,i){return '<span><i style="background:'+self.cols[i%self.cols.length]+'"></i>'+l+'</span>'}).join('');this.el.insertBefore(lg,this.tip);this.svg.style.maxWidth='240px';this.svg.style.margin='0 auto';this.cc()};
Chart.prototype.cc=function(){this.ctr.textContent=this.el.dataset.center||'';this.ctrl.textContent=this.el.dataset.centerLabel||''};
Chart.prototype.d_donut=function(v){var c=2*Math.PI*84,t=v.reduce(function(a,b){return a+b},0)||1,acc=0,self=this;v.forEach(function(x,i){var len=x/t*c,vis=Math.max(0,len-(len>6?4:0));self.segs[i].setAttribute('stroke-dasharray',vis+' '+(c-vis));self.segs[i].setAttribute('stroke-dashoffset',-acc);acc+=len})};
Chart.prototype.start_donut=function(){this.cur=zero(this.vals());this.set(this.key)};
Chart.prototype.b_radar=function(){var self=this;this.mk(320,300);var n=this.labels.length,cx=160,cy=148,R=100;this.cx=cx;this.cy=cy;this.R=R;
 for(var l=1;l<=4;l++){var pts=this.labels.map(function(_,i){var a=-Math.PI/2+i*2*Math.PI/n;return (cx+Math.cos(a)*R*l/4)+','+(cy+Math.sin(a)*R*l/4)}).join(' ');S('polygon',{points:pts,fill:l===4?'rgba(67,97,238,.03)':'none',stroke:'rgba(11,20,38,.1)'},this.svg)}
 this.labels.forEach(function(lb,i){var a=-Math.PI/2+i*2*Math.PI/n;S('line',{x1:cx,y1:cy,x2:cx+Math.cos(a)*R,y2:cy+Math.sin(a)*R,stroke:'rgba(11,20,38,.1)'},self.svg);var t=S('text',{x:cx+Math.cos(a)*(R+18),y:cy+Math.sin(a)*(R+16)+4,'text-anchor':Math.abs(Math.cos(a))<.2?'middle':Math.cos(a)>0?'start':'end',style:'font:600 12px var(--f-comp);fill:var(--mute)'},self.svg);t.textContent=lb});
 var s=this.vals(),ser=Array.isArray(s[0])?s:[s];this.polys=ser.map(function(_,k){return S('polygon',{fill:self.cols[k],'fill-opacity':.08,stroke:self.cols[k],'stroke-width':1.8,'stroke-linejoin':'round'},self.svg)});this.pd=ser.map(function(s,k){return s.map(function(){return S('circle',{r:4,fill:'#fff',stroke:self.cols[k],'stroke-width':2.5},self.svg)})});
 this.svg.addEventListener('pointermove',function(ev){if(!self.cur)return;var r=self.svg.getBoundingClientRect(),x=(ev.clientX-r.left)*self.W/r.width-cx,y=(ev.clientY-r.top)*self.H/r.height-cy,a=Math.atan2(y,x)+Math.PI/2;if(a<0)a+=2*Math.PI;var i=Math.round(a/(2*Math.PI/n))%n,v=self.cur,ser=Array.isArray(v[0])?v:[v];var an=-Math.PI/2+i*2*Math.PI/n,vv=ser[0][i];
  self.showTip(cx+Math.cos(an)*R*vv/100,cy+Math.sin(an)*R*vv/100,self.labels[i]+ser.map(function(s,k){return '<b>'+(self.names[k]?self.names[k]+' ':'')+Math.round(s[i])+'</b>'}).join(''))})};
Chart.prototype.d_radar=function(v){var ser=Array.isArray(v[0])?v:[v],n=this.labels.length,self=this;ser.forEach(function(s,k){var pts=s.map(function(x,i){var a=-Math.PI/2+i*2*Math.PI/n;return [self.cx+Math.cos(a)*self.R*x/100,self.cy+Math.sin(a)*self.R*x/100]});self.polys[k].setAttribute('points',pts.map(function(p){return p.join(',')}).join(' '));pts.forEach(function(p,i){self.pd[k][i].setAttribute('cx',p[0]);self.pd[k][i].setAttribute('cy',p[1])})})};
Chart.prototype.start_radar=function(){this.cur=zero(this.vals());this.set(this.key)};
Chart.prototype.b_scatter=function(){var self=this;this.mk(600,360);var W=600,H=360,P=34,q=JSON.parse(this.el.dataset.quads||'["","","",""]');
 var qc=[],hw=(W-2*P)/2,hh=(H-2*P)/2;
 [[P+hw,P],[P,P],[P,P+hh],[P+hw,P+hh]].forEach(function(p,i){S('rect',{x:p[0],y:p[1],width:hw,height:hh,fill:i===0?'rgba(67,97,238,.06)':'none',stroke:'rgba(11,20,38,.16)'},self.svg);var t=S('text',{x:p[0]+(i%3===0?hw-12:12),y:p[1]+22,'text-anchor':i%3===0?'end':'start',style:'font:700 12px var(--f-comp);fill:var(--mute)'},self.svg);t.textContent=q[i]});
 var xa=S('text',{x:W/2,y:H-8,'text-anchor':'middle'},this.svg);xa.textContent=this.el.dataset.x||'';var ya=S('text',{x:12,y:H/2,'text-anchor':'middle',transform:'rotate(-90 12 '+H/2+')'},this.svg);ya.textContent=this.el.dataset.y||'';
 this.pts=JSON.parse(this.el.dataset.points).map(function(p,i){var g=S('g',{style:'cursor:pointer'},self.svg),cx=P+p.x/100*(W-2*P),cy=H-P-p.y/100*(H-2*P),col=p.rec?'#4361ee':'#8495e0';
  var c=S('circle',{cx:cx,cy:cy,r:0,fill:col,stroke:'#fff','stroke-width':2,style:'transition:r .7s var(--ease) '+(i*.08)+'s'},g);var t=S('text',{x:cx+(p.x>82?-14:14),y:cy+4,'text-anchor':p.x>82?'end':'start',opacity:0,style:'font:'+(p.rec?'700 13px':'600 12px')+' var(--f-comp);fill:'+(p.rec?'#3450d1':'#5b6a84')+';transition:opacity .6s ease '+(.4+i*.08)+'s'},g);t.textContent=p.l;
  g.addEventListener('pointerenter',function(){self.cur=1;self.showTip(cx,cy,p.l+'<b>'+(p.t||'')+'</b>')});return {c:c,t:t,r:p.rec?9:6,cx:cx,cy:cy,g:g,rec:p.rec}})};
Chart.prototype.start_scatter=function(){this.pts.forEach(function(p,i){p.c.setAttribute('r',p.r);p.t.setAttribute('opacity',1);if(RM)return;for(var k=0;k<14;k++){var a=Math.random()*6.283,d=34+Math.random()*50,c=S('circle',{cx:p.cx+Math.cos(a)*d,cy:p.cy+Math.sin(a)*d,r:1.4,fill:'#4361ee',opacity:.8,style:'transition:transform .9s cubic-bezier(.16,1,.3,1) '+(i*.08)+'s,opacity .9s ease '+(i*.08+.2)+'s'},p.g);c.getBoundingClientRect();c.style.transform='translate('+(-Math.cos(a)*d)+'px,'+(-Math.sin(a)*d)+'px)';c.style.opacity=0;(function(c){setTimeout(function(){c.remove()},1800+i*80)})(c)}})};
Chart.prototype.d_scatter=function(){};
function chartStart(el){var c=el._c;if(!c||c.started)return;c.started=true;var f=c['start_'+c.type];if(f)f.call(c)}
function charts(){$$('.chart').forEach(function(el){el._c=new Chart(el)})}
/* ---- navigation data (origin/master components/layout/navMenus.ts 와 1:1) ---- */
var MENUS=[
 {id:'exp',label:'경험 기록',to:'experiences',ch:[['경험 목록','experiences'],['새 경험 기록','experience-form']]},
 {id:'ana',label:'직무 분석',to:'analysis',ch:[['내 직무 분석','analysis'],['직무 카드','cards'],['직무 목록','jobs'],['직무 비교','job-compare']]},
 {id:'lab',label:'실험실',to:'experiments',ch:[['내 실험','experiments'],['실험 제안 받기','proposals'],['챌린지','challenges']]},
 {id:'job',label:'채용 공고',to:'postings',ch:[['공고 검색','postings','등록 공고와 공공기관 공고'],['관심 공고','scraps','저장한 공고와 지원 현황'],['내 일정','schedules','지원 일정과 마감']]},
 {id:'com',label:'커뮤니티',to:'community',ch:[['실험 후기','community'],['멘토 Q&A','community'],['자유','community'],['팀 모집','community']]},
 {id:'adm',label:'운영',to:'admin-postings',tag:'관리자',ch:[['공고','admin-postings'],['요구사항','admin-requirements'],['챌린지','admin-challenges'],['대시보드','admin-dashboard'],['회원','admin-users'],['설정','admin-settings']]}];
var ACCOUNT=[['마이페이지','mypage'],['내 활동','community-activity'],['내 팀','team'],['공유 관리','shares'],['GitHub 연결','github'],['로그아웃','login']];
function href(f){return BASE+'pages/'+f+'.html'}
function shell(){
 var b=document.body,page=b.dataset.page||'',menu=b.dataset.menu||'',mode=b.dataset.shell||'app';
 var tw=document.createElement('div');tw.className='toasts';tw.id='toasts';b.appendChild(tw);
 if(mode==='bare'){b.classList.add('shell-bare');return}
 var main=document.createElement('main');main.className='main';
 Array.prototype.slice.call(b.children).forEach(function(n){if(n===tw||n.tagName==='SCRIPT'||n.classList.contains('scrim')||n.classList.contains('scrollhint')||n.classList.contains('dock'))return;main.appendChild(n)});
 var pm=MENUS.map(function(m){return '<a href="'+href(m.to)+'" data-m="'+m.id+'" class="'+(m.id===menu?'on':'')+'">'+m.label+(m.tag?'<span class="tg">'+m.tag+'</span>':'')+'</a>'}).join('');
 var hd='<header class="hd" id="hd"><button class="ib menu-btn" id="mb" aria-label="메뉴 열기">'+M.icon('menu')+'</button><a class="logo" href="'+href('home')+'"><img src="'+BASE+'assets/brand/fitroute-logo.svg" alt="fitroute"></a><nav class="pm" id="pm" aria-label="주 메뉴">'+pm+'</nav>'
 +'<div class="hr2"><div class="ddw"><button class="ib" id="bell" aria-label="알림 3건" aria-expanded="false" aria-haspopup="true">'+M.icon('bell')+'<span class="bd">3</span></button>'
 +'<div class="dd" id="ddn" role="menu"><div class="dh"><b>알림</b><span class="xs faint">읽지 않음 3</span></div>'
 +['멘토 박지수님이 첨삭 코멘트를 남겼어요|5분 전','팀원 이도윤님이 실험에 참여했어요|1시간 전','카카오 공고 마감이 3일 남았어요|어제'].map(function(t){t=t.split('|');return '<a class="di" href="'+href('notifications')+'"><span class="xs" style="margin-top:7px;width:6px;height:6px;border-radius:50%;background:var(--blue);flex:none"></span><span>'+t[0]+'<br><span class="xs faint">'+t[1]+'</span></span></a>'}).join('')
 +'<div class="ln"></div><a class="di comp" style="justify-content:center;font-weight:600" href="'+href('notifications')+'">알림 전체 보기</a></div></div>'
 +'<div class="ddw"><button class="av" id="acct" aria-label="내 계정 메뉴" aria-expanded="false" aria-haspopup="true">홍</button><div class="dd" id="dda" role="menu" style="width:220px"><div class="dh"><b>홍길동</b></div>'
 +ACCOUNT.map(function(a){return '<a class="di" href="'+href(a[1])+'" role="menuitem">'+a[0]+'</a>'}).join('')+'</div></div></div></header>';
 var mg='<div class="mega" id="mega" role="region" aria-label="전체 메뉴">'+MENUS.map(function(m,i){return '<div class="mc'+(m.id===menu?' on':'')+'" style="--i:'+i+'"><h4>'+m.label+'</h4>'+m.ch.map(function(c){return '<a href="'+href(c[1])+'" class="'+(c[1]===page?'on':'')+'">'+c[0]+(c[2]?'<small>'+c[2]+'</small>':'')+'</a>'}).join('')+'</div>'}).join('')+'</div><div class="mscrim" id="mscrim"></div>';
 var mm='<div class="mm" id="mm" role="dialog" aria-modal="true" aria-label="전체 메뉴"><div class="top"><img src="'+BASE+'assets/brand/fitroute-logo.svg" height="24" alt="fitroute"><button class="ib" id="mmx" aria-label="메뉴 닫기">'+M.icon('close')+'</button></div>'
 +MENUS.map(function(m){return '<details'+(m.id===menu?' open':'')+'><summary class="'+(m.id===menu?'on':'')+'">'+m.label+'</summary>'+m.ch.map(function(c){return '<a href="'+href(c[1])+'" class="'+(c[1]===page?'on':'')+'">'+c[0]+'</a>'}).join('')+'</details>'}).join('')
 +'<details><summary>내 계정</summary>'+ACCOUNT.map(function(a){return '<a href="'+href(a[1])+'">'+a[0]+'</a>'}).join('')+'</details></div>';
 var ft='<footer class="foot"><span class="lb">© 2026 Fitroute</span><span><a class="sm mute" href="'+href('legal')+'">소개</a><a class="sm mute" href="'+href('legal')+'">이용약관</a><a class="sm mute" href="'+href('legal')+'">개인정보 처리방침</a></span></footer>';
 var fab='<button class="fab" id="fab" aria-label="Fitroute 도우미 열기" aria-expanded="false">도우미</button><div class="ap" id="ap" role="dialog" aria-label="Fitroute 도우미"><div class="dh" style="display:flex;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--line)"><b class="comp">Fitroute 도우미</b><button class="xs faint" id="apx" aria-label="도우미 닫기">닫기</button></div><div style="padding:16px"><p class="sm mute">이용법과 직무 정보를 안내해요. 답변은 공개 자료 기준이에요.</p><div class="chips" style="margin:12px 0"><span class="chip">분석은 어떻게 하나요?</span><span class="chip">백엔드가 하는 일</span></div><div style="display:flex;gap:8px"><input class="in" style="height:40px" placeholder="이용법·직무 질문 (500자 이내)" aria-label="질문 입력"><button class="btn pri sm" data-toast="답변은 준비 중이에요">보내기</button></div></div></div>';
 b.insertBefore(main,tw);main.insertAdjacentHTML('beforebegin',hd+mg+mm);main.insertAdjacentHTML('afterend',ft);b.insertAdjacentHTML('beforeend',fab);
 var mega=$('#mega'),sc=$('#mscrim'),pmEl=$('#pm'),closeT;
 function openM(id){clearTimeout(closeT);mega.classList.add('open');sc.classList.add('open');$$('a',pmEl).forEach(function(a){a.classList.toggle('hot',a.dataset.m===id)});$$('.dd').forEach(function(d){d.classList.remove('open')})}
 function closeM(){mega.classList.remove('open');sc.classList.remove('open');$$('a',pmEl).forEach(function(a){a.classList.remove('hot')})}
 function later(){closeT=setTimeout(closeM,160)}
 $$('a',pmEl).forEach(function(a){a.addEventListener('pointerenter',function(){openM(a.dataset.m)});a.addEventListener('focus',function(){openM(a.dataset.m)})});
 [pmEl,mega].forEach(function(e){e.addEventListener('pointerleave',later);e.addEventListener('pointerenter',function(){clearTimeout(closeT)})});
 mega.addEventListener('focusout',function(e){if(!mega.contains(e.relatedTarget)&&!pmEl.contains(e.relatedTarget))later()});
 sc.addEventListener('click',closeM);
 function dd(btn,pan){btn.addEventListener('click',function(e){e.stopPropagation();var o=!pan.classList.contains('open');$$('.dd').forEach(function(d){d.classList.remove('open')});$$('[aria-haspopup]').forEach(function(x){x.setAttribute('aria-expanded','false')});closeM();if(o){pan.classList.add('open');btn.setAttribute('aria-expanded','true')}})}
 dd($('#bell'),$('#ddn'));dd($('#acct'),$('#dda'));
 document.addEventListener('click',function(e){if(!e.target.closest('.ddw'))$$('.dd').forEach(function(d){d.classList.remove('open')});$$('[aria-haspopup]').forEach(function(x){x.setAttribute('aria-expanded',String($('.dd.open',x.parentNode)!==null))})});
 document.addEventListener('keydown',function(e){if(e.key==='Escape'){closeM();$$('.dd.open').forEach(function(d){d.classList.remove('open')});$('#mm').classList.remove('open');$('#ap').classList.remove('open')}});
 var mmE=$('#mm');$('#mb').onclick=function(){mmE.classList.add('open');$('#mmx').focus()};$('#mmx').onclick=function(){mmE.classList.remove('open');$('#mb').focus()};
 $('#fab').onclick=function(){var o=$('#ap').classList.toggle('open');this.setAttribute('aria-expanded',o)};$('#apx').onclick=function(){$('#ap').classList.remove('open')};
}
function skeleton(){
 $$('[data-ld]').forEach(function(el,i){
  if(RM)return;el.classList.add('ldg');var o=document.createElement('div');o.className='sk-ov';el.appendChild(o);
  setTimeout(function(){el.classList.remove('ldg');o.classList.add('out');setTimeout(function(){o.remove()},700)},600+i*130+Math.random()*250);
 });
}
function reveal(){
 var auto='.ph,.grid>*,.list>*,[data-stagger]>*,.cols>*';
 $$(auto).forEach(function(e){if(e.hasAttribute('data-rv')||e.closest('.modal')||e.closest('.stw>[hidden]'))return;e.setAttribute('data-rv','');var p=e.parentNode,idx=Array.prototype.indexOf.call(p.children,e);e.style.setProperty('--i',Math.min(idx,10))});
 var io=new IntersectionObserver(function(es){es.forEach(function(en){if(!en.isIntersecting)return;var e=en.target;io.unobserve(e);e.classList.add('is-in');onShow(e)})},{threshold:.06,rootMargin:'0px 0px -30px 0px'});
 $$('[data-rv],.chart,[data-ring],[data-count],[data-bar],.timeline,canvas[data-loader]').forEach(function(e){io.observe(e)});
 if(RM)$$('[data-rv]').forEach(function(e){e.classList.add('is-in')});
}
M.observe=function(root){};
function onShow(e){
 if(e.matches('[data-count]'))count(e);
 if(e.matches('[data-bar]')&&!e.dataset.done){e.dataset.done=1;setTimeout(function(){e.firstElementChild.style.width=e.dataset.bar+'%'},120)}
 if(e.matches('[data-ring]'))ring(e);if(e.matches('.timeline'))e.classList.add('is-in');
 if(e.matches('.chart'))chartStart(e);
 if(e.matches('canvas[data-loader]'))M.loader(e);
}
function spark(e){if(RM)return;e.style.position='relative';for(var i=0;i<7;i++){var s=document.createElement('i');s.className='spark';s.style.left=(e.offsetWidth+2+Math.random()*4)+'px';s.style.top=(e.offsetHeight*.3+Math.random()*e.offsetHeight*.5)+'px';e.appendChild(s);s.getBoundingClientRect();s.style.transform='translate('+(10+Math.random()*26)+'px,'+(Math.random()*20-10)+'px)';s.style.opacity=0;(function(s){setTimeout(function(){s.remove()},1000)})(s)}}
function count(e){if(e.dataset.done)return;e.dataset.done=1;var to=parseFloat(e.dataset.count),dec=+e.dataset.dec||0,suf=e.dataset.suffix||'',pre=e.dataset.prefix||'';
 tween([0],[to],1400,function(v){e.textContent=pre+v[0].toLocaleString('ko-KR',{minimumFractionDigits:dec,maximumFractionDigits:dec})+suf});setTimeout(function(){spark(e)},1450)}
function ring(e){if(e.dataset.done)return;e.dataset.done=1;var v=+e.dataset.ring,sz=+e.dataset.size||96,sw=+e.dataset.sw||6,r=(sz-sw)/2,c=2*Math.PI*r,col=e.dataset.color||'#4361ee';
 e.classList.add('ringw');e.style.width=e.style.height=sz+'px';
 e.innerHTML='<svg width="'+sz+'" height="'+sz+'"><circle cx="'+sz/2+'" cy="'+sz/2+'" r="'+r+'" fill="none" stroke="rgba(11,20,38,.1)" stroke-width="'+sw+'" stroke-dasharray="1 4"/><circle class="rg" cx="'+sz/2+'" cy="'+sz/2+'" r="'+r+'" fill="none" stroke="'+col+'" stroke-width="'+sw+'" stroke-dasharray="'+c+'" stroke-dashoffset="'+c+'"/></svg><span class="rv">0</span>';
 var rg=$('.rg',e),rv=$('.rv',e);tween([0],[v],1400,function(x){rg.setAttribute('stroke-dashoffset',c*(1-x[0]/100));rv.textContent=Math.round(x[0])+(e.dataset.unit||'')})}
/* 입자 로더: 점이 한곳으로 모였다 흩어지기를 반복한다 */
M.loader=function(cv){if(cv._on)return;cv._on=1;var ctx=cv.getContext('2d'),dpr=Math.min(devicePixelRatio||1,2),w=cv.clientWidth,h=cv.clientHeight;cv.width=w*dpr;cv.height=h*dpr;var N=150,P=[];
 for(var i=0;i<N;i++){var a=i/N*Math.PI*2*3,r=Math.min(w,h)*.28;P.push({hx:w/2+Math.cos(a)*r*(.35+(i%3)*.33),hy:h/2+Math.sin(a)*r*(.35+(i%3)*.33),sx:Math.random()*w,sy:Math.random()*h,ph:Math.random()*6.28})}
 var t0=performance.now();(function f(n){var t=((n-t0)/3200)%1,k=t<.5?1-Math.pow(1-t*2,3):1-Math.pow(1-(1-t)*2,3);if(RM)k=1;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.fillStyle='#0b1426';
  P.forEach(function(p,i){var x=p.sx+(p.hx-p.sx)*k+Math.sin(n/700+p.ph)*(1-k)*6,y=p.sy+(p.hy-p.sy)*k+Math.cos(n/800+p.ph)*(1-k)*6;ctx.globalAlpha=.25+.6*k;ctx.fillStyle=i%9===0?'#4361ee':'#0b1426';ctx.fillRect(x,y,1.8,1.8)});if(!RM&&document.body.contains(cv))requestAnimationFrame(f)})(t0)};
M.state=function(s){document.body.dataset.state=s;$$('.stw').forEach(function(w){var kids=Array.prototype.slice.call(w.children),pick=kids.filter(function(k){return k.dataset.st===s})[0]||kids.filter(function(k){return k.dataset.st==='default'})[0];kids.forEach(function(k){var on=k===pick;if(on&&k.hidden){k.hidden=false;k.classList.remove('st-in');void k.offsetWidth;k.classList.add('st-in');$$('[data-rv]',k).forEach(function(x){x.classList.add('is-in')})}else if(!on)k.hidden=true})})};
function dock(){if(!$('.stw'))return;var d=document.createElement('div');d.className='dock';d.innerHTML='<span>시안 상태</span><div class="seg" id="dk"><button class="on" data-s="default">기본</button><button data-s="loading">로딩</button><button data-s="empty">비어 있음</button><button data-s="error">오류</button></div>';document.body.appendChild(d);
 M.state('default');d.addEventListener('click',function(e){var b=e.target.closest('button[data-s]');if(b)M.state(b.dataset.s)})}
function chartStart(el){var c=el._c;if(!c||c.started)return;c.started=true;var f=c['start_'+c.type];if(f)f.call(c)}
function charts(){$$('.chart').forEach(function(el){el._c=new Chart(el)})}
function ui(){
 document.addEventListener('click',function(e){
  var o=e.target.closest('[data-open]');if(o){e.preventDefault();var m=$(o.dataset.open);m&&m.classList.add('open')}
  var c=e.target.closest('[data-close]');if(c){var sc=c.closest('.scrim');sc&&sc.classList.remove('open')}
  if(e.target.classList&&e.target.classList.contains('scrim'))e.target.classList.remove('open');
  var t=e.target.closest('[data-toast]');if(t){M.toast(t.dataset.toast)}
  var sw=e.target.closest('.sw');if(sw)sw.classList.toggle('on');
  var chp=e.target.closest('button.chip[data-tog]');if(chp)chp.classList.toggle('on');
  var sh=e.target.closest('[data-scrolldown]');if(sh)scrollBy({top:innerHeight*.85,behavior:'smooth'});
  var a=e.target.closest('a[href]');if(a&&!(('onpagereveal' in window)&&location.protocol!=='file:')&&/\.html(#.*)?$/.test(a.getAttribute('href'))&&!e.ctrlKey&&!e.metaKey&&a.target!=='_blank'){e.preventDefault();document.body.classList.add('leaving');setTimeout(function(){location.href=a.href},200)}
 });
 document.addEventListener('keydown',function(e){if(e.key==='Escape')$$('.scrim.open').forEach(function(s){s.classList.remove('open')})});
 $$('.seg').forEach(function(sg){var pill=document.createElement('span');pill.className='pill';sg.prepend(pill);function mv(){var on=$('button.on',sg);if(!on)return;pill.style.left=on.offsetLeft+'px';pill.style.width=on.offsetWidth+'px'}
  sg.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;$$('button',sg).forEach(function(x){x.classList.toggle('on',x===b)});mv();if(b.dataset.chart&&M.charts[b.dataset.chart])M.charts[b.dataset.chart].set(b.dataset.set);if(b.dataset.show){$$(sg.dataset.panes).forEach(function(p){p.classList.toggle('on',p.id===b.dataset.show)})}});
  mv();document.fonts&&document.fonts.ready.then(mv);addEventListener('resize',mv)});
 $$('[data-tabs]').forEach(function(t){var ind=document.createElement('span');ind.className='ind';t.appendChild(ind);function mv(){var on=$('button.on',t);if(on){ind.style.left=on.offsetLeft+'px';ind.style.width=on.offsetWidth+'px'}}
  t.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;$$('button',t).forEach(function(x){x.classList.toggle('on',x===b)});$$(t.dataset.tabs).forEach(function(p){p.classList.toggle('on','#'+p.id===b.dataset.pane)});mv()});mv();document.fonts&&document.fonts.ready.then(mv)});
 if(document.body.hasAttribute('data-scrollhint')){var h=document.createElement('button');h.className='scrollhint';h.setAttribute('data-scrolldown','');h.setAttribute('aria-label','아래로');h.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';document.body.appendChild(h);addEventListener('scroll',function(){h.classList.toggle('gone',scrollY>80)},{passive:true})}
 $$('textarea[data-count-chars]').forEach(function(t){var o=$(t.dataset.countChars);var f=function(){o.textContent=t.value.length};t.addEventListener('input',f);f()});
 $$('form[data-validate]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();var bad=false;$$('.field',f).forEach(function(fl){var i=$('.in,.ta',fl);if(i&&i.required&&!i.value.trim()){fl.classList.remove('bad');void fl.offsetWidth;fl.classList.add('bad');bad=true}else fl.classList.remove('bad')});M.toast(bad?'빈 항목을 확인해 주세요':'저장했어요')})});
}
M.toast=function(msg){var w=$('#toasts');if(!w)return;var t=document.createElement('div');t.className='toast';t.innerHTML='<i></i>'+msg;w.appendChild(t);setTimeout(function(){t.classList.add('out');setTimeout(function(){t.remove()},500)},2800)};
M.init=function(){document.body.classList.toggle('vt',('onpagereveal' in window)&&location.protocol!=='file:');shell();charts();dock();skeleton();reveal();ui();document.dispatchEvent(new Event('mock:ready'))};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',M.init);else M.init();
})();
