// ============================================================
// ui.js — UI 렌더링 및 이벤트 핸들러
// ============================================================
'use strict';

const UI = {
  currentTab: 'base',
  selectedHeroForExpedition: null,
  expeditionMinions: { attacker: 0, defender: 0, scout: 0 },
  selectedExpType: 'gather',
  selectedExpTier: 0,
  selectedHeroDetail: null,
  synthSelect: { first: null, second: null },
  craftGrade: 'C',
  craftSlot: 'weapon',

  init() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        UI.currentTab = btn.dataset.tab;
        UI.updateTabs();
        UI.renderCurrentTab();
      });
    });
    UI.updateTabs();
    UI.renderCurrentTab();
  },

  updateTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === UI.currentTab);
    });
    document.querySelectorAll('.tab-content').forEach(tc => {
      tc.classList.toggle('active', tc.id === 'tab-' + UI.currentTab);
    });
  },

  /* ---- 리소스 바 ---- */
  updateResourceBar() {
    const s = G.state;
    const prodPerMin = getFacilityProduction(s);
    const freeLand = s.resources.land - s.resources.usedLand;
    const activeExp = s.expeditions.filter(e => e.active).length;
    const totalSlots = getTotalExpeditionSlots(s);
    const totalMinions = s.minions.attacker + s.minions.defender + s.minions.scout;

    document.getElementById('res-bar').innerHTML =
      `<span>보급품: <b>${Math.floor(s.resources.supplies)}</b>${prodPerMin > 0 ? ` <small>(+${prodPerMin}/분)</small>` : ''}</span>` +
      `<span>영혼석: <b>${s.resources.soulStones}</b></span>` +
      `<span>토지: <b>${freeLand}</b>/${s.resources.land}</span>` +
      `<span>원정: <b>${activeExp}</b>/${totalSlots}</span>` +
      `<span>하수인: <b>${totalMinions}</b></span>` +
      `<span>Lv.${s.commanderLevel}</span>`;
  },

  /* ---- 프로그레스 바 ---- */
  progressBar(current, total, width) {
    const pct = Math.min(1, current / total);
    const filled = Math.round(pct * (width || 20));
    const empty = (width || 20) - filled;
    return '█'.repeat(filled) + '░'.repeat(empty) + ` ${Math.floor(pct * 100)}%`;
  },

  /* ---- 기지 탭 ---- */
  renderBase() {
    const s = G.state;
    let html = '';

    // 수확
    let totalAccum = 0;
    s.facilities.forEach(f => {
      if (!f.building && (f.type === 'farm' || f.type === 'mine')) {
        totalAccum += Math.floor(f.accumulated);
      }
    });

    html += `<div class="section">`;
    html += `<h3>시설 생산 요약</h3>`;
    html += `<p>분당 생산: +${getFacilityProduction(s)}/분 | 누적: ${totalAccum} 보급품</p>`;
    html += `<button class="btn btn-primary" onclick="UI.doHarvest()" ${totalAccum < 1 ? 'disabled' : ''}>수확 (+${totalAccum})</button>`;
    html += `</div>`;

    // 진행 중 작업
    html += `<div class="section"><h3>진행 중인 작업</h3>`;
    let hasWork = false;

    // 원정
    s.expeditions.forEach(exp => {
      if (!exp.active) return;
      hasWork = true;
      const hero = s.heroes.find(h => h.id === exp.heroId);
      const pct = exp.elapsed / exp.duration;
      const remain = Math.max(0, exp.duration - exp.elapsed);
      html += `<div class="progress-item">`;
      html += `<span class="tag tag-exp">${typeLabel(exp.type)} T${exp.tier + 1}</span> `;
      html += `${hero ? hero.name : '?'} `;
      html += `<span class="progress-text">${UI.progressBar(exp.elapsed, exp.duration, 15)}</span> `;
      html += `<small>${formatTime(remain)}</small>`;
      html += `</div>`;
    });

    // 건설
    s.facilities.forEach(f => {
      if (!f.building) return;
      hasWork = true;
      const remain = Math.max(0, f.buildDuration - f.buildTimer);
      html += `<div class="progress-item">`;
      html += `<span class="tag tag-build">건설</span> `;
      html += `${DATA.facilityLabels[f.type]} Lv.${f.isUpgrade ? f.level + 1 : f.level} `;
      html += `<span class="progress-text">${UI.progressBar(f.buildTimer, f.buildDuration, 15)}</span> `;
      html += `<small>${formatTime(remain)}</small>`;
      html += `</div>`;
    });

    // 부상
    s.heroes.forEach(hero => {
      if (hero.state !== 'injured') return;
      hasWork = true;
      const labels = { minor: '경상', major: '중상', critical: '치명상' };
      const total = DATA.injuryDuration[hero.injuryType] || 120;
      const elapsed = total - hero.injuryTimer;
      html += `<div class="progress-item">`;
      html += `<span class="tag tag-injury">${labels[hero.injuryType]}</span> `;
      html += `${hero.name} 휴식 중 `;
      html += `<span class="progress-text">${UI.progressBar(elapsed, total, 15)}</span> `;
      html += `<small>${formatTime(hero.injuryTimer)}</small>`;
      html += `</div>`;
    });

    // 대장간
    if (s.forgeQueue) {
      hasWork = true;
      const q = s.forgeQueue;
      const remain = Math.max(0, q.duration - q.timer);
      html += `<div class="progress-item">`;
      html += `<span class="tag tag-forge">${q.action === 'craft' ? '제작' : '합성'}</span> `;
      html += `<span class="progress-text">${UI.progressBar(q.timer, q.duration, 15)}</span> `;
      html += `<small>${formatTime(remain)}</small>`;
      html += `</div>`;
    }

    if (!hasWork) html += `<p class="muted">진행 중인 작업이 없습니다.</p>`;
    html += `</div>`;

    document.getElementById('tab-base').innerHTML = html;
  },

  doHarvest() {
    harvestAll(G.state);
    UI.renderBase();
  },

  /* ---- 원정 탭 ---- */
  renderExpedition() {
    const s = G.state;
    let html = '';

    // 원정 타입 선택
    html += `<div class="section"><h3>원정 출발</h3>`;
    html += `<div class="btn-group">`;
    ['gather', 'explore', 'plunder'].forEach(t => {
      const labels = { gather: '채집 (안전)', explore: '탐사 (중간)', plunder: '약탈 (위험)' };
      html += `<button class="btn ${UI.selectedExpType === t ? 'btn-primary' : 'btn-secondary'}" onclick="UI.selectExpType('${t}')">${labels[t]}</button>`;
    });
    html += `</div>`;

    // 티어 선택
    html += `<div class="tier-select"><label>티어: </label>`;
    html += `<select onchange="UI.selectExpTier(this.value)">`;
    for (let i = 0; i < 10; i++) {
      html += `<option value="${i}" ${UI.selectedExpTier === i ? 'selected' : ''}>T${i + 1} (전투력 ${DATA.tierPower[i]})</option>`;
    }
    html += `</select></div>`;

    // 영웅 선택
    html += `<div class="hero-select"><label>영웅 선택: </label>`;
    const availableHeroes = s.heroes.filter(h => h.state === 'idle');
    if (availableHeroes.length === 0) {
      html += `<span class="muted">대기 중인 영웅이 없습니다.</span>`;
    } else {
      availableHeroes.forEach(h => {
        const selected = UI.selectedHeroForExpedition === h.id;
        const power = getHeroPower(h);
        html += `<button class="btn hero-select-btn ${selected ? 'btn-primary' : 'btn-secondary'}" onclick="UI.selectHeroForExp('${h.id}')">`;
        html += `${h.name} (Lv.${h.level} | 전투력 ${Math.floor(power)})`;
        html += `</button> `;
      });
    }
    html += `</div>`;

    // 하수인 투입
    html += `<div class="minion-input">`;
    html += `<label>하수인 투입 (최대 ${DATA.maxMinionsPerExpedition}명):</label><br>`;
    ['attacker', 'defender', 'scout'].forEach(t => {
      html += `<span class="minion-row">`;
      html += `${DATA.minions[t].label} (보유 ${s.minions[t]}): `;
      html += `<button class="btn-sm" onclick="UI.adjustMinion('${t}',-1)">−</button>`;
      html += ` <b>${UI.expeditionMinions[t]}</b> `;
      html += `<button class="btn-sm" onclick="UI.adjustMinion('${t}',1)">+</button>`;
      html += `</span> `;
    });
    html += `</div>`;

    // 예상 결과
    const selectedHero = s.heroes.find(h => h.id === UI.selectedHeroForExpedition);
    if (selectedHero) {
      const totalPower = calcTotalPower(selectedHero, UI.expeditionMinions);
      const reqPower = DATA.tierPower[UI.selectedExpTier];
      const luck = getHeroLuck(selectedHero);
      const outpost = getOutpostEffects(s);
      const rate = calcSuccessRate(totalPower, reqPower, luck, outpost.successBonus);
      const tierData = DATA[UI.selectedExpType][UI.selectedExpTier];

      html += `<div class="exp-preview">`;
      html += `<p>총 전투력: <b>${Math.floor(totalPower)}</b> / 요구: <b>${reqPower}</b></p>`;
      html += `<p>예상 성공확률: <b style="color:${rate > 0.7 ? '#4a4' : rate > 0.4 ? '#aa4' : '#a44'}">${Math.floor(rate * 100)}%</b></p>`;
      html += `<p>보상: 보급품 ${tierData.suppliesMin}~${tierData.suppliesMax}`;
      if (UI.selectedExpType === 'plunder') html += ` | 토지`;
      html += ` | 영혼석 ${Math.floor(tierData.soulStone * 100)}%`;
      html += ` | 장비 ${Math.floor(tierData.equipDrop * 100)}%</p>`;

      const canGo = canStartExpedition(s);
      html += `<button class="btn btn-primary btn-large" onclick="UI.doExpedition()" ${!canGo ? 'disabled' : ''}>출정!</button>`;
      if (!canGo) html += ` <small class="muted">원정 슬롯 부족</small>`;
      html += `</div>`;
    }

    html += `</div>`;

    // 진행 중인 원정
    if (s.expeditions.filter(e => e.active).length > 0) {
      html += `<div class="section"><h3>진행 중인 원정</h3>`;
      s.expeditions.forEach(exp => {
        if (!exp.active) return;
        const hero = s.heroes.find(h => h.id === exp.heroId);
        const remain = Math.max(0, exp.duration - exp.elapsed);
        html += `<div class="progress-item">`;
        html += `<span class="tag tag-exp">${typeLabel(exp.type)} T${exp.tier + 1}</span> `;
        html += `${hero ? hero.name : '?'} `;
        html += `<span class="progress-text">${UI.progressBar(exp.elapsed, exp.duration, 20)}</span> `;
        html += `<small>${formatTime(remain)}</small>`;
        html += `</div>`;
      });
      html += `</div>`;
    }

    document.getElementById('tab-expedition').innerHTML = html;
  },

  selectExpType(type) {
    UI.selectedExpType = type;
    UI.renderExpedition();
  },

  selectExpTier(tier) {
    UI.selectedExpTier = parseInt(tier);
    UI.renderExpedition();
  },

  selectHeroForExp(heroId) {
    UI.selectedHeroForExpedition = heroId;
    UI.renderExpedition();
  },

  adjustMinion(type, delta) {
    const s = G.state;
    let val = UI.expeditionMinions[type] + delta;
    val = Math.max(0, val);
    val = Math.min(val, s.minions[type]);
    const total = Object.values(UI.expeditionMinions).reduce((a, b) => a + b, 0) - UI.expeditionMinions[type] + val;
    if (total > DATA.maxMinionsPerExpedition) return;
    UI.expeditionMinions[type] = val;
    UI.renderExpedition();
  },

  doExpedition() {
    const err = startExpedition(G.state, UI.selectedExpType, UI.selectedExpTier, UI.selectedHeroForExpedition, { ...UI.expeditionMinions });
    if (err) {
      alert(err);
    } else {
      UI.selectedHeroForExpedition = null;
      UI.expeditionMinions = { attacker: 0, defender: 0, scout: 0 };
    }
    UI.renderExpedition();
  },

  /* ---- 영웅단 탭 ---- */
  renderHeroes() {
    const s = G.state;
    let html = '';

    // 영웅 모집 / 하수인 모집
    html += `<div class="section"><h3>모집</h3>`;
    html += `<div class="btn-group">`;
    html += `<button class="btn btn-primary" onclick="UI.doCreateHero()">영웅 모집 (보급품 ${DATA.heroCreationCost.supplies} + 영혼석 ${DATA.heroCreationCost.soulStones})</button>`;
    html += `</div>`;
    html += `<p class="muted">보유 ${s.heroes.length}/${getHeroMax(s)}</p>`;

    html += `<div class="btn-group" style="margin-top:8px">`;
    ['attacker', 'defender', 'scout'].forEach(t => {
      html += `<button class="btn btn-secondary" onclick="UI.doRecruitMinion('${t}')">${DATA.minions[t].label} 모집 (보급품 ${DATA.minions[t].cost})</button>`;
    });
    html += `</div>`;
    html += `<p class="muted">하수인: 공격병 ${s.minions.attacker} | 수비병 ${s.minions.defender} | 정찰병 ${s.minions.scout}</p>`;
    html += `</div>`;

    // 영웅 목록
    html += `<div class="section"><h3>영웅 목록</h3>`;
    if (s.heroes.length === 0) {
      html += `<p class="muted">영웅이 없습니다. 모집하세요!</p>`;
    }
    s.heroes.forEach(hero => {
      const power = Math.floor(getHeroPower(hero));
      const stateLabels = { idle: '대기', expedition: '원정 중', injured: '부상' };
      const stateColors = { idle: '#4a4', expedition: '#48f', injured: '#a44' };
      const xpNeeded = hero.level < 20 ? DATA.xpTable[hero.level - 1] : 999999;

      html += `<div class="hero-card" onclick="UI.showHeroDetail('${hero.id}')">`;
      html += `<div class="hero-header">`;
      html += `<b>${hero.name}</b> <span class="tag" style="background:${stateColors[hero.state]}">${stateLabels[hero.state]}</span>`;
      if (hero.state === 'injured') {
        const labels = { minor: '경상', major: '중상', critical: '치명상' };
        html += ` <small>(${labels[hero.injuryType]} ${formatTime(hero.injuryTimer)})</small>`;
      }
      html += `</div>`;
      html += `<div class="hero-stats">`;
      html += `Lv.${hero.level} | ATK ${hero.stats.atk} DEF ${hero.stats.def} HP ${hero.stats.hp} SPD ${hero.stats.spd} LUCK ${hero.stats.luck} | 전투력 ${power}`;
      html += `</div>`;
      html += `<div class="hero-xp">XP: ${hero.xp}/${xpNeeded}</div>`;
      html += `<div class="hero-equip">`;
      DATA.slots.forEach(slot => {
        const eqId = hero.equipment[slot];
        if (eqId) {
          const eq = s.equipment.find(e => e.id === eqId);
          if (eq) {
            html += `<span class="equip-slot" style="color:${DATA.gradeColors[eq.grade]}">${DATA.slotLabels[slot]}: ${equipmentName(eq)}</span> `;
          } else {
            html += `<span class="equip-slot muted">${DATA.slotLabels[slot]}: 없음</span> `;
          }
        } else {
          html += `<span class="equip-slot muted">${DATA.slotLabels[slot]}: 없음</span> `;
        }
      });
      html += `</div>`;
      html += `</div>`;
    });
    html += `</div>`;

    document.getElementById('tab-heroes').innerHTML = html;
  },

  doCreateHero() {
    const err = createHero(G.state);
    if (err) alert(err);
    UI.renderHeroes();
  },

  doRecruitMinion(type) {
    const cost = DATA.minions[type].cost;
    if (G.state.resources.supplies < cost) {
      alert('보급품이 부족합니다.');
      return;
    }
    G.state.resources.supplies -= cost;
    G.state.minions[type]++;
    addLog(G.state, `${DATA.minions[type].label} 1명 모집!`);
    UI.renderHeroes();
  },

  showHeroDetail(heroId) {
    const hero = G.state.heroes.find(h => h.id === heroId);
    if (!hero) return;
    UI.selectedHeroDetail = heroId;
    UI.renderHeroModal(hero);
  },

  renderHeroModal(hero) {
    const s = G.state;
    let html = `<div class="modal-overlay" onclick="UI.closeModal()">`;
    html += `<div class="modal" onclick="event.stopPropagation()">`;
    html += `<button class="modal-close" onclick="UI.closeModal()">✕</button>`;
    html += `<h3>${hero.name}</h3>`;
    html += `<p>Lv.${hero.level} | 전투력: ${Math.floor(getHeroPower(hero))}</p>`;
    html += `<p>ATK ${hero.stats.atk} | DEF ${hero.stats.def} | HP ${hero.stats.hp} | SPD ${hero.stats.spd} | LUCK ${hero.stats.luck}</p>`;

    // 장비 장착/해제
    html += `<h4>장비</h4>`;
    DATA.slots.forEach(slot => {
      const eqId = hero.equipment[slot];
      html += `<div class="equip-row">`;
      html += `<b>${DATA.slotLabels[slot]}:</b> `;
      if (eqId) {
        const eq = s.equipment.find(e => e.id === eqId);
        if (eq) {
          html += `<span style="color:${DATA.gradeColors[eq.grade]}">${equipmentName(eq)}</span> `;
          html += `<small>(${equipmentStatsText(eq)})</small> `;
          html += `<button class="btn-sm" onclick="UI.doUnequip('${hero.id}','${slot}')">해제</button>`;
        }
      } else {
        html += `<span class="muted">없음</span> `;
        // 장착 가능 장비 목록
        const available = s.equipment.filter(e => {
          if (e.slot !== slot) return false;
          for (const h of s.heroes) {
            if (h.equipment[slot] === e.id) return false;
          }
          return true;
        });
        if (available.length > 0) {
          html += `<select onchange="UI.doEquip('${hero.id}',this.value,'${slot}')">`;
          html += `<option value="">장착...</option>`;
          available.forEach(eq => {
            html += `<option value="${eq.id}" style="color:${DATA.gradeColors[eq.grade]}">${equipmentName(eq)} (${equipmentStatsText(eq)})</option>`;
          });
          html += `</select>`;
        }
      }
      html += `</div>`;
    });

    html += `<div style="margin-top:12px"><button class="btn btn-danger" onclick="UI.doDeleteHero('${hero.id}')">영웅 해고</button></div>`;
    html += `</div></div>`;

    document.getElementById('modal-container').innerHTML = html;
  },

  doEquip(heroId, eqId, slot) {
    if (!eqId) return;
    equipItem(G.state, heroId, eqId, slot);
    const hero = G.state.heroes.find(h => h.id === heroId);
    if (hero) UI.renderHeroModal(hero);
  },

  doUnequip(heroId, slot) {
    unequipItem(G.state, heroId, slot);
    const hero = G.state.heroes.find(h => h.id === heroId);
    if (hero) UI.renderHeroModal(hero);
  },

  doDeleteHero(heroId) {
    const hero = G.state.heroes.find(h => h.id === heroId);
    if (!hero) return;
    if (hero.state === 'expedition') { alert('원정 중인 영웅은 해고할 수 없습니다.'); return; }
    if (!confirm(`${hero.name}을(를) 해고하시겠습니까?`)) return;
    // 장비 해제
    DATA.slots.forEach(slot => { hero.equipment[slot] = null; });
    G.state.heroes = G.state.heroes.filter(h => h.id !== heroId);
    addLog(G.state, `${hero.name} 해고됨.`);
    UI.closeModal();
    UI.renderHeroes();
  },

  closeModal() {
    document.getElementById('modal-container').innerHTML = '';
  },

  /* ---- 시설 탭 ---- */
  renderFacilities() {
    const s = G.state;
    let html = '';
    const freeLand = s.resources.land - s.resources.usedLand;

    html += `<div class="section">`;
    html += `<h3>토지 현황</h3>`;
    html += `<p>사용: ${s.resources.usedLand} / 보유: ${s.resources.land} (여유: ${freeLand})</p>`;
    html += `</div>`;

    // 기존 시설
    html += `<div class="section"><h3>보유 시설</h3>`;
    if (s.facilities.length === 0) {
      html += `<p class="muted">시설이 없습니다. 토지를 확보하고 건설하세요!</p>`;
    }
    s.facilities.forEach(f => {
      const data = DATA[f.type][f.level - 1];
      html += `<div class="facility-card">`;
      html += `<b>${DATA.facilityLabels[f.type]}</b> Lv.${f.level}`;
      if (f.building) {
        const remain = Math.max(0, f.buildDuration - f.buildTimer);
        html += ` <span class="tag tag-build">건설 중</span>`;
        html += ` <span class="progress-text">${UI.progressBar(f.buildTimer, f.buildDuration, 12)}</span>`;
        html += ` <small>${formatTime(remain)}</small>`;
      } else {
        if (f.type === 'farm' || f.type === 'mine') {
          html += ` | 생산: +${data.prodPerMin}/분 | 누적: ${Math.floor(f.accumulated)}`;
        } else {
          html += ` | ${data.effect || ''}`;
        }
        if (f.level < 5) {
          const nextData = DATA[f.type][f.level];
          const canUp = canUpgradeFacility(s, f.id) === null;
          html += ` <button class="btn btn-secondary btn-sm" onclick="UI.doUpgrade('${f.id}')" ${canUp ? '' : 'disabled'}>`;
          html += `업그레이드 Lv.${f.level + 1} (보급품 ${nextData.cost})`;
          html += `</button>`;
        } else {
          html += ` <span class="tag" style="background:#fa0;color:#000">MAX</span>`;
        }
      }
      html += `</div>`;
    });
    html += `</div>`;

    // 새 시설 건설
    html += `<div class="section"><h3>새 시설 건설</h3>`;
    ['farm', 'mine', 'outpost', 'forge'].forEach(type => {
      const landCost = DATA.facilityLand[type];
      const buildData = DATA[type][0];
      const err = canBuildFacility(s, type);
      // 전초기지/대장간은 이미 1개 있으면 표시하지 않음
      if ((type === 'outpost' || type === 'forge') && s.facilities.find(f => f.type === type)) return;

      html += `<div class="build-option">`;
      html += `<button class="btn ${err ? 'btn-disabled' : 'btn-secondary'}" onclick="UI.doBuild('${type}')" ${err ? 'disabled' : ''}>`;
      html += `${DATA.facilityLabels[type]} 건설`;
      html += `</button>`;
      html += ` <small>토지 ${landCost} + 보급품 ${buildData.cost} | ${formatTime(buildData.time)}</small>`;
      if (type === 'farm' || type === 'mine') {
        html += ` <small class="muted">→ +${buildData.prodPerMin}/분</small>`;
      } else {
        html += ` <small class="muted">→ ${buildData.effect}</small>`;
      }
      html += `</div>`;
    });
    html += `</div>`;

    document.getElementById('tab-facilities').innerHTML = html;
  },

  doBuild(type) {
    const err = buildFacility(G.state, type);
    if (err) alert(err);
    UI.renderFacilities();
  },

  doUpgrade(facId) {
    const err = upgradeFacility(G.state, facId);
    if (err) alert(err);
    UI.renderFacilities();
  },

  /* ---- 대장간 (장비 관리/제작/합성) 탭 - 시설 탭 내 서브 ---- */
  renderForge() {
    const s = G.state;
    const forge = getForgeEffects(s);
    let html = '';

    // 탭을 시설 안에 통합하지 않고 별도 섹션으로 표시
    if (forge.level < 1) {
      html += `<div class="section"><h3>대장간</h3><p class="muted">대장간을 건설하면 장비 제작/합성을 할 수 있습니다.</p></div>`;
      return html;
    }

    // 대장간 상태
    html += `<div class="section"><h3>대장간 Lv.${forge.level}</h3>`;
    if (s.forgeQueue) {
      const q = s.forgeQueue;
      html += `<p>${q.action === 'craft' ? '제작' : '합성'} 중... ${UI.progressBar(q.timer, q.duration, 15)} ${formatTime(Math.max(0, q.duration - q.timer))}</p>`;
    } else {
      html += `<p class="muted">대기 중</p>`;
    }
    html += `</div>`;

    // 장비 제작
    html += `<div class="section"><h3>장비 제작</h3>`;
    html += `<div class="craft-controls">`;
    html += `<label>등급: </label><select onchange="UI.craftGrade=this.value">`;
    ['C', 'U'].forEach(g => { html += `<option value="${g}" ${UI.craftGrade === g ? 'selected' : ''}>${DATA.gradeLabels[g]}</option>`; });
    if (forge.canCraftR) html += `<option value="R" ${UI.craftGrade === 'R' ? 'selected' : ''}>희귀</option>`;
    if (forge.canCraftE) html += `<option value="E" ${UI.craftGrade === 'E' ? 'selected' : ''}>영웅</option>`;
    html += `</select>`;
    html += ` <label>슬롯: </label><select onchange="UI.craftSlot=this.value">`;
    DATA.slots.forEach(sl => { html += `<option value="${sl}" ${UI.craftSlot === sl ? 'selected' : ''}>${DATA.slotLabels[sl]}</option>`; });
    html += `</select>`;
    const craftCost = DATA.craftCost[UI.craftGrade];
    if (craftCost) {
      html += ` <button class="btn btn-primary" onclick="UI.doCraft()"${s.forgeQueue ? ' disabled' : ''}>`;
      html += `제작 (보급품 ${craftCost.supplies}${craftCost.soulStones > 0 ? ' + 영혼석 ' + craftCost.soulStones : ''})`;
      html += `</button>`;
    }
    html += `</div></div>`;

    // 장비 합성
    html += `<div class="section"><h3>장비 합성</h3>`;
    html += `<p class="muted">같은 등급 + 같은 슬롯 장비 2개 → 상위 등급 1개</p>`;
    // 합성 가능 장비 리스트
    const unequipped = s.equipment.filter(eq => {
      for (const h of s.heroes) {
        for (const sl of DATA.slots) {
          if (h.equipment[sl] === eq.id) return false;
        }
      }
      return eq.grade !== 'L';
    });
    html += `<div class="synth-select">`;
    html += `<label>장비 1: </label><select onchange="UI.synthSelect.first=this.value||null">`;
    html += `<option value="">선택...</option>`;
    unequipped.forEach(eq => {
      html += `<option value="${eq.id}" ${UI.synthSelect.first === eq.id ? 'selected' : ''}>${equipmentName(eq)} (${equipmentStatsText(eq)})</option>`;
    });
    html += `</select><br>`;
    html += `<label>장비 2: </label><select onchange="UI.synthSelect.second=this.value||null">`;
    html += `<option value="">선택...</option>`;
    unequipped.filter(eq => eq.id !== UI.synthSelect.first).forEach(eq => {
      html += `<option value="${eq.id}" ${UI.synthSelect.second === eq.id ? 'selected' : ''}>${equipmentName(eq)} (${equipmentStatsText(eq)})</option>`;
    });
    html += `</select> `;
    html += `<button class="btn btn-primary" onclick="UI.doSynth()"${s.forgeQueue ? ' disabled' : ''}>합성</button>`;
    html += `</div></div>`;

    // 장비 인벤토리
    html += `<div class="section"><h3>장비 인벤토리 (${s.equipment.length})</h3>`;
    if (s.equipment.length === 0) {
      html += `<p class="muted">장비가 없습니다.</p>`;
    }
    // 등급별 정렬
    const sorted = [...s.equipment].sort((a, b) => DATA.grades.indexOf(b.grade) - DATA.grades.indexOf(a.grade));
    sorted.forEach(eq => {
      const equipped = s.heroes.some(h => DATA.slots.some(sl => h.equipment[sl] === eq.id));
      html += `<div class="equip-card" style="border-left:3px solid ${DATA.gradeColors[eq.grade]}">`;
      html += `<span style="color:${DATA.gradeColors[eq.grade]}">${equipmentName(eq)}</span>`;
      if (equipped) html += ` <span class="tag" style="background:#555">착용중</span>`;
      html += `<br><small>${equipmentStatsText(eq)}</small>`;
      if (!equipped) {
        html += ` <button class="btn-sm btn-danger" onclick="UI.doSellEquip('${eq.id}')">판매 (${DATA.sellPrice[eq.grade]})</button>`;
      }
      html += `</div>`;
    });
    html += `</div>`;

    return html;
  },

  doCraft() {
    const err = craftEquipment(G.state, UI.craftGrade, UI.craftSlot);
    if (err) alert(err);
    UI.renderCurrentTab();
  },

  doSynth() {
    if (!UI.synthSelect.first || !UI.synthSelect.second) { alert('장비 2개를 선택하세요.'); return; }
    const err = startSynthesis(G.state, UI.synthSelect.first, UI.synthSelect.second);
    if (err) alert(err);
    else { UI.synthSelect = { first: null, second: null }; }
    UI.renderCurrentTab();
  },

  doSellEquip(eqId) {
    const eq = G.state.equipment.find(e => e.id === eqId);
    if (!eq) return;
    if (!confirm(`${equipmentName(eq)}을(를) 판매하시겠습니까? (보급품 +${DATA.sellPrice[eq.grade]})`)) return;
    sellEquipment(G.state, eqId);
    UI.renderCurrentTab();
  },

  /* ---- 선물 탭 ---- */
  renderGifts() {
    const s = G.state;
    let html = '';

    html += `<div class="section"><h3>선물 시스템</h3>`;
    html += `<p>내 코드: <b class="code">${s.gifts.myCode}</b> <button class="btn-sm" onclick="navigator.clipboard.writeText('${s.gifts.myCode}')">복사</button></p>`;
    html += `<p class="muted">오늘 전송: ${s.gifts.sentToday}/3 | 필요 레벨: Lv.${DATA.giftLimits.minCommanderLevel}+</p>`;

    html += `<div class="gift-form">`;
    html += `<label>받는 코드: </label><input id="gift-code" type="text" maxlength="6" placeholder="XXXXXX" style="width:80px">`;
    html += `<br><label>종류: </label>`;
    html += `<select id="gift-type"><option value="supplies">보급품</option><option value="soulStones">영혼석</option></select>`;
    html += ` <label>수량: </label><input id="gift-amount" type="number" min="1" max="200" value="100" style="width:60px">`;
    html += ` <button class="btn btn-primary" onclick="UI.doSendGift()">보내기</button>`;
    html += `</div></div>`;

    // 받은 선물
    html += `<div class="section"><h3>받은 선물함</h3>`;
    html += `<button class="btn btn-secondary" onclick="UI.doCheckInbox()">새로고침</button>`;
    if (s.gifts.inbox.length === 0) {
      html += `<p class="muted">받은 선물이 없습니다.</p>`;
    }
    s.gifts.inbox.forEach((gift, i) => {
      html += `<div class="gift-item">`;
      html += `${gift.from}에게서 ${gift.type === 'supplies' ? '보급품 ' + gift.amount : '영혼석 ' + gift.amount}`;
      html += ` <button class="btn-sm btn-primary" onclick="UI.doClaimGift(${i})">수령</button>`;
      html += `</div>`;
    });
    html += `</div>`;

    document.getElementById('tab-gifts').innerHTML = html;
  },

  doSendGift() {
    const code = document.getElementById('gift-code').value.toUpperCase().trim();
    const type = document.getElementById('gift-type').value;
    let amount = parseInt(document.getElementById('gift-amount').value) || 1;
    if (!code || code.length !== 6) { alert('올바른 6자리 코드를 입력하세요.'); return; }
    if (code === G.state.gifts.myCode) { alert('자신에게 보낼 수 없습니다.'); return; }
    const err = sendGift(G.state, code, type, amount);
    if (err) alert(err);
    UI.renderGifts();
  },

  doCheckInbox() {
    checkInbox(G.state);
    UI.renderGifts();
  },

  doClaimGift(index) {
    claimGift(G.state, index);
    UI.renderGifts();
  },

  /* ---- 로그 ---- */
  renderLogs() {
    const logs = G.state.logs.slice(0, 30);
    let html = '';
    logs.forEach(log => {
      const date = new Date(log.time);
      const ts = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
      html += `<div class="log-line"><small class="log-time">${ts}</small> ${log.text}</div>`;
    });
    if (logs.length === 0) html = '<div class="log-line muted">로그가 비어 있습니다.</div>';
    document.getElementById('log-content').innerHTML = html;
  },

  /* ---- 현재 탭 렌더링 ---- */
  renderCurrentTab() {
    switch (UI.currentTab) {
      case 'base': UI.renderBase(); break;
      case 'expedition': UI.renderExpedition(); break;
      case 'heroes': UI.renderHeroes(); break;
      case 'facilities':
        UI.renderFacilities();
        // 대장간 섹션 추가
        const forgeHtml = UI.renderForge();
        if (forgeHtml) document.getElementById('tab-facilities').innerHTML += forgeHtml;
        break;
      case 'gifts': UI.renderGifts(); break;
    }
  },

  /* ---- 매 틱 UI 업데이트 ---- */
  update() {
    UI.updateResourceBar();
    UI.renderLogs();
    // 현재 탭만 갱신 (프로그레스바 업데이트)
    UI.renderCurrentTab();
  },
};
