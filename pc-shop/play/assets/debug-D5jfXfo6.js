import{l as T,c as B,g as C,s as G,u as j,f as x,e as F,a as l,C as M,b as R,i as S,d as A,h as E,t as H,G as w,j as q,w as D,k as W}from"./index-Df1KJBRx.js";const d=T(),h=B("paid"),n=t=>document.getElementById(t);let a=null,i={};const k=n("rep"),b=n("seed"),y=n("unlockedOnly"),I=n("arch"),g=n("price"),$=()=>Number(k.value)||0;I.innerHTML='<option value="">🎲 랜덤 손님 (평판 기준)</option>'+d.archetypes.map(t=>`<option value="${t.id}">${t.name} (평판 ${t.minRep}+)</option>`).join("");n("newCustomer").onclick=()=>{const t=I.value||void 0;try{a=C(d,{seed:Number(b.value),reputation:$(),archetypeId:t,entitlements:h})}catch(e){alert(String(e));return}b.value=String(Number(b.value)+1),i=a.existing?{...a.existing}:{},g.value="",n("result").innerHTML="",p()};n("fillBest").onclick=()=>{if(!a)return;const t=G(d,{targets:a.targets,prefs:a.prefs,filter:y.checked?j($(),h):void 0,locked:a.locked,existing:a.existing});if(!t)return alert("이 부품 목록으론 풀 수 없어요");i={...t.build},p()};n("fillQuote").onclick=()=>{if(a?.quote){i={};for(const t of a.quote.partIds){const e=d.byId.get(t);i[e.category]=e}p()}};n("clear").onclick=()=>{i=a?.existing?{...a.existing}:{},p()};y.onchange=()=>f();k.onchange=()=>f();n("sell").onclick=()=>{if(!a)return alert("먼저 손님을 입장시켜 주세요");const t=Number(g.value)||x(i,a);g.value=String(t);const e=F(d,{request:a,build:i,price:t}),c={sold:"✅ 판매 성공",boot_fail:"💥 부팅 실패",refused_price:"🙅 예산 초과로 거절",refused_perf:"🙅 성능 부족으로 거절",refused_unhappy:"😕 마음에 안 들어 거절",invalid_locked:"⛔ 바꾸면 안 되는 부품을 건드림"},s="★".repeat(Math.floor(e.stars))+(e.stars%1?"½":"");n("result").innerHTML=`
    <div><b>${c[e.outcome]}</b> ${e.stars?`<span class="stars">${s}</span> <span class="muted">${e.stars}점</span>`:""}</div>
    ${e.feedback.map(u=>`<div class="bubble" style="background:${u.positive?"#e9f7ef":"#fdeceb"};border-color:${u.positive?"#bfe5cf":"#f3c6c1"}">${u.text}</div>`).join("")}
    <table style="margin-top:6px">
      <tr><td>성능 만족</td><td>${m(e.perfFit)}</td></tr>
      <tr><td>가격 만족</td><td>${m(e.priceFit)}</td></tr>
      <tr><td>취향 만족</td><td>${m(e.prefFit)}</td></tr>
      <tr><td>매출 (×${a.quantity})</td><td>${l(e.revenue)}</td></tr>
      <tr><td><b>이익</b></td><td><b style="color:${e.profit>=0?"var(--ok)":"var(--bad)"}">${l(e.profit)}</b></td></tr>
      <tr><td>평판 변화</td><td>${e.repDelta>=0?"+":""}${e.repDelta}</td></tr>
    </table>
    <button class="ghost" id="applyRep" style="margin-top:8px">평판 반영하기 (${$()} → ${Math.max(0,$()+e.repDelta)})</button>`,n("applyRep").onclick=()=>{k.value=String(Math.max(0,$()+e.repDelta)),f()}};function p(){_(),f(),v()}function _(){const t=n("customer");if(!a){t.innerHTML='<span class="muted">「손님 입장」을 눌러보세요.</span>';return}const e=d.archetypesById.get(a.archetypeId),c=Object.entries(a.prefs).filter(([,s])=>s).map(([s])=>({white:"화이트",rgb:"RGB",small:"소형",quiet:"저소음"})[s]);t.innerHTML=`
    <h2>${e.name} <span class="sub">${a.quantity>1?`${a.quantity}대 · `:""}예산 ${l(a.budget)}${e.budgetMode==="unlimited"?" (상관없음)":""}</span></h2>
    ${a.lines.map(s=>`<div class="bubble">${s}</div>`).join("")}
    <div style="margin-top:6px">${a.targets.map(s=>`<span class="pill">🎯 ${L(s)}</span>`).join("")}
    ${c.map(s=>`<span class="pill">💗 ${s}</span>`).join("")}
    ${a.locked?`<span class="pill">🔒 ${a.locked.map(s=>M[s]).join("·")} 교체 불가</span>`:""}</div>
    <div class="sub" style="margin-top:4px">참고: 최저 정답 견적가 ${l(a.referenceCost)}</div>`,n("fillQuote").hidden=!a.quote}function f(){const t=n("slots");t.innerHTML="";for(const e of R){const c=document.createElement("div");c.className="slot";const s=a?.locked?.includes(e)??!1,u=d.byCategory[e].filter(r=>!y.checked||S(r,$(),h)||i[e]?.id===r.id||a?.existing?.[e]?.id===r.id),o=document.createElement("select");o.disabled=s,o.innerHTML='<option value="">— 없음 —</option>'+u.map(r=>`<option value="${r.id}" ${i[e]?.id===r.id?"selected":""}>${r.name} · ${l(r.msrp)} ${O(r)}${N(r)}${a?.existing?.[e]?.id===r.id?" (손님 것)":""}</option>`).join(""),o.onchange=()=>{const r=o.value?d.byId.get(o.value):void 0;i[e]=r,v()},c.innerHTML=`<b>${M[e]}${s?" 🔒":""}</b>`,c.appendChild(o),t.appendChild(c)}v()}function v(){const t=A(i),e=E(i,d.games);n("check").innerHTML=`
    ${t.ok?'<div class="issue good">✅ 부팅 가능</div>':`<div class="issue fatal">💥 부팅 실패 연출: <b>${t.bootFail}</b></div>`}
    ${t.issues.map(o=>`<div class="issue ${o.severity}">${o.severity==="fatal"?"⛔":"⚠️"} ${o.message}</div>`).join("")}
    <table style="margin-top:6px">
      <tr><td>소비 전력</td><td>${t.powerDraw}W ${i.psu?`/ ${i.psu.wattage}W (${Math.round(t.psuLoad*100)}%)`:""}</td></tr>
      <tr><td>발열 / 케이스 배출</td><td>${t.heat}W / ${t.heatCapacity}W</td></tr>
      <tr><td>소음</td><td>${"🔊".repeat(Math.min(6,t.noise))}</td></tr>
    </table>`;const c=a?a.targets.map(o=>{const r=H(o,e,d.gamesById);return`<tr><td>🎯 ${L(o)}</td><td style="color:${r>=1?"var(--ok)":r>=.7?"var(--warn)":"var(--bad)"}">${m(r)}</td></tr>`}).join(""):"";n("perf").innerHTML=`
    ${c?`<table>${c}</table><br/>`:""}
    <table>
      ${d.games.map(o=>{const r=e.games[o.id];return`<tr><td>${o.name}</td><td>${w[r.grade]} · ${q[r.grade]} <span class="muted">(${r.score.toFixed(0)})</span></td></tr>`}).join("")}
    </table><br/>
    <table>
      <tr><td>게임 종합</td><td>${e.workloads.gaming.toFixed(0)}</td></tr>
      <tr><td>영상 편집</td><td>${e.workloads.editing.toFixed(0)}</td></tr>
      <tr><td>방송</td><td>${e.workloads.streaming.toFixed(0)}</td></tr>
      <tr><td>AI</td><td>${e.workloads.ai.toFixed(0)}</td></tr>
      <tr><td>사무</td><td>${e.workloads.office.toFixed(0)}</td></tr>
    </table>`;const s=x(i,a??void 0),u=D(i,a??void 0);n("priceInfo").innerHTML=`원가 ${l(u)} · 적정가(시장가+조립비) <b>${l(s)}</b>${a?` · 손님 예산 ${l(a.budget)}`:""}`,g.placeholder=String(s)}function L(t){return t.kind==="game"?`${d.gamesById.get(t.gameId)?.name} ${w[t.minGrade]} 이상`:t.kind==="workload"?`${{gaming:"게임 종합",editing:"영상 편집",office:"사무",ai:"AI",streaming:"방송"}[t.workload]} ${t.min}점`:`${{ramGB:"RAM",vramGB:"VRAM",storageGB:"저장공간"}[t.spec]} ${t.spec==="storageGB"?W(t.min):`${t.min}GB`} 이상`}function N(t){switch(t.category){case"cpu":return` [${t.socket} · ${t.tdp}W${t.igpu?" · 내장":""}${t.stockCooler?"":" · 쿨러별도"}]`;case"mobo":return` [${t.socket} · ${t.formFactor} · ${t.ramType}]`;case"ram":return` [${t.ramType}]`;case"gpu":return` [${t.power}W · ${t.lengthMm}mm]`;case"ssd":return` [${t.iface}]`;case"psu":return"";case"case":return` [${t.forms.join("/")} · GPU ${t.maxGpuMm}mm]`;case"cooler":return` [${t.capacityW}W · ${t.type==="aio"?`수랭 ${t.radiatorMm}`:`${t.heightMm}mm`}]`}}const O=t=>(t.color==="white"?"⚪":"")+(t.rgb?"🌈":""),m=t=>`${Math.round(t*100)}%`;p();
