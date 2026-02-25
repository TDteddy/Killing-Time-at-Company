// ============================================================
// ui.js — UI 렌더링 (서버 상태 기반, 모든 액션은 API 호출)
// ============================================================
'use strict';

/* ---- 클라이언트 전용 유틸 (표시용) ---- */
function formatTime(sec) {
  sec = Math.ceil(sec);
  if (sec < 60) return sec + '초';
  if (sec < 3600) return Math.floor(sec / 60) + '분 ' + (sec % 60) + '초';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h + '시간 ' + m + '분';
}

function equipmentName(eq) {
  const gradeTag = `[${eq.grade}]`;
  const slotName = DATA.slotLabels[eq.slot];
  let prefixStr = '', suffixStr = '';
  (eq.options || []).forEach(opt => {
    const def = DATA.optionMap[opt.id];
    if (!def) return;
    if (DATA.prefixOptions.find(p => p.id === opt.id)) {
      if (!prefixStr) prefixStr = def.label + ' ';
    } else {
      if (!suffixStr) suffixStr = ' ' + def.label;
    }
  });
  return `${gradeTag} ${prefixStr}${slotName}${suffixStr}`;
}

function equipmentStatsText(eq) {
  let parts = [];
  const bs = eq.baseStats || {};
  if (bs.atk) parts.push(`ATK +${bs.atk}`);
  if (bs.def) parts.push(`DEF +${bs.def}`);
  if (bs.hp) parts.push(`HP +${bs.hp}`);
  if (bs.spd) parts.push(`SPD +${bs.spd}`);
  if (bs.luck) parts.push(`LUCK +${bs.luck}`);
  (eq.options || []).forEach(opt => {
    const def = DATA.optionMap[opt.id];
    if (!def) return;
    parts.push(def.negative ? `${def.stat} -${opt.value}${def.unit||''}` : `${def.stat} +${opt.value}${def.unit||''}`);
  });
  return parts.join(', ');
}

function getHeroPowerClient(state, hero) {
  let atk = hero.stats.atk, def_ = hero.stats.def, hp = hero.stats.hp;
  let spd = hero.stats.spd, luck = hero.stats.luck;
  DATA.slots.forEach(slot => {
    const eqId = hero.equipment[slot];
    if (!eqId) return;
    const eq = state.equipment.find(e => e.id === eqId);
    if (!eq) return;
    const bs = eq.baseStats || {};
    atk += bs.atk || 0; def_ += bs.def || 0; hp += bs.hp || 0;
    spd += bs.spd || 0; luck += bs.luck || 0;
    (eq.options || []).forEach(o => {
      if (o.id === 'atk') atk += o.value;
      if (o.id === 'def') def_ += o.value;
      if (o.id === 'hp') hp += o.value;
      if (o.id === 'spd') spd += o.value;
      if (o.id === 'luck') luck += o.value;
    });
  });
  return atk * 2 + def_ * 2 + hp * 0.2 + spd * 1 + luck * 0.5;
}

