// ============================================================
// api.js — 서버 API 클라이언트
// 모든 게임 로직은 서버에서 실행, 클라이언트는 결과만 수신
// ============================================================
'use strict';

const API = {
  token: localStorage.getItem('auth_token'),
  username: localStorage.getItem('auth_username'),
  userCode: localStorage.getItem('auth_userCode'),

  setAuth(token, username, userCode) {
    this.token = token;
    this.username = username;
    this.userCode = userCode;
    localStorage.setItem('auth_token', token);
    localStorage.setItem('auth_username', username);
    localStorage.setItem('auth_userCode', userCode);
  },

  clearAuth() {
    this.token = null;
    this.username = null;
    this.userCode = null;
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_username');
    localStorage.removeItem('auth_userCode');
  },

  isLoggedIn() {
    return !!this.token;
  },

  async _fetch(method, url, body) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (this.token) {
      opts.headers['Authorization'] = 'Bearer ' + this.token;
    }
    if (body) {
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    if (res.status === 401) {
      this.clearAuth();
      location.reload();
      throw new Error('인증이 만료되었습니다.');
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || '서버 오류');
    }
    return data;
  },

  // ── 인증 ──
  async register(username, password) {
    const data = await this._fetch('POST', '/api/register', { username, password });
    this.setAuth(data.token, data.username, data.userCode);
    return data;
  },

  async login(username, password) {
    const data = await this._fetch('POST', '/api/login', { username, password });
    this.setAuth(data.token, data.username, data.userCode);
    return data;
  },

  logout() {
    this.clearAuth();
    location.reload();
  },

  // ── 게임 상태 (매 틱마다 호출) ──
  async getState() {
    return await this._fetch('GET', '/api/state');
  },

  // ── 영웅 ──
  async createHero() {
    return await this._fetch('POST', '/api/hero/create');
  },
  async deleteHero(heroId) {
    return await this._fetch('POST', '/api/hero/delete', { heroId });
  },

  // ── 하수인 ──
  async recruitMinion(minionType) {
    return await this._fetch('POST', '/api/minion/recruit', { minionType });
  },

  // ── 원정 ──
  async startExpedition(type, tier, heroId, minions) {
    return await this._fetch('POST', '/api/expedition/start', { type, tier, heroId, minions });
  },

  // ── 시설 ──
  async buildFacility(facilityType) {
    return await this._fetch('POST', '/api/facility/build', { facilityType });
  },
  async upgradeFacility(facilityId) {
    return await this._fetch('POST', '/api/facility/upgrade', { facilityId });
  },
  async harvest() {
    return await this._fetch('POST', '/api/facility/harvest');
  },

  // ── 장비 ──
  async craftEquipment(grade, slot) {
    return await this._fetch('POST', '/api/equipment/craft', { grade, slot });
  },
  async synthesize(eqId1, eqId2) {
    return await this._fetch('POST', '/api/equipment/synthesize', { eqId1, eqId2 });
  },
  async sellEquipment(equipmentId) {
    return await this._fetch('POST', '/api/equipment/sell', { equipmentId });
  },
  async equipItem(heroId, equipmentId, slot) {
    return await this._fetch('POST', '/api/equipment/equip', { heroId, equipmentId, slot });
  },
  async unequipItem(heroId, slot) {
    return await this._fetch('POST', '/api/equipment/unequip', { heroId, slot });
  },

  // ── 선물 ──
  async sendGift(targetCode, giftType, amount) {
    return await this._fetch('POST', '/api/gift/send', { targetCode, giftType, amount });
  },
  async getInbox() {
    return await this._fetch('GET', '/api/gift/inbox');
  },
  async claimGift(giftId) {
    return await this._fetch('POST', '/api/gift/claim', { giftId });
  },
};