/* ---- 메인 UI 객체 ---- */
const UI = {
  currentTab: 'base',
  selectedHeroForExpedition: null,
  expeditionMinions: { attacker: 0, defender: 0, scout: 0 },
  selectedExpType: 'gather',
  selectedExpTier: 0,
  craftGrade: 'C',
  craftSlot: 'weapon',
  synthSelect: { first: null, second: null },
  giftInbox: [],
  _busy: false,

  init() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        UI.currentTab = btn.dataset.tab;
        UI.updateTabs();
        UI.renderCurrentTab();
      });
    });
    UI.updateTabs();
  },

  updateTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === UI.currentTab);
    });
    document.querySelectorAll('.tab-content').forEach(tc => {
      tc.classList.toggle('active', tc.id === 'tab-' + UI.currentTab);
    });
  },

  async apiCall(fn) {
    if (UI._busy) return;
    UI._busy = true;
    try {
      const result = await fn();
      if (result && result.state) { G.state = result.state; }
      UI.update();
    } catch (e) {
      alert(e.message);
    } finally {
      UI._busy = false;
    }
  },

  /* ---- 프로그레스 바 ---- */
  progressBar(current, total, width) {
    const pct = Math.min(1, current / Math.max(1, total));
    const filled = Math.round(pct * (width || 20));
    const empty = (width || 20) - filled;
    return '█'.repeat(filled) + '░'.repeat(empty) + ` ${Math.floor(pct * 100)}%`;
  },

  /* ---- 리소스 바 ---- */
  updateResourceBar() {
    const s = G.state;
    if (!s) return;
    let prodPerMin = 0;
    (s.facilities || []).forEach(f => {
      if (f.building || (f.type !== 'farm' && f.type !== 'mine')) return;
      const d = DATA[f.type] && DATA[f.type][f.level - 1];
      if (d) prodPerMin += d.prodPerMin || 0;
    });
    const freeLand = s.resources.land - s.resources.usedLand;
    const activeExp = (s.expeditions || []).filter(e => e.active).length;
    let totalSlots = 1;
    (s.facilities || []).forEach(f => {
      if (f.type === 'outpost' && !f.building) {
        if (f.level >= 1) totalSlots++;
        if (f.level >= 4) totalSlots++;
      }
    });
    const totalMinions = (s.minions.attacker||0) + (s.minions.defender||0) + (s.minions.scout||0);

    document.getElementById('res-bar').innerHTML =
      `<span>보급품: <b>${Math.floor(s.resources.supplies)}</b>${prodPerMin > 0 ? ` <small>(+${prodPerMin}/분)</small>` : ''}</span>` +
      `<span>영혼석: <b>${s.resources.soulStones}</b></span>` +
      `<span>토지: <b>${freeLand}</b>/${s.resources.land}</span>` +
      `<span>원정: <b>${activeExp}</b>/${totalSlots}</span>` +
      `<span>하수인: <b>${totalMinions}</b></span>` +
      `<span>${API.username || ''} Lv.${s.commanderLevel}</span>` +
      `<span class="logout-btn" onclick="API.logout()">로그아웃</span>`;
  },

  /* ---- 기지 탭 ---- */
  renderBase() {
    const s = G.state; if (!s) return;
    let html = '';
    let totalAccum = 0;
    (s.facilities || []).forEach(f => {
      if (!f.building && (f.type === 'farm' || f.type === 'mine')) totalAccum += Math.floor(f.accumulated || 0);
    });

    let prodPerMin = 0;
    (s.facilities || []).forEach(f => {
      if (f.building || (f.type !== 'farm' && f.type !== 'mine')) return;
      const d = DATA[f.type] && DATA[f.type][f.level - 1];
      if (d) prodPerMin += d.prodPerMin || 0;
    });

    html += `<div class="section"><h3>시설 생산 요약</h3>`;
    html += `<p>분당 생산: +${prodPerMin}/분 | 누적: ${totalAccum} 보급품</p>`;
    html += `<button class="btn btn-primary" onclick="UI.apiCall(()=>API.harvest())" ${totalAccum<1?'disabled':''}>수확 (+${totalAccum})</button></div>`;

    html += `<div class="section"><h3>진행 중인 작업</h3>`;
    let hasWork = false;

    (s.expeditions || []).forEach(exp => {
      if (!exp.active) return; hasWork = true;
      const hero = s.heroes.find(h => h.id === exp.heroId);
      const remain = Math.max(0, exp.duration - exp.elapsed);
      html += `<div class="progress-item"><span class="tag tag-exp">${{gather:'채집',explore:'탐사',plunder:'약탈'}[exp.type]} T${exp.tier+1}</span> ${hero?hero.name:'?'} <span class="progress-text">${UI.progressBar(exp.elapsed, exp.duration, 15)}</span> <small>${formatTime(remain)}</small></div>`;
    });

    (s.facilities || []).forEach(f => {
      if (!f.building) return; hasWork = true;
      const remain = Math.max(0, f.buildDuration - f.buildTimer);
      html += `<div class="progress-item"><span class="tag tag-build">건설</span> ${DATA.facilityLabels[f.type]} Lv.${f.isUpgrade?f.level+1:f.level} <span class="progress-text">${UI.progressBar(f.buildTimer, f.buildDuration, 15)}</span> <small>${formatTime(remain)}</small></div>`;
    });

    s.heroes.forEach(hero => {
      if (hero.state !== 'injured') return; hasWork = true;
      const labels = {minor:'경상',major:'중상',critical:'치명상'};
      const total = DATA.injuryDuration[hero.injuryType] || 120;
      html += `<div class="progress-item"><span class="tag tag-injury">${labels[hero.injuryType]}</span> ${hero.name} 휴식 중 <span class="progress-text">${UI.progressBar(total - hero.injuryTimer, total, 15)}</span> <small>${formatTime(hero.injuryTimer)}</small></div>`;
    });

    if (s.forgeQueue) {
      hasWork = true;
      const q = s.forgeQueue;
      html += `<div class="progress-item"><span class="tag tag-forge">${q.action==='craft'?'제작':'합성'}</span> <span class="progress-text">${UI.progressBar(q.timer, q.duration, 15)}</span> <small>${formatTime(Math.max(0,q.duration-q.timer))}</small></div>`;
    }

    if (!hasWork) html += `<p class="muted">진행 중인 작업이 없습니다.</p>`;
    html += `</div>`;
    document.getElementById('tab-base').innerHTML = html;
  },

  /* ---- 원정 탭 ---- */
  renderExpedition() {
    const s = G.state; if (!s) return;
    let html = `<div class="section"><h3>원정 출발</h3>`;
    html += `<div class="btn-group">`;
    ['gather','explore','plunder'].forEach(t => {
      const labels = {gather:'채집 (안전)',explore:'탐사 (중간)',plunder:'약탈 (위험)'};
      html += `<button class="btn ${UI.selectedExpType===t?'btn-primary':'btn-secondary'}" onclick="UI.selectedExpType='${t}';UI.renderExpedition()">${labels[t]}</button>`;
    });
    html += `</div>`;

    html += `<div class="tier-select"><label>티어: </label><select onchange="UI.selectedExpTier=parseInt(this.value);UI.renderExpedition()">`;
    for (let i = 0; i < 10; i++) html += `<option value="${i}" ${UI.selectedExpTier===i?'selected':''}>T${i+1} (전투력 ${DATA.tierPower[i]})</option>`;
    html += `</select></div>`;

    html += `<div class="hero-select"><label>영웅 선택: </label>`;
    const avail = s.heroes.filter(h => h.state === 'idle');
    if (!avail.length) {
      html += `<span class="muted">대기 중인 영웅이 없습니다.</span>`;
    } else {
      avail.forEach(h => {
        const sel = UI.selectedHeroForExpedition === h.id;
        const pw = Math.floor(getHeroPowerClient(s, h));
        html += `<button class="btn hero-select-btn ${sel?'btn-primary':'btn-secondary'}" onclick="UI.selectedHeroForExpedition='${h.id}';UI.renderExpedition()">${h.name} (Lv.${h.level} | 전투력 ${pw})</button> `;
      });
    }
    html += `</div>`;

    html += `<div class="minion-input"><label>하수인 투입 (최대 ${DATA.maxMinionsPerExpedition}명):</label><br>`;
    ['attacker','defender','scout'].forEach(t => {
      html += `<span class="minion-row">${DATA.minions[t].label} (보유 ${s.minions[t]}): <button class="btn-sm" onclick="UI.adjMinion('${t}',-1)">−</button> <b>${UI.expeditionMinions[t]}</b> <button class="btn-sm" onclick="UI.adjMinion('${t}',1)">+</button></span> `;
    });
    html += `</div>`;

    const selHero = s.heroes.find(h => h.id === UI.selectedHeroForExpedition);
    if (selHero) {
      const mc = UI.expeditionMinions;
      let totalPower = getHeroPowerClient(s, selHero);
      totalPower += (mc.attacker||0)*DATA.minions.attacker.power + (mc.defender||0)*DATA.minions.defender.power + (mc.scout||0)*DATA.minions.scout.power;
      const reqPow = DATA.tierPower[UI.selectedExpTier];
      let rate = 0.50 + 0.50*(totalPower-reqPow)/reqPow;
      rate = Math.max(0.05, Math.min(0.95, rate));
      const td = DATA[UI.selectedExpType][UI.selectedExpTier];
      html += `<div class="exp-preview">`;
      html += `<p>총 전투력: <b>${Math.floor(totalPower)}</b> / 요구: <b>${reqPow}</b></p>`;
      html += `<p>예상 성공확률: <b style="color:${rate>0.7?'#4a4':rate>0.4?'#aa4':'#a44'}">${Math.floor(rate*100)}%</b></p>`;
      html += `<p>보상: 보급품 ${td.suppliesMin}~${td.suppliesMax}`;
      if (UI.selectedExpType==='plunder') html += ` | 토지`;
      html += ` | 영혼석 ${Math.floor(td.soulStone*100)}% | 장비 ${Math.floor(td.equipDrop*100)}%</p>`;
      html += `<button class="btn btn-primary btn-large" onclick="UI.doExpedition()">출정!</button></div>`;
    }
    html += `</div>`;

    if ((s.expeditions||[]).filter(e=>e.active).length > 0) {
      html += `<div class="section"><h3>진행 중인 원정</h3>`;
      s.expeditions.forEach(exp => {
        if (!exp.active) return;
        const hero = s.heroes.find(h=>h.id===exp.heroId);
        html += `<div class="progress-item"><span class="tag tag-exp">${{gather:'채집',explore:'탐사',plunder:'약탈'}[exp.type]} T${exp.tier+1}</span> ${hero?hero.name:'?'} <span class="progress-text">${UI.progressBar(exp.elapsed, exp.duration, 20)}</span> <small>${formatTime(Math.max(0,exp.duration-exp.elapsed))}</small></div>`;
      });
      html += `</div>`;
    }
    document.getElementById('tab-expedition').innerHTML = html;
  },

  adjMinion(type, delta) {
    const s = G.state;
    let val = UI.expeditionMinions[type] + delta;
    val = Math.max(0, Math.min(val, s.minions[type]));
    const total = Object.values(UI.expeditionMinions).reduce((a,b)=>a+b,0) - UI.expeditionMinions[type] + val;
    if (total > DATA.maxMinionsPerExpedition) return;
    UI.expeditionMinions[type] = val;
    UI.renderExpedition();
  },

  doExpedition() {
    UI.apiCall(async () => {
      const res = await API.startExpedition(UI.selectedExpType, UI.selectedExpTier, UI.selectedHeroForExpedition, {...UI.expeditionMinions});
      UI.selectedHeroForExpedition = null;
      UI.expeditionMinions = {attacker:0,defender:0,scout:0};
      return res;
    });
  },

  /* ---- 영웅단 탭 ---- */
  renderHeroes() {
    const s = G.state; if (!s) return;
    let html = `<div class="section"><h3>모집</h3>`;
    html += `<div class="btn-group"><button class="btn btn-primary" onclick="UI.apiCall(()=>API.createHero())">영웅 모집 (보급품 ${DATA.heroCreationCost.supplies} + 영혼석 ${DATA.heroCreationCost.soulStones})</button></div>`;
    const heroMax = DATA.heroMaxBase + Math.floor(s.commanderLevel / DATA.heroMaxPerLevel);
    html += `<p class="muted">보유 ${s.heroes.length}/${heroMax}</p>`;

    html += `<div class="btn-group" style="margin-top:8px">`;
    ['attacker','defender','scout'].forEach(t => {
      html += `<button class="btn btn-secondary" onclick="UI.apiCall(()=>API.recruitMinion('${t}'))">${DATA.minions[t].label} 모집 (보급품 ${DATA.minions[t].cost})</button>`;
    });
    html += `</div>`;
    html += `<p class="muted">하수인: 공격병 ${s.minions.attacker} | 수비병 ${s.minions.defender} | 정찰병 ${s.minions.scout}</p></div>`;

    html += `<div class="section"><h3>영웅 목록</h3>`;
    if (!s.heroes.length) html += `<p class="muted">영웅이 없습니다. 모집하세요!</p>`;
    s.heroes.forEach(hero => {
      const power = Math.floor(getHeroPowerClient(s, hero));
      const stLabel = {idle:'대기',expedition:'원정 중',injured:'부상'}[hero.state];
      const stColor = {idle:'#4a4',expedition:'#48f',injured:'#a44'}[hero.state];
      const xpNeeded = hero.level < 20 ? (DATA.xpTable[hero.level-1]||999999) : 999999;
      html += `<div class="hero-card" onclick="UI.showHeroDetail('${hero.id}')">`;
      html += `<div class="hero-header"><b>${hero.name}</b> <span class="tag" style="background:${stColor}">${stLabel}</span>`;
      if (hero.state==='injured') { html += ` <small>(${({minor:'경상',major:'중상',critical:'치명상'})[hero.injuryType]} ${formatTime(hero.injuryTimer)})</small>`; }
      html += `</div>`;
      html += `<div class="hero-stats">Lv.${hero.level} | ATK ${hero.stats.atk} DEF ${hero.stats.def} HP ${hero.stats.hp} SPD ${hero.stats.spd} LUCK ${hero.stats.luck} | 전투력 ${power}</div>`;
      html += `<div class="hero-xp">XP: ${hero.xp}/${xpNeeded}</div>`;
      html += `<div class="hero-equip">`;
      DATA.slots.forEach(slot => {
        const eqId = hero.equipment[slot];
        if (eqId) {
          const eq = s.equipment.find(e=>e.id===eqId);
          if (eq) html += `<span class="equip-slot" style="color:${DATA.gradeColors[eq.grade]}">${DATA.slotLabels[slot]}: ${equipmentName(eq)}</span> `;
          else html += `<span class="equip-slot muted">${DATA.slotLabels[slot]}: 없음</span> `;
        } else html += `<span class="equip-slot muted">${DATA.slotLabels[slot]}: 없음</span> `;
      });
      html += `</div></div>`;
    });
    html += `</div>`;
    document.getElementById('tab-heroes').innerHTML = html;
  },

  showHeroDetail(heroId) {
    const s = G.state;
    const hero = s.heroes.find(h=>h.id===heroId);
    if (!hero) return;
    let html = `<div class="modal-overlay" onclick="UI.closeModal()"><div class="modal" onclick="event.stopPropagation()">`;
    html += `<button class="modal-close" onclick="UI.closeModal()">✕</button>`;
    html += `<h3>${hero.name}</h3>`;
    html += `<p>Lv.${hero.level} | 전투력: ${Math.floor(getHeroPowerClient(s,hero))}</p>`;
    html += `<p>ATK ${hero.stats.atk} | DEF ${hero.stats.def} | HP ${hero.stats.hp} | SPD ${hero.stats.spd} | LUCK ${hero.stats.luck}</p>`;
    html += `<h4>장비</h4>`;
    DATA.slots.forEach(slot => {
      const eqId = hero.equipment[slot];
      html += `<div class="equip-row"><b>${DATA.slotLabels[slot]}:</b> `;
      if (eqId) {
        const eq = s.equipment.find(e=>e.id===eqId);
        if (eq) {
          html += `<span style="color:${DATA.gradeColors[eq.grade]}">${equipmentName(eq)}</span> <small>(${equipmentStatsText(eq)})</small> `;
          html += `<button class="btn-sm" onclick="UI.apiCall(async()=>{const r=await API.unequipItem('${hero.id}','${slot}');UI.closeModal();return r;})">해제</button>`;
        }
      } else {
        html += `<span class="muted">없음</span> `;
        const avail = s.equipment.filter(e => {
          if (e.slot !== slot) return false;
          for (const h of s.heroes) { if (h.equipment[slot] === e.id) return false; }
          return true;
        });
        if (avail.length) {
          html += `<select onchange="if(this.value)UI.apiCall(async()=>{const r=await API.equipItem('${hero.id}',this.value,'${slot}');UI.closeModal();return r;})">`;
          html += `<option value="">장착...</option>`;
          avail.forEach(eq => html += `<option value="${eq.id}">${equipmentName(eq)} (${equipmentStatsText(eq)})</option>`);
          html += `</select>`;
        }
      }
      html += `</div>`;
    });
    html += `<div style="margin-top:12px"><button class="btn btn-danger" onclick="if(confirm('${hero.name}을(를) 해고하시겠습니까?'))UI.apiCall(async()=>{const r=await API.deleteHero('${hero.id}');UI.closeModal();return r;})">영웅 해고</button></div>`;
    html += `</div></div>`;
    document.getElementById('modal-container').innerHTML = html;
  },

  closeModal() { document.getElementById('modal-container').innerHTML = ''; },

  /* ---- 시설 탭 ---- */
  renderFacilities() {
    const s = G.state; if (!s) return;
    const freeLand = s.resources.land - s.resources.usedLand;
    let html = `<div class="section"><h3>토지 현황</h3><p>사용: ${s.resources.usedLand} / 보유: ${s.resources.land} (여유: ${freeLand})</p></div>`;

    html += `<div class="section"><h3>보유 시설</h3>`;
    if (!s.facilities.length) html += `<p class="muted">시설이 없습니다. 토지를 확보하고 건설하세요!</p>`;
    s.facilities.forEach(f => {
      const data = DATA[f.type] && DATA[f.type][f.level-1];
      html += `<div class="facility-card"><b>${DATA.facilityLabels[f.type]}</b> Lv.${f.level}`;
      if (f.building) {
        const remain = Math.max(0, f.buildDuration - f.buildTimer);
        html += ` <span class="tag tag-build">건설 중</span> <span class="progress-text">${UI.progressBar(f.buildTimer, f.buildDuration, 12)}</span> <small>${formatTime(remain)}</small>`;
      } else {
        if (f.type==='farm'||f.type==='mine') html += ` | 생산: +${data?data.prodPerMin:0}/분 | 누적: ${Math.floor(f.accumulated||0)}`;
        else if (data) html += ` | ${data.effect||''}`;
        if (f.level < 5) {
          const nd = DATA[f.type][f.level];
          html += ` <button class="btn btn-secondary btn-sm" onclick="UI.apiCall(()=>API.upgradeFacility('${f.id}'))">업그레이드 Lv.${f.level+1} (보급품 ${nd.cost})</button>`;
        } else html += ` <span class="tag" style="background:#fa0;color:#000">MAX</span>`;
      }
      html += `</div>`;
    });
    html += `</div>`;

    html += `<div class="section"><h3>새 시설 건설</h3>`;
    ['farm','mine','outpost','forge'].forEach(type => {
      if ((type==='outpost'||type==='forge') && s.facilities.find(f=>f.type===type)) return;
      const landCost = DATA.facilityLand[type];
      const bd = DATA[type][0];
      html += `<div class="build-option"><button class="btn btn-secondary" onclick="UI.apiCall(()=>API.buildFacility('${type}'))">${DATA.facilityLabels[type]} 건설</button>`;
      html += ` <small>토지 ${landCost} + 보급품 ${bd.cost} | ${formatTime(bd.time)}</small>`;
      html += ` <small class="muted">→ ${bd.prodPerMin ? '+'+bd.prodPerMin+'/분' : bd.effect}</small></div>`;
    });
    html += `</div>`;

    // 대장간 섹션
    html += UI.renderForge();

    document.getElementById('tab-facilities').innerHTML = html;
  },

  renderForge() {
    const s = G.state;
    let forgeLevel = 0;
    s.facilities.forEach(f => { if (f.type==='forge'&&!f.building) forgeLevel = Math.max(forgeLevel, f.level); });

    if (forgeLevel < 1) return `<div class="section"><h3>대장간</h3><p class="muted">대장간을 건설하면 장비 제작/합성을 할 수 있습니다.</p></div>`;

    let html = `<div class="section"><h3>대장간 Lv.${forgeLevel}</h3>`;
    if (s.forgeQueue) {
      const q = s.forgeQueue;
      html += `<p>${q.action==='craft'?'제작':'합성'} 중... ${UI.progressBar(q.timer,q.duration,15)} ${formatTime(Math.max(0,q.duration-q.timer))}</p>`;
    } else html += `<p class="muted">대기 중</p>`;
    html += `</div>`;

    html += `<div class="section"><h3>장비 제작</h3><div class="craft-controls">`;
    html += `<label>등급: </label><select onchange="UI.craftGrade=this.value">`;
    ['C','U'].forEach(g => html += `<option value="${g}" ${UI.craftGrade===g?'selected':''}>${DATA.gradeLabels[g]}</option>`);
    if (forgeLevel>=3) html += `<option value="R" ${UI.craftGrade==='R'?'selected':''}>희귀</option>`;
    if (forgeLevel>=5) html += `<option value="E" ${UI.craftGrade==='E'?'selected':''}>영웅</option>`;
    html += `</select> <label>슬롯: </label><select onchange="UI.craftSlot=this.value">`;
    DATA.slots.forEach(sl => html += `<option value="${sl}" ${UI.craftSlot===sl?'selected':''}>${DATA.slotLabels[sl]}</option>`);
    html += `</select>`;
    const cc = DATA.craftCost[UI.craftGrade];
    if (cc) html += ` <button class="btn btn-primary" onclick="UI.apiCall(()=>API.craftEquipment(UI.craftGrade,UI.craftSlot))"${s.forgeQueue?' disabled':''}>제작 (보급품 ${cc.supplies}${cc.soulStones>0?' + 영혼석 '+cc.soulStones:''})</button>`;
    html += `</div></div>`;

    html += `<div class="section"><h3>장비 합성</h3><p class="muted">같은 등급 + 같은 슬롯 장비 2개 → 상위 등급 1개</p>`;
    const uneq = s.equipment.filter(eq => { for(const h of s.heroes) for(const sl of DATA.slots) if(h.equipment[sl]===eq.id) return false; return eq.grade!=='L'; });
    html += `<div class="synth-select"><label>장비 1: </label><select onchange="UI.synthSelect.first=this.value||null"><option value="">선택...</option>`;
    uneq.forEach(eq => html += `<option value="${eq.id}" ${UI.synthSelect.first===eq.id?'selected':''}>${equipmentName(eq)}</option>`);
    html += `</select><br><label>장비 2: </label><select onchange="UI.synthSelect.second=this.value||null"><option value="">선택...</option>`;
    uneq.filter(eq=>eq.id!==UI.synthSelect.first).forEach(eq => html += `<option value="${eq.id}" ${UI.synthSelect.second===eq.id?'selected':''}>${equipmentName(eq)}</option>`);
    html += `</select> <button class="btn btn-primary" onclick="UI.doSynth()"${s.forgeQueue?' disabled':''}>합성</button></div></div>`;

    html += `<div class="section"><h3>장비 인벤토리 (${s.equipment.length})</h3>`;
    if (!s.equipment.length) html += `<p class="muted">장비가 없습니다.</p>`;
    [...s.equipment].sort((a,b)=>DATA.grades.indexOf(b.grade)-DATA.grades.indexOf(a.grade)).forEach(eq => {
      const equipped = s.heroes.some(h=>DATA.slots.some(sl=>h.equipment[sl]===eq.id));
      html += `<div class="equip-card" style="border-left:3px solid ${DATA.gradeColors[eq.grade]}"><span style="color:${DATA.gradeColors[eq.grade]}">${equipmentName(eq)}</span>`;
      if (equipped) html += ` <span class="tag" style="background:#555">착용중</span>`;
      html += `<br><small>${equipmentStatsText(eq)}</small>`;
      if (!equipped) html += ` <button class="btn-sm btn-danger" onclick="if(confirm('판매하시겠습니까?'))UI.apiCall(()=>API.sellEquipment('${eq.id}'))">판매 (${DATA.sellPrice[eq.grade]})</button>`;
      html += `</div>`;
    });
    html += `</div>`;
    return html;
  },

  doSynth() {
    if (!UI.synthSelect.first || !UI.synthSelect.second) { alert('장비 2개를 선택하세요.'); return; }
    UI.apiCall(async () => {
      const r = await API.synthesize(UI.synthSelect.first, UI.synthSelect.second);
      UI.synthSelect = {first:null,second:null};
      return r;
    });
  },

  /* ---- 선물 탭 ---- */
  renderGifts() {
    const s = G.state; if (!s) return;
    let html = `<div class="section"><h3>선물 시스템</h3>`;
    html += `<p>내 코드: <b class="code">${API.userCode||''}</b> <button class="btn-sm" onclick="navigator.clipboard.writeText('${API.userCode||''}')">복사</button></p>`;
    html += `<p class="muted">오늘 전송: ${s.giftSentToday||0}/3 | 필요 레벨: Lv.${DATA.giftLimits.minCommanderLevel}+</p>`;
    html += `<div class="gift-form"><label>받는 코드: </label><input id="gift-code" type="text" maxlength="6" placeholder="XXXXXX" style="width:80px">`;
    html += `<br><label>종류: </label><select id="gift-type"><option value="supplies">보급품</option><option value="soulStones">영혼석</option></select>`;
    html += ` <label>수량: </label><input id="gift-amount" type="number" min="1" max="200" value="100" style="width:60px">`;
    html += ` <button class="btn btn-primary" onclick="UI.doSendGift()">보내기</button></div></div>`;

    html += `<div class="section"><h3>받은 선물함</h3>`;
    html += `<button class="btn btn-secondary" onclick="UI.doCheckInbox()">새로고침</button>`;
    if (!UI.giftInbox.length) html += `<p class="muted">받은 선물이 없습니다.</p>`;
    UI.giftInbox.forEach(g => {
      html += `<div class="gift-item">${g.fromCode}에게서 ${g.type==='supplies'?'보급품 '+g.amount:'영혼석 '+g.amount} <button class="btn-sm btn-primary" onclick="UI.apiCall(()=>API.claimGift(${g.id}))">수령</button></div>`;
    });
    html += `</div>`;
    document.getElementById('tab-gifts').innerHTML = html;
  },

  doSendGift() {
    const code = document.getElementById('gift-code').value.toUpperCase().trim();
    const type = document.getElementById('gift-type').value;
    const amount = parseInt(document.getElementById('gift-amount').value) || 1;
    if (!code || code.length !== 6) { alert('올바른 6자리 코드를 입력하세요.'); return; }
    UI.apiCall(() => API.sendGift(code, type, amount));
  },

  async doCheckInbox() {
    try {
      const data = await API.getInbox();
      UI.giftInbox = data.gifts || [];
      UI.renderGifts();
    } catch(e) { alert(e.message); }
  },

  /* ---- 로그 ---- */
  renderLogs() {
    const logs = (G.state && G.state.logs || []).slice(0, 30);
    let html = '';
    logs.forEach(log => {
      const d = new Date(log.time * 1000);
      const ts = `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
      html += `<div class="log-line"><small class="log-time">${ts}</small> ${log.text}</div>`;
    });
    if (!logs.length) html = '<div class="log-line muted">로그가 비어 있습니다.</div>';
    document.getElementById('log-content').innerHTML = html;
  },

  /* ---- 현재 탭 / 전체 업데이트 ---- */
  renderCurrentTab() {
    if (!G.state) return;
    switch(UI.currentTab) {
      case 'base': UI.renderBase(); break;
      case 'expedition': UI.renderExpedition(); break;
      case 'heroes': UI.renderHeroes(); break;
      case 'facilities': UI.renderFacilities(); break;
      case 'gifts': UI.renderGifts(); break;
    }
  },

  update() {
    if (!G.state) return;
    UI.updateResourceBar();
    UI.renderLogs();
    UI.renderCurrentTab();
  },
};
