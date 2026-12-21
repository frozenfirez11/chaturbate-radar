// ==UserScript==
// @name             Chaturbate Radar
// @namespace        https://github.com/frozenfirez11/chaturbate-radar
// @version          1.0.13.0
// @description      Live Discover browser with multi-stream previews, Side Preview, Hover Zoom, Interactive Country/Age/Tag Filters & Analytics Charts, Multi-Cam Stage, Theater Mode, and Watch Stats. Runs standalone or side-by-side with Chaturbate Enhancer.
// @author           frozenfirez11
// @license          PolyForm-Noncommercial-1.0.0
// @homepageURL      https://github.com/frozenfirez11/chaturbate-radar
// @supportURL       https://github.com/frozenfirez11/chaturbate-radar/issues
// @icon             https://www.google.com/s2/favicons?sz=32&domain=chaturbate.com
// @icon64           https://www.google.com/s2/favicons?sz=64&domain=chaturbate.com
// @match            https://chaturbate.com/*
// @match            https://*.chaturbate.com/*
// @exclude          https://chaturbate.com/security/*
// @exclude          https://*.chaturbate.com/security/*
// @exclude          https://secure.chaturbate.com/*
// @grant            GM.registerMenuCommand
// @grant            GM.getValue
// @grant            GM.setValue
// @require          https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js
// @require          https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js
// @run-at           document-idle
// @noframes
// @downloadURL      https://raw.githubusercontent.com/frozenfirez11/chaturbate-radar/main/chaturbate-radar.user.js
// @updateURL        https://raw.githubusercontent.com/frozenfirez11/chaturbate-radar/main/chaturbate-radar.user.js
// ==/UserScript==

(function() {
'use strict';

const gVersion = '1.0.13.0';
const RADAR_SETTINGS_KEY = 'cb-radar-settings';
const LEGACY_SETTINGS_KEY = 'cb-enh-settings';
const RADAR_DONATE_CONFIG = {
	kofiShopUrl: 'https://ko-fi.com/s/b55e78c4d1',
	kofiUrl: 'https://ko-fi.com/frozenfirez',
	btcAddress: 'bc1qws253dglp7wgs9ka7r7zvpqm9w56ufpyy8vnkd',
	xmrAddress: '', // Optional: paste your Monero address
	btcpayUrl: ''   // Optional: public BTCPay URL (do not use local-only *.thor.* URLs)
};

function addStyle(css) {
	const st = document.createElement('style');
	st.textContent = css;
	(document.head || document.documentElement).appendChild(st);
	return st;
}

function clampInt(val, min, max) {
	const n = parseInt(val, 10);
	if(isNaN(n)) return min;
	return Math.max(min, Math.min(max, n));
}

function getSetting(key) {
	try {
		const raw = localStorage.getItem(RADAR_SETTINGS_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY);
		if(!raw) return undefined;
		const parsed = JSON.parse(raw);
		return parsed ? parsed[key] : undefined;
	}
	catch(_) {
		return undefined;
	}
}

function setSetting(key, val) {
	try {
		const raw = localStorage.getItem(RADAR_SETTINGS_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY);
		const obj = raw ? JSON.parse(raw) : {};
		obj[key] = val;
		localStorage.setItem(RADAR_SETTINGS_KEY, JSON.stringify(obj));
	}
	catch(_) {}
}

function getLocale() {
	return '';
}

function registerMenuCommand(label, fn) {
	try {
		if(typeof GM !== 'undefined' && typeof GM.registerMenuCommand === 'function') {
			GM.registerMenuCommand(label, fn);
		}
		else if(typeof GM_registerMenuCommand === 'function') {
			GM_registerMenuCommand(label, fn);
		}
	}
	catch(_) {}
}

function isMultiViewPage() {
	return window.location.pathname === '/multicam/';
}

function isRoomPage() {
	return Boolean(document.querySelector('.top-section.roomPage') || document.querySelector('#VideoPanel') || document.querySelector('[data-testid="video-container"]'));
}

let gCurrentBroadcaster = '';
let gCurrentBroadcasterGender = '';
try {
	const uw = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
	if(uw && uw.initialRoomDossier) {
		const userData = JSON.parse(uw.initialRoomDossier);
		gCurrentBroadcaster = userData.broadcaster_username || '';
		gCurrentBroadcasterGender = userData.broadcaster_gender || '';
	}
}
catch(_) {}
if(!gCurrentBroadcaster) {
	const pathParts = String(window.location.pathname || '').split('/').filter(Boolean);
	const reserved = new Set(['discover', 'multicam', 'accounts', 'auth', 'tags', 'tag', 'contest', 'affiliates', 'support', 'terms', 'privacy', 'security', 'b', 'p', 'in', 'tipping', 'apps', 'following', 'followed-cams', 'female-cams', 'male-cams', 'couple-cams', 'trans-cams', 'new-cams', 'hd-cams', 'teen-cams', '18to21-cams', '20to30-cams', '30to50-cams', 'mature-cams', 'north-american-cams', 'other-region-cams', 'euro-russian-cams', 'asian-cams', 'south-american-cams']);
	if(pathParts.length === 1 && !reserved.has(pathParts[0].toLowerCase())) {
		gCurrentBroadcaster = pathParts[0];
	}
}

function xmlhttpRequest_tryNative(opts) {
	if(!opts || !opts.url || typeof fetch !== 'function') return null;
	const method = (opts.method || 'GET').toUpperCase();
	const urlStr = String(opts.url);
	const isSameOrigin = urlStr.startsWith('/') || urlStr.startsWith(window.location.origin);
	const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
	const timer = opts.timeout && controller ? setTimeout(() => controller.abort(), opts.timeout) : null;
	fetch(urlStr, {
		method,
		credentials: isSameOrigin ? 'same-origin' : 'omit',
		signal: controller ? controller.signal : undefined,
		headers: opts.headers || undefined
	})
		.then(async (res) => {
			if(timer) clearTimeout(timer);
			const text = opts.responseType === 'arraybuffer' ? null : await res.text();
			const buf = opts.responseType === 'arraybuffer' ? await res.arrayBuffer() : null;
			opts.onload?.({
				status: res.status,
				responseText: text,
				response: buf ?? text,
				finalUrl: res.url || urlStr
			});
		})
		.catch((err) => {
			if(timer) clearTimeout(timer);
			if(err && err.name === 'AbortError') {
				opts.ontimeout?.(err);
			}
			else {
				opts.onerror?.(err);
			}
		});
	return { abort: () => controller?.abort() };
}

function cutPlaylistUrl(url) {
	if(!url || typeof url !== 'string') return url;
	return url.trim();
}

function multiUpdateVideoQuality(hls, maxHeight) {
	if(!hls || !Array.isArray(hls.levels) || hls.levels.length === 0) return;
	if(!maxHeight || maxHeight <= 0) {
		hls.autoLevelCapping = -1;
		return;
	}
	let bestIdx = -1;
	for(let i = 0; i < hls.levels.length; i++) {
		const h = hls.levels[i]?.height || 0;
		if(h <= maxHeight && (bestIdx === -1 || h >= (hls.levels[bestIdx]?.height || 0))) {
			bestIdx = i;
		}
	}
	hls.autoLevelCapping = bestIdx;
}

function createHLS(extraOpts = null) {
	const baseOpts = {
		autoStartLoad: false
	};
	if(extraOpts && typeof extraOpts === 'object') {
		Object.assign(baseOpts, extraOpts);
	}
	return new Hls(baseOpts);
}

// === In-Page Live Stage (Stage 1+8 & Grid Layout Modes) ===
const STAGE_MAX_SLOTS = 9;
const STAGE_STORAGE_KEY = 'cb-enh-stage-state';
let gStageOpen = false;
let gStageMode = 'stage'; // 'stage' | 'grid-2x2' | 'grid-4x2' | 'grid-2x4' | 'grid-3x3'
let gStageOrder = []; // ordered array of usernames; [0] is Main Stage
let gStageGroups = [{ id: 'group-1', name: 'Group 1', mode: 'stage', order: [] }];
let gStageActiveGroupId = 'group-1';
const gStageStreams = new Map(); // username -> { username, hls, video, tile, req, muted, status }
let gStageLagTimer = null;
let gStageLagRaf = null;
let gStageLagJankCount = 0;
let gStageLagLastFrame = 0;
let gStageLagStreak = 0;
let gStageLagSnoozeUntil = 0;
let gStagePrevQuality = new Map();

function stageGetMaxSlots() {
	const val = parseInt(getSetting('stage-max-streams'), 10);
	if(!Number.isInteger(val)) {
		return STAGE_MAX_SLOTS;
	}
	return clampInt(val, 2, STAGE_MAX_SLOTS);
}

function stageGetActiveGroup() {
	let grp = gStageGroups.find(g => g.id === gStageActiveGroupId);
	if(!grp) {
		if(gStageGroups.length === 0) {
			gStageGroups.push({ id: 'group-1', name: 'Group 1', mode: 'stage', order: [] });
		}
		grp = gStageGroups[0];
		gStageActiveGroupId = grp.id;
	}
	return grp;
}

function stageUpdateGroupDropdown() {
	const sel = document.getElementById('cb-enh-stage-group');
	if(sel) {
		sel.replaceChildren();
		gStageGroups.forEach(grp => {
			const opt = document.createElement('option');
			opt.value = grp.id;
			const count = grp.id === gStageActiveGroupId ? gStageOrder.length : grp.order.length;
			opt.textContent = grp.name + ' (' + count + ')';
			if(grp.id === gStageActiveGroupId) {
				opt.selected = true;
			}
			sel.appendChild(opt);
		});
	}
	const btnDel = document.getElementById('cb-enh-stage-group-del');
	if(btnDel) {
		btnDel.disabled = gStageGroups.length <= 1;
		btnDel.style.opacity = gStageGroups.length <= 1 ? '0.45' : '1';
	}
}

function stageSaveState() {
	const grp = stageGetActiveGroup();
	grp.order = gStageOrder.slice(0, STAGE_MAX_SLOTS);
	grp.mode = gStageMode;
	try {
		localStorage.setItem(STAGE_STORAGE_KEY, JSON.stringify({
			activeGroupId: gStageActiveGroupId,
			groups: gStageGroups
		}));
	}
	catch(_e) {}
	stageUpdateGroupDropdown();
}

function stageLoadGroupIntoStage(grp) {
	[...gStageOrder].forEach(stageDestroyStream);
	gStageOrder = [];
	gStageActiveGroupId = grp.id;
	const seen = new Set();
	(Array.isArray(grp.order) ? grp.order : []).slice(0, STAGE_MAX_SLOTS).forEach(uname => {
		if(typeof uname === 'string' && uname && !seen.has(uname)) {
			seen.add(uname);
			stageCreateEntry(uname);
			gStageOrder.push(uname);
		}
	});
	stageSetMode(grp.mode, false);
	stageUpdateGroupDropdown();
	if(gStageOpen) {
		stageResumeVisibleVideos();
	}
}

function stageSwitchGroup(groupId) {
	if(groupId === gStageActiveGroupId) {
		return;
	}
	const current = stageGetActiveGroup();
	current.order = gStageOrder.slice(0, STAGE_MAX_SLOTS);
	current.mode = gStageMode;
	const target = gStageGroups.find(g => g.id === groupId);
	if(!target) {
		return;
	}
	stageLoadGroupIntoStage(target);
	stageSaveState();
}

function stageCreateGroup() {
	const current = stageGetActiveGroup();
	current.order = gStageOrder.slice(0, STAGE_MAX_SLOTS);
	current.mode = gStageMode;
	let num = gStageGroups.length + 1;
	while(gStageGroups.some(g => g.id === 'group-' + num)) {
		num++;
	}
	const newGroup = {
		id: 'group-' + num,
		name: 'Group ' + num,
		mode: gStageMode,
		order: []
	};
	gStageGroups.push(newGroup);
	stageLoadGroupIntoStage(newGroup);
	stageSaveState();
}

function stageRenameGroup() {
	const grp = stageGetActiveGroup();
	const nextName = prompt('Rename stream group:', grp.name);
	if(nextName === null) {
		return;
	}
	const trimmed = nextName.trim();
	if(!trimmed) {
		return;
	}
	grp.name = trimmed;
	stageSaveState();
}

function stageDeleteGroup() {
	if(gStageGroups.length <= 1) {
		return;
	}
	const grp = stageGetActiveGroup();
	if(!confirm('Delete group "' + grp.name + '"?')) {
		return;
	}
	gStageGroups = gStageGroups.filter(g => g.id !== grp.id);
	const nextGroup = gStageGroups[0];
	stageLoadGroupIntoStage(nextGroup);
	stageSaveState();
}

function stageRestoreState() {
	try {
		const raw = localStorage.getItem(STAGE_STORAGE_KEY);
		if(!raw) {
			stageUpdateGroupDropdown();
			return;
		}
		const saved = JSON.parse(raw);
		if(!saved || typeof saved !== 'object') {
			stageUpdateGroupDropdown();
			return;
		}
		if(Array.isArray(saved.groups) && saved.groups.length > 0) {
			gStageGroups = saved.groups
				.filter(g => g && typeof g.id === 'string' && g.id)
				.map((g, idx) => ({
					id: g.id,
					name: (typeof g.name === 'string' && g.name.trim()) ? g.name.trim() : ('Group ' + (idx + 1)),
					mode: typeof g.mode === 'string' ? g.mode : 'stage',
					order: Array.isArray(g.order) ? g.order.slice(0, STAGE_MAX_SLOTS) : []
				}));
			if(gStageGroups.length === 0) {
				gStageGroups = [{ id: 'group-1', name: 'Group 1', mode: 'stage', order: [] }];
			}
			const active = gStageGroups.find(g => g.id === saved.activeGroupId) || gStageGroups[0];
			stageLoadGroupIntoStage(active);
			stageUpdatePill();
			return;
		}
		// Migrate legacy single-group state
		gStageGroups = [{
			id: 'group-1',
			name: 'Group 1',
			mode: typeof saved.mode === 'string' ? saved.mode : 'stage',
			order: Array.isArray(saved.order) ? saved.order.slice(0, STAGE_MAX_SLOTS) : []
		}];
		stageLoadGroupIntoStage(gStageGroups[0]);
		stageUpdatePill();
	}
	catch(_e) {
		stageUpdateGroupDropdown();
	}
}

function stageGetGridLimit() {
	const maxSlots = stageGetMaxSlots();
	let modeLimit = maxSlots;
	switch(gStageMode) {
		case 'grid-2x2': modeLimit = 4; break;
		case 'grid-4x2':
		case 'grid-2x4': modeLimit = 8; break;
		case 'grid-3x3': modeLimit = 9; break;
		default: modeLimit = STAGE_MAX_SLOTS; break;
	}
	return Math.min(modeLimit, maxSlots);
}

function stageEnsureStylesAndDOM() {
	if(document.getElementById('cb-enh-stage-overlay')) {
		return;
	}
	addStyle(`
		.cb-enh-stage-add-icon { float: right; cursor: pointer; position: absolute; bottom: -4px; right: 44px; opacity: 0.78; color: #3b82f6; }
		.cb-enh-stage-add-icon:hover { opacity: 1; transform: scale(1.1); }
		.FollowedDropdown__room .cb-enh-stage-add-icon { right: 28px; bottom: 2px; }
		#cb-enh-stage-pill {
			position: fixed; right: 16px; bottom: 16px; z-index: 99990;
			background: rgba(15, 23, 42, 0.92); color: #f8fafc;
			border: 1px solid #3b82f6; border-radius: 999px;
			padding: 8px 14px; font-size: 13px; font-weight: 600;
			cursor: pointer; display: flex; align-items: center; gap: 8px;
			box-shadow: 0 6px 20px rgba(0,0,0,0.45); user-select: none;
			backdrop-filter: blur(6px);
		}
		#cb-enh-stage-pill:hover { background: rgba(30, 41, 59, 0.98); }
		#cb-enh-stage-overlay {
			display: none; position: fixed; inset: 0; z-index: 99995;
			background: rgba(7, 10, 16, 0.92); backdrop-filter: blur(8px);
			flex-direction: column; padding: 10px; box-sizing: border-box; gap: 8px;
		}
		#cb-enh-stage-overlay.cb-enh-stage-open { display: flex; }
		#cb-enh-stage-toolbar {
			display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
			gap: 8px; padding: 6px 10px; background: rgba(15, 23, 42, 0.9);
			border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 8px; color: #f1f5f9;
		}
		.cb-enh-stage-btn-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
		.cb-enh-stage-btn {
			background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
			border-radius: 6px; padding: 6px 10px; font-size: 12px; font-weight: 600;
			cursor: pointer; user-select: none;
		}
		.cb-enh-stage-btn:hover { background: #334155; }
		.cb-enh-stage-btn.active { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-stage-btn.danger { border-color: #ef4444; color: #fca5a5; }
		#cb-enh-stage-body {
			flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px;
		}
		#cb-enh-stage-main-wrap {
			flex: 1; min-height: 0; display: flex; justify-content: center; align-items: center;
		}
		#cb-enh-stage-strip {
			height: 28vh; min-height: 140px; max-height: 290px;
			display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: 1fr; gap: 6px;
			overflow-y: auto;
		}
		#cb-enh-stage-overlay[data-mode^="grid-"] #cb-enh-stage-body {
			display: grid; gap: 8px; overflow-y: auto;
		}
		#cb-enh-stage-overlay[data-mode="grid-2x2"] #cb-enh-stage-body {
			grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(2, 1fr);
		}
		#cb-enh-stage-overlay[data-mode="grid-4x2"] #cb-enh-stage-body {
			grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(2, 1fr);
		}
		#cb-enh-stage-overlay[data-mode="grid-2x4"] #cb-enh-stage-body {
			grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(4, 1fr);
		}
		#cb-enh-stage-overlay[data-mode="grid-3x3"] #cb-enh-stage-body {
			grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr);
		}
		#cb-enh-stage-overlay[data-mode^="grid-"] #cb-enh-stage-main-wrap,
		#cb-enh-stage-overlay[data-mode^="grid-"] #cb-enh-stage-strip { display: contents; }
		.cb-enh-stage-tile {
			position: relative; width: 100%; height: 100%; background: #020617;
			border: 2px solid rgba(148, 163, 184, 0.25); border-radius: 8px;
			overflow: hidden; display: flex; align-items: center; justify-content: center;
			cursor: pointer;
		}
		.cb-enh-stage-tile.is-main { border-color: #3b82f6; }
		.cb-enh-stage-tile.is-strip:hover { border-color: #60a5fa; }
		.cb-enh-stage-tile.is-unmuted {
			border-color: #22c55e !important;
			box-shadow: 0 0 0 1px rgba(34, 197, 94, 0.55);
		}
		.cb-enh-stage-tile.is-dragging { opacity: 0.45; }
		.cb-enh-stage-tile.is-drop-target {
			border-color: #60a5fa !important;
			box-shadow: 0 0 0 2px rgba(96, 165, 250, 0.55);
		}
		.cb-enh-stage-tile video {
			width: 100%; height: 100%; object-fit: contain; background: #000;
			pointer-events: none; -webkit-user-drag: none; user-select: none;
		}
		.cb-enh-stage-tile-bar {
			position: absolute; left: 0; right: 0; top: 0;
			display: flex; align-items: center; justify-content: space-between; gap: 6px;
			padding: 5px 8px; background: linear-gradient(180deg, rgba(0,0,0,0.65), rgba(0,0,0,0));
			color: #fff; font-size: 12px; z-index: 3;
		}
		.cb-enh-stage-tile-left {
			display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto;
		}
		.cb-enh-stage-tile-name {
			font-weight: 700; color: #fff; text-decoration: none;
			overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
			text-shadow: 0 1px 3px rgba(0,0,0,0.9); flex-shrink: 0; max-width: 55%;
		}
		.cb-enh-stage-tile-loc {
			font-size: 11px; color: #cbd5e1; background: rgba(15, 23, 42, 0.72);
			border: 1px solid rgba(255,255,255,0.16); border-radius: 4px;
			padding: 1px 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
			min-width: 0; display: none;
		}
		.cb-enh-stage-tile-right { display: flex; align-items: center; gap: 6px; position: relative; }
		.cb-enh-stage-audio-btn {
			background: rgba(15, 23, 42, 0.72); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.22);
			border-radius: 5px; padding: 1px 6px; font-size: 12px; line-height: 1.2; cursor: pointer;
			opacity: 0.75; transition: background 0.12s, border-color 0.12s, opacity 0.12s;
		}
		.cb-enh-stage-audio-btn:hover { opacity: 1; background: rgba(30, 41, 59, 0.9); }
		.cb-enh-stage-tile.is-unmuted .cb-enh-stage-audio-btn {
			background: rgba(34, 197, 94, 0.28); border-color: #22c55e; color: #86efac; opacity: 1;
		}
		.cb-enh-stage-icon-btn {
			background: rgba(15, 23, 42, 0.72); color: #f8fafc; border: 1px solid rgba(255,255,255,0.22);
			border-radius: 5px; padding: 1px 6px; font-size: 12px; line-height: 1.2; font-weight: 700; cursor: pointer;
			opacity: 0.85; transition: background 0.12s, border-color 0.12s, opacity 0.12s;
		}
		.cb-enh-stage-icon-btn:hover { opacity: 1; background: #2563eb; border-color: #60a5fa; }
		.cb-enh-stage-icon-btn.cb-enh-stage-btn-remove:hover { background: #b91c1c; border-color: #f87171; }
		.cb-enh-stage-btn-menu {
			background: rgba(15, 23, 42, 0.72); color: #f8fafc; border: 1px solid rgba(255,255,255,0.22);
			border-radius: 5px; padding: 1px 7px; font-size: 14px; line-height: 1.2; font-weight: 700; cursor: pointer;
		}
		.cb-enh-stage-btn-menu:hover { background: #2563eb; }
		.cb-enh-stage-tile-menu {
			display: none; position: fixed; z-index: 99999;
			background: rgba(15, 23, 42, 0.98); border: 1px solid rgba(148, 163, 184, 0.45);
			border-radius: 6px; padding: 5px; min-width: 124px;
			box-shadow: 0 10px 28px rgba(0,0,0,0.75); flex-direction: column; gap: 4px;
		}
		.cb-enh-stage-tile-menu.open { display: flex; }
		.cb-enh-stage-mini-btn {
			background: #1e293b; color: #f8fafc; border: 1px solid rgba(255,255,255,0.12);
			border-radius: 4px; padding: 5px 8px; font-size: 11px; font-weight: 600;
			cursor: pointer; text-align: left; width: 100%;
		}
		.cb-enh-stage-mini-btn:hover { background: #2563eb; }
		.cb-enh-stage-mini-btn.danger { color: #fca5a5; border-color: rgba(239,68,68,0.4); }
		.cb-enh-stage-mini-btn.danger:hover { background: #b91c1c; color: #fff; }
		.cb-enh-stage-status {
			position: absolute; bottom: 6px; left: 8px; font-size: 11px; color: #cbd5e1;
			background: rgba(0,0,0,0.65); padding: 2px 6px; border-radius: 4px; pointer-events: none;
		}
		.cb-enh-stage-empty {
			color: #94a3b8; font-size: 14px; text-align: center; padding: 24px;
		}
		#cb-enh-stage-lag-banner {
			display: none; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
			padding: 6px 12px; background: rgba(120, 53, 15, 0.92); border: 1px solid #f59e0b;
			border-radius: 6px; color: #fef3c7; font-size: 12px; font-weight: 600;
		}
		#cb-enh-stage-lag-banner.show { display: flex; }
	`);

	document.body.insertAdjacentHTML('beforeend', `
		<div id="cb-enh-stage-pill" title="Open In-Page Live Stage">
			<span>Live Stage (<span id="cb-enh-stage-count">0</span>/<span id="cb-enh-stage-max-label">` + STAGE_MAX_SLOTS + `</span>)</span>
		</div>
		<div id="cb-enh-stage-overlay" data-mode="stage">
			<div id="cb-enh-stage-toolbar">
				<div class="cb-enh-stage-btn-group">
					<select id="cb-enh-stage-group" class="cb-enh-stage-btn" title="Switch Stream Group"></select>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-group-add" title="Create New Group">+ Group</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-group-rename" title="Rename Current Group">Rename</button>
					<button type="button" class="cb-enh-stage-btn danger" id="cb-enh-stage-group-del" title="Delete Current Group">Del</button>
					<select id="cb-enh-stage-layout" class="cb-enh-stage-btn" title="Select Stage / Grid Layout">
						<option value="stage">Stage (1 + 8)</option>
						<option value="grid-2x2">Grid 2×2 (4)</option>
						<option value="grid-4x2">Grid 4×2 (8)</option>
						<option value="grid-2x4">Grid 2×4 (8)</option>
						<option value="grid-3x3">Grid 3×3 (9)</option>
					</select>
					<select id="cb-enh-stage-max-streams" class="cb-enh-stage-btn" title="Max Active Streams">
						<option value="9">Max: 9</option>
						<option value="8">Max: 8</option>
						<option value="6">Max: 6</option>
						<option value="4">Max: 4</option>
						<option value="2">Max: 2</option>
					</select>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-load-row">Load Visible Row</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-random" title="Fill active group with random live cams">Randomize</button>
				</div>
				<div class="cb-enh-stage-btn-group">
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-uncap" title="Uncap resolution &amp; frame rate on all streams (uses more bandwidth/CPU)">Max Quality: Auto</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-optimize" title="Check dropped frames &amp; stalling and re-run stream optimizer">Optimize</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-fullscreen">Fullscreen</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-mute-all">Mute All</button>
					<button type="button" class="cb-enh-stage-btn danger" id="cb-enh-stage-clear">Clear All</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-discover" title="Switch to Discover">🔍 Discover</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-settings" title="Global Settings &amp; User Guide">⚙ Settings</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-close" title="Minimize (Esc or Right-Click)">✕ Hide</button>
				</div>
			</div>
			<div id="cb-enh-stage-lag-banner">
				<span id="cb-enh-stage-lag-msg">⚠ Playback lag detected.</span>
				<div class="cb-enh-stage-btn-group">
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-lag-drop">Drop to 4</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-lag-cap" style="display:none;">Auto-Cap Quality</button>
					<button type="button" class="cb-enh-stage-btn" id="cb-enh-stage-lag-dismiss">Dismiss</button>
				</div>
			</div>
			<div id="cb-enh-stage-body">
				<div id="cb-enh-stage-main-wrap"></div>
				<div id="cb-enh-stage-strip"></div>
			</div>
		</div>
	`);
}

function stageUpdatePill() {
	const countEl = document.getElementById('cb-enh-stage-count');
	if(countEl) {
		countEl.textContent = String(gStageOrder.length);
	}
	const maxEl = document.getElementById('cb-enh-stage-max-label');
	if(maxEl) {
		maxEl.textContent = String(stageGetMaxSlots());
	}
	const selMax = document.getElementById('cb-enh-stage-max-streams');
	if(selMax) {
		selMax.value = String(stageGetMaxSlots());
	}
}

function stageSetMaxStreams(newMax, trimExisting = true) {
	const clamped = clampInt(parseInt(newMax, 10) || STAGE_MAX_SLOTS, 2, STAGE_MAX_SLOTS);
	setSetting('stage-max-streams', clamped);
	if(trimExisting && gStageOrder.length > clamped) {
		const removed = gStageOrder.slice(clamped);
		gStageOrder = gStageOrder.slice(0, clamped);
		removed.forEach(stageDestroyStream);
		stageSaveState();
	}
	stageRender();
	if(gStageOpen) {
		stageResumeVisibleVideos();
	}
}

function stageHideLagBanner() {
	document.getElementById('cb-enh-stage-lag-banner')?.classList.remove('show');
}

function stageStopLagMonitor() {
	if(gStageLagTimer) {
		clearInterval(gStageLagTimer);
		gStageLagTimer = null;
	}
	if(gStageLagRaf) {
		cancelAnimationFrame(gStageLagRaf);
		gStageLagRaf = null;
	}
	gStageLagStreak = 0;
	gStageLagJankCount = 0;
	gStagePrevQuality.clear();
	stageHideLagBanner();
}

function stageStartLagMonitor() {
	stageStopLagMonitor();
	gStageLagLastFrame = (typeof performance !== 'undefined' ? performance.now() : Date.now());
	const tick = (now) => {
		if(!gStageOpen) {
			return;
		}
		if(gTheaterOpen) {
			gStageLagLastFrame = now;
			gStageLagRaf = requestAnimationFrame(tick);
			return;
		}
		if(now - gStageLagLastFrame > 140) {
			gStageLagJankCount++;
		}
		gStageLagLastFrame = now;
		gStageLagRaf = requestAnimationFrame(tick);
	};
	gStageLagRaf = requestAnimationFrame(tick);

	gStageLagTimer = setInterval(() => {
		if(!gStageOpen || gTheaterOpen) {
			return;
		}
		const activeCount = Math.min(gStageOrder.length, stageGetGridLimit());
		if(activeCount <= 3 || Date.now() < gStageLagSnoozeUntil) {
			gStageLagJankCount = 0;
			gStageLagStreak = 0;
			stageHideLagBanner();
			return;
		}
		let deltaDropped = 0;
		let deltaTotal = 0;
		let stallingCount = 0;
		gStageOrder.slice(0, activeCount).forEach(uname => {
			const entry = gStageStreams.get(uname);
			if(!entry || !entry.video) {
				return;
			}
			if(entry.hls && !entry.video.paused && entry.video.readyState < 3) {
				stallingCount++;
			}
			if(typeof entry.video.getVideoPlaybackQuality === 'function') {
				const q = entry.video.getVideoPlaybackQuality();
				const prev = gStagePrevQuality.get(uname) || { d: q.droppedVideoFrames, t: q.totalVideoFrames };
				deltaDropped += Math.max(0, q.droppedVideoFrames - prev.d);
				deltaTotal += Math.max(0, q.totalVideoFrames - prev.t);
				gStagePrevQuality.set(uname, { d: q.droppedVideoFrames, t: q.totalVideoFrames });
			}
		});
		const dropRatio = deltaTotal > 20 ? (deltaDropped / deltaTotal) : 0;
		const isLaggy = gStageLagJankCount >= 4 || (deltaDropped >= 12 && dropRatio >= 0.15) || stallingCount >= Math.ceil(activeCount * 0.6);
		gStageLagJankCount = 0;
		if(isLaggy) {
			gStageLagStreak++;
		}
		else {
			gStageLagStreak = Math.max(0, gStageLagStreak - 1);
		}
		if(gStageLagStreak >= 2) {
			const recommended = Math.max(2, activeCount <= 5 ? 2 : (activeCount <= 7 ? 4 : 6));
			const banner = document.getElementById('cb-enh-stage-lag-banner');
			const msg = document.getElementById('cb-enh-stage-lag-msg');
			const btnDrop = document.getElementById('cb-enh-stage-lag-drop');
			const btnCap = document.getElementById('cb-enh-stage-lag-cap');
			if(banner && msg && btnDrop) {
				msg.textContent = '⚠ Playback lag detected (' + activeCount + ' streams active). Recommend dropping to ' + recommended + ' streams.';
				btnDrop.style.display = 'inline-block';
				btnDrop.textContent = 'Drop to ' + recommended;
				btnDrop.dataset.target = String(recommended);
				if(btnCap) {
					btnCap.style.display = getSetting('stage-uncap-all') ? 'inline-block' : 'none';
				}
				banner.classList.add('show');
			}
		}
	}, 2500);
}

function stageRunOptimizerCheck() {
	gStageLagSnoozeUntil = 0;
	const activeCount = Math.min(gStageOrder.length, stageGetGridLimit());
	let totalDropped = 0;
	let totalFrames = 0;
	let stallingCount = 0;
	gStageOrder.slice(0, activeCount).forEach(uname => {
		const entry = gStageStreams.get(uname);
		if(!entry || !entry.video) {
			return;
		}
		if(entry.hls && !entry.video.paused && entry.video.readyState < 3) {
			stallingCount++;
		}
		if(typeof entry.video.getVideoPlaybackQuality === 'function') {
			const q = entry.video.getVideoPlaybackQuality();
			totalDropped += q.droppedVideoFrames || 0;
			totalFrames += q.totalVideoFrames || 0;
		}
	});
	stageStartLagMonitor();
	const dropPct = totalFrames > 0 ? Math.round((totalDropped / totalFrames) * 1000) / 10 : 0;
	const banner = document.getElementById('cb-enh-stage-lag-banner');
	const msg = document.getElementById('cb-enh-stage-lag-msg');
	const btnDrop = document.getElementById('cb-enh-stage-lag-drop');
	const btnCap = document.getElementById('cb-enh-stage-lag-cap');
	if(!banner || !msg || !btnDrop) {
		return;
	}
	const hasIssue = (totalDropped >= 15 && dropPct >= 3) || stallingCount > 0;
	const recommended = Math.max(2, activeCount <= 5 ? 2 : (activeCount <= 7 ? 4 : 6));
	if(activeCount === 0) {
		msg.textContent = 'Optimizer: No active streams.';
		btnDrop.style.display = 'none';
		if(btnCap) {
			btnCap.style.display = 'none';
		}
	}
	else if(hasIssue) {
		msg.textContent = '⚠ Optimizer: ' + totalDropped + ' dropped frames (' + dropPct + '%), ' + stallingCount + ' stalling across ' + activeCount + ' streams.';
		btnDrop.style.display = activeCount > 2 ? 'inline-block' : 'none';
		btnDrop.textContent = 'Drop to ' + recommended;
		btnDrop.dataset.target = String(recommended);
		if(btnCap) {
			btnCap.style.display = getSetting('stage-uncap-all') ? 'inline-block' : 'none';
		}
	}
	else {
		msg.textContent = '✓ Optimizer: ' + activeCount + ' streams healthy (' + totalDropped + ' / ' + totalFrames + ' frames dropped, ' + dropPct + '%).';
		btnDrop.style.display = 'none';
		if(btnCap) {
			btnCap.style.display = 'none';
		}
		setTimeout(() => {
			if(gStageLagStreak < 2) {
				stageHideLagBanner();
			}
		}, 5000);
	}
	banner.classList.add('show');
}

function stagePauseAllVideos() {
	const now = Date.now();
	gStageStreams.forEach(entry => {
		if(entry.video && !entry.video.paused) {
			entry.video.pause();
			entry.pausedAt = now;
		}
		if(entry.hls) {
			try {
				entry.hls.stopLoad();
			}
			catch(_e) {}
		}
	});
}

function stageResumeVisibleVideos() {
	if(gTheaterOpen) {
		return;
	}
	const visibleLimit = stageGetGridLimit();
	let fetchIdx = 0;
	gStageOrder.slice(0, visibleLimit).forEach(uname => {
		const entry = gStageStreams.get(uname);
		if(!entry) {
			return;
		}
		if(!entry.hls && !entry.req) {
			entry.refetchCount = 0;
			stageFetchAndAttach(entry, fetchIdx * 120);
			fetchIdx++;
			return;
		}
		if(entry.video && entry.video.paused && entry.hls) {
			const pausedMs = entry.pausedAt ? (Date.now() - entry.pausedAt) : 0;
			entry.pausedAt = 0;
			const hasErrorBanner = entry.status && entry.status.style.display !== 'none';
			if(pausedMs > 8000 || hasErrorBanner) {
				entry.refetchCount = 0;
				stageFetchAndAttach(entry, fetchIdx * 100);
				fetchIdx++;
				return;
			}
			if(pausedMs > 4000) {
				try {
					entry.hls.once(Hls.Events.FRAG_BUFFERED, () => {
						if(entry.hls && Number.isFinite(entry.hls.liveSyncPosition) && (entry.hls.liveSyncPosition - entry.video.currentTime) > 6) {
							try {
								entry.video.currentTime = entry.hls.liveSyncPosition;
							}
							catch(_e) {}
						}
					});
					entry.hls.startLoad(-1);
				}
				catch(_e) {}
			}
			else {
				try {
					entry.hls.startLoad();
				}
				catch(_e) {}
			}
			entry.video.play().catch(() => {});
		}
	});
}

const STAGE_OPEN_KEY = 'cb-enh-stage-open';

function stageOpen() {
	stageEnsureStylesAndDOM();
	stageUpdateUncapButton();
	if(!gStageOpen && !(history.state && history.state.cbEnhStage)) {
		try {
			history.pushState({ cbEnhStage: true }, '');
		}
		catch(_e) {}
	}
	gStageOpen = true;
	localStorage.setItem(STAGE_OPEN_KEY, '1');
	const overlay = document.getElementById('cb-enh-stage-overlay');
	overlay.classList.add('cb-enh-stage-open');
	stageRender();
	stageResumeVisibleVideos();
	stageStartLagMonitor();
}

function stageClose(fromPopstate = false) {
	const overlay = document.getElementById('cb-enh-stage-overlay');
	if(!overlay || !gStageOpen) {
		return;
	}
	gStageOpen = false;
	localStorage.setItem(STAGE_OPEN_KEY, '0');
	stageStopLagMonitor();
	if(document.fullscreenElement === overlay) {
		document.exitFullscreen().catch(() => {});
	}
	overlay.classList.remove('cb-enh-stage-open');
	stagePauseAllVideos();
	if(!fromPopstate && history.state && history.state.cbEnhStage) {
		try {
			history.back();
		}
		catch(_e) {}
	}
}

function stageSetMode(mode, save = true) {
	const valid = ['stage', 'grid-2x2', 'grid-4x2', 'grid-2x4', 'grid-3x3'];
	gStageMode = valid.includes(mode) ? mode : 'stage';
	const overlay = document.getElementById('cb-enh-stage-overlay');
	if(overlay) {
		overlay.setAttribute('data-mode', gStageMode);
	}
	const sel = document.getElementById('cb-enh-stage-layout');
	if(sel && sel.value !== gStageMode) {
		sel.value = gStageMode;
	}
	if(save) {
		stageSaveState();
	}
	stageRender();
	if(gStageOpen) {
		stageResumeVisibleVideos();
	}
}

function countryCodeToFlag(cc) {
	const code = String(cc || '').trim().toUpperCase();
	if(!/^[A-Z]{2}$/.test(code)) {
		return '';
	}
	return String.fromCodePoint(0x1F1E6 + code.charCodeAt(0) - 65, 0x1F1E6 + code.charCodeAt(1) - 65);
}

function formatRoomLocation(country, location = '', compact = false) {
	const cc = String(country || '').trim().toUpperCase();
	const loc = String(location || '').trim();
	const flag = countryCodeToFlag(cc);
	let countryName = '';
	if(cc && typeof getLocale === 'function') {
		const localized = getLocale('cc_' + cc.toLowerCase());
		if(localized && localized !== 'cc_' + cc.toLowerCase()) {
			countryName = localized;
		}
	}
	if(compact) {
		if(flag && cc) {
			return flag + ' ' + cc;
		}
		return loc || cc || '';
	}
	if(loc && flag) {
		return flag + ' ' + loc;
	}
	if(loc) {
		return loc;
	}
	if(flag && countryName) {
		return flag + ' ' + countryName;
	}
	if(flag && cc) {
		return flag + ' ' + cc;
	}
	return countryName || cc || '';
}

function roomLookupLocation(username, apiData = null) {
	const u = String(username || '').trim().toLowerCase();
	let country = String(apiData?.country || apiData?.broadcaster_country || '').trim().toUpperCase();
	let location = String(apiData?.location || '').trim();

	if((!country || !location) && typeof gDiscoverRooms !== 'undefined' && Array.isArray(gDiscoverRooms)) {
		const found = gDiscoverRooms.find(r => r.username.toLowerCase() === u);
		if(found) {
			if(!country && found.country) country = found.country;
			if(!location && found.location) location = found.location;
		}
	}
	if(!country && typeof watchLookupRoomMeta === 'function') {
		const meta = watchLookupRoomMeta(u);
		if(meta?.country) country = meta.country;
	}
	if(!country && u) {
		const safeU = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(u) : u.replace(/[^a-zA-Z0-9_-]/g, '');
		const card = document.querySelector(`.RoomCard a[href="/${safeU}/"]`)?.closest('.RoomCard');
		const flagEl = card?.querySelector('.thumbnail_flag > span[class*="fi-"]');
		if(flagEl) {
			const m = flagEl.className.match(/\bfi-([a-z]{2})\b/i);
			if(m) country = m[1].toUpperCase();
		}
	}
	return {
		country,
		location,
		text: formatRoomLocation(country, location, false),
		compactText: formatRoomLocation(country, location, true)
	};
}

function stageCreateTile(username) {
	const tile = document.createElement('div');
	tile.className = 'cb-enh-stage-tile';
	tile.dataset.username = username;
	tile.draggable = true;

	const video = document.createElement('video');
	video.setAttribute('autoplay', '');
	video.setAttribute('playsinline', '');
	video.setAttribute('muted', '');
	video.autoplay = true;
	video.playsInline = true;
	video.muted = true;

	const bar = document.createElement('div');
	bar.className = 'cb-enh-stage-tile-bar';

	const left = document.createElement('div');
	left.className = 'cb-enh-stage-tile-left';

	const link = document.createElement('a');
	link.className = 'cb-enh-stage-tile-name';
	link.href = '/' + username + '/';
	link.target = '_blank';
	link.rel = 'noopener';
	link.textContent = username;

	const locEl = document.createElement('span');
	locEl.className = 'cb-enh-stage-tile-loc';
	const initLoc = roomLookupLocation(username);
	if(initLoc.compactText) {
		locEl.textContent = initLoc.compactText;
		locEl.title = initLoc.text || initLoc.compactText;
		locEl.style.display = 'inline-block';
	}
	left.append(link, locEl);

	const right = document.createElement('div');
	right.className = 'cb-enh-stage-tile-right';

	const audioBadge = document.createElement('button');
	audioBadge.type = 'button';
	audioBadge.className = 'cb-enh-stage-audio-btn';
	audioBadge.textContent = '🔇';
	audioBadge.title = 'Toggle audio independently (Shift+click for solo)';

	const btnTheaterIcon = document.createElement('button');
	btnTheaterIcon.type = 'button';
	btnTheaterIcon.className = 'cb-enh-stage-icon-btn cb-enh-stage-btn-theater';
	btnTheaterIcon.textContent = '⛶';
	btnTheaterIcon.title = 'Open Theater Mode';

	const btnRemoveIcon = document.createElement('button');
	btnRemoveIcon.type = 'button';
	btnRemoveIcon.className = 'cb-enh-stage-icon-btn cb-enh-stage-btn-remove';
	btnRemoveIcon.textContent = '✕';
	btnRemoveIcon.title = 'Remove from Live Stage';

	const btnMenu = document.createElement('button');
	btnMenu.type = 'button';
	btnMenu.className = 'cb-enh-stage-btn-menu';
	btnMenu.textContent = '⋮';
	btnMenu.title = 'Stream Controls';

	const menu = document.createElement('div');
	menu.className = 'cb-enh-stage-tile-menu';

	const btnFocus = document.createElement('button');
	btnFocus.type = 'button';
	btnFocus.className = 'cb-enh-stage-mini-btn cb-enh-stage-btn-focus';
	btnFocus.textContent = 'Main Stage';
	btnFocus.title = 'Promote to Main Stage';

	const btnTheater = document.createElement('button');
	btnTheater.type = 'button';
	btnTheater.className = 'cb-enh-stage-mini-btn cb-enh-stage-btn-theater';
	btnTheater.textContent = 'Theater + Chat';
	btnTheater.title = 'Watch full resolution with integrated chat';

	const btnMute = document.createElement('button');
	btnMute.type = 'button';
	btnMute.className = 'cb-enh-stage-mini-btn cb-enh-stage-btn-mute';
	btnMute.textContent = 'Unmute';

	const btnOpen = document.createElement('button');
	btnOpen.type = 'button';
	btnOpen.className = 'cb-enh-stage-mini-btn cb-enh-stage-btn-open';
	btnOpen.textContent = 'Open Room';
	btnOpen.title = 'Go to Room Page';

	const btnRemove = document.createElement('button');
	btnRemove.type = 'button';
	btnRemove.className = 'cb-enh-stage-mini-btn danger cb-enh-stage-btn-remove';
	btnRemove.textContent = 'Remove';
	btnRemove.title = 'Remove from Live Stage';

	menu.append(btnFocus, btnTheater, btnMute, btnOpen, btnRemove);
	right.append(audioBadge, btnTheaterIcon, btnRemoveIcon, btnMenu, menu);
	bar.append(left, right);

	const status = document.createElement('div');
	status.className = 'cb-enh-stage-status';
	status.textContent = 'Loading...';

	tile.append(video, bar, status);
	return { tile, video, status, btnMute, btnFocus, audioBadge, menu, locEl };
}

function stageSyncAudioUI(entry) {
	if(!entry || !entry.video) {
		return;
	}
	const isMuted = Boolean(entry.video.muted);
	if(entry.btnMute) {
		entry.btnMute.textContent = isMuted ? 'Unmute' : 'Mute';
	}
	if(entry.tile) {
		entry.tile.classList.toggle('is-unmuted', !isMuted);
	}
	if(entry.audioBadge) {
		entry.audioBadge.textContent = isMuted ? '🔇' : '🔊';
	}
}

function stageToggleAudio(entry, solo = true) {
	if(!entry || !entry.video) {
		return;
	}
	const willUnmute = entry.video.muted;
	if(willUnmute && solo) {
		gStageStreams.forEach(other => {
			if(other !== entry && other.video && !other.video.muted) {
				other.video.muted = true;
				stageSyncAudioUI(other);
			}
		});
	}
	entry.video.muted = !willUnmute;
	if(!entry.video.muted) {
		entry.video.volume = 1;
		entry.video.play().catch(() => {});
	}
	stageSyncAudioUI(entry);
}

function stageGetBestLevelIndex(levels) {
	let bestIdx = levels.length - 1;
	let bestScore = -1;
	for(let i = 0; i < levels.length; i++) {
		const lv = levels[i];
		const h = lv.height || 0;
		const fps = lv.frameRate || 0;
		const br = lv.bitrate || 0;
		const score = h * 1e9 + fps * 1e6 + br;
		if(score >= bestScore) {
			bestScore = score;
			bestIdx = i;
		}
	}
	return bestIdx;
}

function stageApplyTileQuality(entry, isMain) {
	if(!entry.hls || !entry.hls.levels || entry.hls.levels.length <= 1) {
		return;
	}
	const uncapAll = Boolean(getSetting('stage-uncap-all'));
	let targetLevel;
	if(isMain || uncapAll) {
		entry.hls.autoLevelCapping = -1;
		targetLevel = stageGetBestLevelIndex(entry.hls.levels);
	}
	else {
		const maxH = gStageMode === 'grid-2x2' ? 480 : (gStageOrder.length > 5 ? 240 : 360);
		multiUpdateVideoQuality(entry.hls, maxH);
		targetLevel = entry.hls.autoLevelCapping;
	}
	if(entry.hls.currentLevel !== targetLevel) {
		if(entry.video && !entry.video.paused && entry.video.readyState >= 2) {
			entry.hls.nextLevel = targetLevel;
		}
		else {
			entry.hls.currentLevel = targetLevel;
		}
	}
}

function stageUpdateUncapButton() {
	const btn = document.getElementById('cb-enh-stage-uncap');
	if(!btn) {
		return;
	}
	const uncapAll = Boolean(getSetting('stage-uncap-all'));
	btn.classList.toggle('active', uncapAll);
	btn.textContent = uncapAll ? 'Max Quality: Uncapped' : 'Max Quality: Auto';
}

function stageUpdateAllQuality() {
	stageUpdateUncapButton();
	const limit = stageGetGridLimit();
	gStageOrder.slice(0, limit).forEach((uname, idx) => {
		const entry = gStageStreams.get(uname);
		if(!entry) {
			return;
		}
		const isMain = gStageMode === 'stage' && idx === 0;
		stageApplyTileQuality(entry, isMain);
	});
}

function stageResetVideoElement(video) {
	if(!video) {
		return;
	}
	try {
		video.pause();
		video.srcObject = null;
		video.removeAttribute('src');
		video.load();
	}
	catch(_e) {}
}

function stageFetchAndAttach(entry, delayMs = 0) {
	if(entry.attachTimer) {
		clearTimeout(entry.attachTimer);
		entry.attachTimer = null;
	}
	if(entry.retryTimer) {
		clearTimeout(entry.retryTimer);
		entry.retryTimer = null;
	}
	if(delayMs > 0) {
		entry.status.style.display = 'block';
		entry.status.textContent = 'Queued...';
		entry.attachTimer = setTimeout(() => {
			entry.attachTimer = null;
			if(gStageStreams.has(entry.username)) {
				stageFetchAndAttach(entry, 0);
			}
		}, delayMs);
		return;
	}
	if(entry.req && typeof entry.req.abort === 'function') {
		entry.req.abort();
		entry.req = null;
	}
	entry.status.style.display = 'block';
	entry.status.textContent = 'Connecting...';
	entry.req = xmlhttpRequest_tryNative({
		method: 'GET',
		url: '/api/chatvideocontext/' + entry.username + '/',
		timeout: 30000,
		onload: function(res) {
			entry.req = null;
			if(!gStageStreams.has(entry.username)) {
				return;
			}
			let data;
			try {
				data = JSON.parse(res.responseText);
			}
			catch(err) {
				entry.status.textContent = 'Parse error';
				return;
			}
			if(data.room_status !== 'public' || !data.hls_source) {
				entry.status.textContent = data.room_status || 'Offline';
				return;
			}
			const hlsUrl = cutPlaylistUrl(data.hls_source);
			const keepMuted = entry.video ? Boolean(entry.video.muted) : true;
			const keepVolume = entry.video ? entry.video.volume : 1;
			if(entry.hls) {
				try {
					entry.hls.stopLoad();
					entry.hls.detachMedia();
					entry.hls.destroy();
				}
				catch(_e) {}
				entry.hls = null;
				stageResetVideoElement(entry.video);
				if(entry.video) {
					const curMuted = Boolean(entry.video.muted);
					entry.video.muted = curMuted;
					entry.video.volume = keepVolume;
					stageSyncAudioUI(entry);
				}
			}
			entry.netRetries = 0;
			entry.mediaRetries = 0;
			const hls = createHLS({
				lowLatencyMode: false,
				maxBufferLength: 15,
				maxMaxBufferLength: 30,
				maxBufferSize: 20 * 1000 * 1000,
				backBufferLength: 8,
				liveSyncDurationCount: 3,
				liveMaxLatencyDurationCount: 6,
				capLevelToPlayerSize: true
			});
			entry.hls = hls;
			hls.on(Hls.Events.FRAG_BUFFERED, function() {
				entry.netRetries = 0;
				entry.mediaRetries = 0;
				entry.refetchCount = 0;
				if(entry.status && entry.status.style.display !== 'none') {
					entry.status.style.display = 'none';
				}
			});
			hls.on(Hls.Events.MANIFEST_PARSED, function() {
				if(!gStageStreams.has(entry.username) || entry.hls !== hls) {
					hls.destroy();
					return;
				}
				const isMain = gStageMode === 'stage' && gStageOrder[0] === entry.username;
				stageApplyTileQuality(entry, isMain);
				if(entry.video) {
					entry.video.muted = keepMuted;
					entry.video.volume = keepVolume;
					stageSyncAudioUI(entry);
				}
				hls.startLoad();
				if(gStageOpen && !gTheaterOpen) {
					entry.video.play().catch(() => {});
				}
				entry.status.style.display = 'none';
				if(entry.locEl) {
					const locInfo = roomLookupLocation(entry.username, data);
					if(locInfo.compactText) {
						entry.locEl.textContent = locInfo.compactText;
						entry.locEl.title = locInfo.text || locInfo.compactText;
						entry.locEl.style.display = 'inline-block';
					}
				}
			});
			hls.on(Hls.Events.ERROR, function(_ev, errData) {
				if(!errData || !errData.fatal || entry.hls !== hls || !gStageStreams.has(entry.username)) {
					return;
				}
				if(errData.type === Hls.ErrorTypes.NETWORK_ERROR) {
					if((entry.netRetries || 0) < 2) {
						entry.netRetries = (entry.netRetries || 0) + 1;
						entry.status.style.display = 'block';
						entry.status.textContent = 'Reconnecting...';
						if(entry.retryTimer) {
							clearTimeout(entry.retryTimer);
						}
						entry.retryTimer = setTimeout(() => {
							entry.retryTimer = null;
							if(entry.hls === hls && gStageOpen && !gTheaterOpen) {
								try {
									hls.startLoad(-1);
								}
								catch(_e) {}
							}
						}, 800 * entry.netRetries);
						return;
					}
					if((entry.refetchCount || 0) < 2) {
						entry.refetchCount = (entry.refetchCount || 0) + 1;
						entry.status.style.display = 'block';
						entry.status.textContent = 'Reconnecting...';
						stageFetchAndAttach(entry, 600);
						return;
					}
				}
				if(errData.type === Hls.ErrorTypes.MEDIA_ERROR && (entry.mediaRetries || 0) < 2) {
					entry.mediaRetries = (entry.mediaRetries || 0) + 1;
					const attempt = entry.mediaRetries;
					if(entry.retryTimer) {
						clearTimeout(entry.retryTimer);
					}
					entry.retryTimer = setTimeout(() => {
						entry.retryTimer = null;
						if(entry.hls === hls && gStageOpen && !gTheaterOpen) {
							try {
								if(attempt === 2) {
									hls.swapAudioCodec();
								}
								hls.recoverMediaError();
							}
							catch(_e) {}
						}
					}, 250);
					return;
				}
				entry.status.style.display = 'block';
				entry.status.textContent = 'Stream error';
			});
			hls.loadSource(hlsUrl);
			hls.attachMedia(entry.video);
		},
		onerror: function() {
			entry.req = null;
			entry.status.textContent = 'Network error';
		}
	});
}

function stageReconcileContainer(container, desiredNodes) {
	const desiredSet = new Set(desiredNodes);
	Array.from(container.children).forEach(child => {
		if(!desiredSet.has(child)) {
			child.remove();
		}
	});
	desiredNodes.forEach((node, idx) => {
		const currentAtIdx = container.children[idx];
		if(currentAtIdx !== node) {
			container.insertBefore(node, currentAtIdx || null);
		}
	});
}

function stageRender() {
	const mainWrap = document.getElementById('cb-enh-stage-main-wrap');
	const strip = document.getElementById('cb-enh-stage-strip');
	if(!mainWrap || !strip) {
		return;
	}
	const limit = stageGetGridLimit();
	const activeUsers = gStageOrder.slice(0, limit);
	const activeSet = new Set(activeUsers);
	gStageStreams.forEach((entry, uname) => {
		if(!activeSet.has(uname)) {
			if(entry.video && !entry.video.paused) {
				entry.video.pause();
			}
			if(entry.hls) {
				try {
					entry.hls.stopLoad();
				}
				catch(_e) {}
			}
		}
	});

	if(gStageOrder.length === 0) {
		strip.replaceChildren();
		if(!mainWrap.querySelector('.cb-enh-stage-empty') || mainWrap.children.length !== 1) {
			const empty = document.createElement('div');
			empty.className = 'cb-enh-stage-empty';
			empty.textContent = 'No streams loaded yet. Click the Stage icon on any room card or tap "Load Visible Row".';
			mainWrap.replaceChildren(empty);
		}
		stageUpdatePill();
		return;
	}

	const audioSnapshot = new Map();
	activeUsers.forEach((uname) => {
		const entry = gStageStreams.get(uname);
		if(entry?.video) {
			audioSnapshot.set(uname, {
				muted: Boolean(entry.video.muted),
				volume: entry.video.volume,
				wasPlaying: !entry.video.paused
			});
		}
	});

	const mainNodes = [];
	const stripNodes = [];
	activeUsers.forEach((uname, idx) => {
		const entry = gStageStreams.get(uname);
		if(!entry) {
			return;
		}
		const isMain = gStageMode === 'stage' && idx === 0;
		entry.tile.classList.toggle('is-main', isMain);
		entry.tile.classList.toggle('is-strip', gStageMode === 'stage' && idx > 0);
		entry.btnFocus.style.display = isMain ? 'none' : 'block';
		stageApplyTileQuality(entry, isMain);

		if(gStageMode !== 'stage' || idx === 0) {
			mainNodes.push(entry.tile);
		}
		else {
			stripNodes.push(entry.tile);
		}
	});

	stageReconcileContainer(mainWrap, mainNodes);
	stageReconcileContainer(strip, stripNodes);

	activeUsers.forEach((uname) => {
		const entry = gStageStreams.get(uname);
		if(!entry) {
			return;
		}
		const snap = audioSnapshot.get(uname);
		if(snap && entry.video) {
			entry.video.muted = snap.muted;
			entry.video.volume = snap.volume;
			if(snap.wasPlaying && entry.video.paused) {
				entry.video.play().catch(() => {});
			}
		}
		stageSyncAudioUI(entry);
	});

	stageUpdatePill();
}

function stageCreateEntry(username) {
	const ui = stageCreateTile(username);
	const entry = {
		username,
		hls: null,
		req: null,
		video: ui.video,
		tile: ui.tile,
		status: ui.status,
		btnMute: ui.btnMute,
		btnFocus: ui.btnFocus,
		audioBadge: ui.audioBadge,
		menu: ui.menu,
		locEl: ui.locEl
	};
	gStageStreams.set(username, entry);
	if(entry.video) {
		entry.video.addEventListener('volumechange', () => stageSyncAudioUI(entry));
	}
	return entry;
}

function stageAddRoom(username, openOverlay = true) {
	if(!username) {
		return;
	}
	stageEnsureStylesAndDOM();
	stageUpdateUncapButton();
	const existingIdx = gStageOrder.indexOf(username);
	if(existingIdx !== -1) {
		if(existingIdx !== 0) {
			stagePromoteRoom(username);
		}
		if(openOverlay) {
			stageOpen();
		}
		return;
	}
	const maxSlots = stageGetMaxSlots();
	if(gStageOrder.length >= maxSlots) {
		const evicted = gStageOrder.pop();
		stageDestroyStream(evicted);
	}
	const entry = stageCreateEntry(username);
	gStageOrder.push(username);
	stageSaveState();
	stageFetchAndAttach(entry);
	if(openOverlay) {
		stageOpen();
	}
	else {
		stageRender();
	}
	if(gTheaterOpen) {
		roomTheaterSyncStageBtn();
		roomTheaterSyncStageNav();
	}
}

function stageDestroyStream(username) {
	const entry = gStageStreams.get(username);
	if(!entry) {
		return;
	}
	if(entry.attachTimer) {
		clearTimeout(entry.attachTimer);
		entry.attachTimer = null;
	}
	if(entry.retryTimer) {
		clearTimeout(entry.retryTimer);
		entry.retryTimer = null;
	}
	if(entry.req && typeof entry.req.abort === 'function') {
		entry.req.abort();
		entry.req = null;
	}
	if(entry.hls) {
		try {
			entry.hls.stopLoad();
			entry.hls.detachMedia();
			entry.hls.destroy();
		}
		catch(_e) {}
		entry.hls = null;
	}
	stageResetVideoElement(entry.video);
	entry.tile.remove();
	gStageStreams.delete(username);
}

function stageSetRooms(usernames, openOverlay = true) {
	stageEnsureStylesAndDOM();
	stageUpdateUncapButton();
	[...gStageOrder].forEach(stageDestroyStream);
	gStageOrder = [];
	const maxSlots = stageGetMaxSlots();
	const seen = new Set();
	const list = [];
	(Array.isArray(usernames) ? usernames : []).forEach(uname => {
		if(typeof uname === 'string' && uname && !seen.has(uname) && list.length < maxSlots) {
			seen.add(uname);
			list.push(uname);
		}
	});
	list.forEach(uname => {
		stageCreateEntry(uname);
		gStageOrder.push(uname);
	});
	stageSaveState();
	if(openOverlay) {
		stageOpen();
	}
	else {
		stageRender();
		list.forEach((uname, idx) => {
			const entry = gStageStreams.get(uname);
			if(entry) {
				stageFetchAndAttach(entry, idx * 120);
			}
		});
	}
}

function stageRemoveRoom(username) {
	gStageOrder = gStageOrder.filter(u => u !== username);
	stageDestroyStream(username);
	stageSaveState();
	stageRender();
	if(gTheaterOpen) {
		roomTheaterSyncStageBtn();
		roomTheaterSyncStageNav();
	}
}

function stagePromoteRoom(username) {
	const idx = gStageOrder.indexOf(username);
	if(idx === -1) {
		return;
	}
	if(idx > 0) {
		const currentMain = gStageOrder[0];
		gStageOrder[0] = username;
		gStageOrder[idx] = currentMain;
		stageSaveState();
	}
	if(gStageMode !== 'stage') {
		stageSetMode('stage');
	}
	else if(idx > 0) {
		stageRender();
	}
}

function stageClearAll() {
	[...gStageOrder].forEach(stageDestroyStream);
	gStageOrder = [];
	stageSaveState();
	stageRender();
	if(gTheaterOpen) {
		roomTheaterSyncStageBtn();
		roomTheaterSyncStageNav();
	}
}

function stageLoadVisibleRow() {
	const cards = Array.from(document.querySelectorAll('.RoomCard, .roomCard')).filter(card => {
		if(card.querySelector('.thumbnail_label_c_private_show, .thumbnail_label_offline, .thumbnail_label_c_away')) {
			return false;
		}
		const rect = card.getBoundingClientRect();
		return rect.bottom > 0 && rect.top < window.innerHeight;
	});
	const picked = [];
	for(const card of cards) {
		const uname = card.querySelector('a[data-room]')?.getAttribute('data-room');
		if(uname && !picked.includes(uname)) {
			picked.push(uname);
		}
		if(picked.length >= stageGetMaxSlots()) {
			break;
		}
	}
	if(picked.length === 0) {
		return;
	}
	stageSetRooms(picked, true);
}

function stageShuffleArray(arr) {
	const copy = arr.slice();
	for(let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const tmp = copy[i];
		copy[i] = copy[j];
		copy[j] = tmp;
	}
	return copy;
}

async function stageLoadRandom() {
	const btn = document.getElementById('cb-enh-stage-random');
	if(btn) {
		btn.disabled = true;
		btn.textContent = 'Picking...';
	}
	try {
		let pool = [];
		if(Array.isArray(gDiscoverFiltered) && gDiscoverFiltered.length >= stageGetMaxSlots()) {
			pool = gDiscoverFiltered.filter(r => r.showType === 'public').map(r => r.username);
		}
		if(pool.length < stageGetMaxSlots()) {
			const map = new Map();
			try {
				const data = await discoverRequestJSON('/api/ts/roomlist/room-list/?offset=0&limit=90');
				const list = Array.isArray(data?.rooms) ? data.rooms : (Array.isArray(data?.results) ? data.results : []);
				list.forEach(item => {
					const norm = discoverNormalizeRoom(item);
					if(norm && norm.showType === 'public' && !map.has(norm.username)) {
						map.set(norm.username, norm);
					}
				});
			}
			catch(_e) {}
			if(map.size < stageGetMaxSlots()) {
				try {
					const data = await discoverRequestJSON('/api/public/affiliates/onlinerooms/?wm=9bmhN&client_ip=request_ip&format=json&limit=180&offset=0');
					const list = Array.isArray(data?.results) ? data.results : [];
					list.forEach(item => {
						const norm = discoverNormalizeRoom(item);
						if(norm && norm.showType === 'public' && !map.has(norm.username)) {
							map.set(norm.username, norm);
						}
					});
				}
				catch(_e2) {}
			}
			if(map.size === 0) {
				discoverScrapeDOMFallback(map);
			}
			pool = Array.from(map.keys());
		}
		if(pool.length > 0) {
			const picked = stageShuffleArray(pool).slice(0, stageGetMaxSlots());
			stageSetRooms(picked, true);
		}
	}
	finally {
		if(btn) {
			btn.disabled = false;
			btn.textContent = 'Randomize';
		}
	}
}

function initLiveStage() {
	if(isMultiViewPage()) {
		return;
	}
	stageEnsureStylesAndDOM();
	stageUpdateUncapButton();
	stageRestoreState();

	document.addEventListener('click', (e) => {
		const btnAdd = e.target.closest('.cb-enh-stage-add-icon');
		if(btnAdd) {
			e.preventDefault();
			e.stopImmediatePropagation();
			const uname = btnAdd.closest('.RoomCard, .roomCard')?.querySelector('a[data-room]')?.getAttribute('data-room')
				|| btnAdd.closest('.FollowedDropdown__room')?.querySelector('img.FollowedDropdown__room-image')?.getAttribute('alt');
			if(uname) {
				stageAddRoom(uname, true);
			}
			return;
		}
		if(e.target.closest('#cb-enh-stage-pill')) {
			if(gStageOpen) {
				stageClose();
			}
			else {
				stageOpen();
			}
			return;
		}
		if(e.target.closest('#cb-enh-stage-group-add')) {
			stageCreateGroup();
			return;
		}
		if(e.target.closest('#cb-enh-stage-group-rename')) {
			stageRenameGroup();
			return;
		}
		if(e.target.closest('#cb-enh-stage-group-del')) {
			stageDeleteGroup();
			return;
		}
		if(e.target.closest('#cb-enh-stage-lag-drop')) {
			const target = parseInt(e.target.closest('#cb-enh-stage-lag-drop').dataset.target, 10) || 4;
			stageSetMaxStreams(target, true);
			stageHideLagBanner();
			return;
		}
		if(e.target.closest('#cb-enh-stage-lag-cap')) {
			setSetting('stage-uncap-all', false);
			stageUpdateAllQuality();
			stageHideLagBanner();
			return;
		}
		if(e.target.closest('#cb-enh-stage-lag-dismiss')) {
			gStageLagSnoozeUntil = Date.now() + 60000;
			gStageLagStreak = 0;
			stageHideLagBanner();
			return;
		}
		if(e.target.closest('#cb-enh-stage-load-row')) {
			stageLoadVisibleRow();
			return;
		}
		if(e.target.closest('#cb-enh-stage-random')) {
			stageLoadRandom();
			return;
		}
		if(e.target.closest('#cb-enh-stage-discover')) {
			stageClose(true);
			if(typeof discoverOpen === 'function') {
				discoverOpen();
			}
			return;
		}
		if(e.target.closest('#cb-enh-stage-uncap')) {
			setSetting('stage-uncap-all', !Boolean(getSetting('stage-uncap-all')));
			stageUpdateAllQuality();
			return;
		}
		if(e.target.closest('#cb-enh-stage-optimize')) {
			stageRunOptimizerCheck();
			return;
		}
		if(e.target.closest('#cb-enh-stage-fullscreen')) {
			const overlay = document.getElementById('cb-enh-stage-overlay');
			if(overlay) {
				if(document.fullscreenElement === overlay) {
					document.exitFullscreen().catch(() => {});
				}
				else if(overlay.requestFullscreen) {
					overlay.requestFullscreen().catch(() => {});
				}
			}
			return;
		}
		if(e.target.closest('#cb-enh-stage-mute-all')) {
			gStageStreams.forEach(entry => {
				entry.video.muted = true;
				stageSyncAudioUI(entry);
			});
			return;
		}
		if(e.target.closest('#cb-enh-stage-clear')) {
			stageClearAll();
			return;
		}
		if(e.target.closest('#cb-enh-stage-close')) {
			stageClose();
			return;
		}
		const tile = e.target.closest('.cb-enh-stage-tile');
		if(tile) {
			const uname = tile.dataset.username;
			const entry = gStageStreams.get(uname);
			if(!entry) {
				return;
			}
			const menuBtn = e.target.closest('.cb-enh-stage-btn-menu');
			if(menuBtn) {
				e.preventDefault();
				e.stopPropagation();
				const wasOpen = entry.menu?.classList.contains('open');
				document.querySelectorAll('.cb-enh-stage-tile-menu.open').forEach(m => m.classList.remove('open'));
				if(!wasOpen && entry.menu) {
					const rect = menuBtn.getBoundingClientRect();
					entry.menu.style.right = Math.max(8, window.innerWidth - rect.right) + 'px';
					entry.menu.style.left = 'auto';
					if(window.innerHeight - rect.bottom >= 120) {
						entry.menu.style.top = (rect.bottom + 4) + 'px';
						entry.menu.style.bottom = 'auto';
					}
					else {
						entry.menu.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
						entry.menu.style.top = 'auto';
					}
					entry.menu.classList.add('open');
				}
				return;
			}
			if(e.target.closest('.cb-enh-stage-btn-remove')) {
				entry.menu?.classList.remove('open');
				stageRemoveRoom(uname);
			}
			else if(e.target.closest('.cb-enh-stage-btn-open')) {
				entry.menu?.classList.remove('open');
				if(document.fullscreenElement) {
					document.exitFullscreen().catch(() => {});
				}
				window.location.href = '/' + uname + '/';
			}
			else if(e.target.closest('.cb-enh-stage-btn-focus')) {
				entry.menu?.classList.remove('open');
				stagePromoteRoom(uname);
			}
			else if(e.target.closest('.cb-enh-stage-btn-theater')) {
				entry.menu?.classList.remove('open');
				if(typeof roomTheaterOpen === 'function') {
					roomTheaterOpen(uname);
				}
			}
			else if(e.target.closest('.cb-enh-stage-audio-btn') || e.target.closest('.cb-enh-stage-btn-mute') || !e.target.closest('a, button, .cb-enh-stage-tile-menu')) {
				e.preventDefault();
				e.stopImmediatePropagation();
				document.querySelectorAll('.cb-enh-stage-tile-menu.open').forEach(m => m.classList.remove('open'));
				stageToggleAudio(entry, e.shiftKey);
			}
			return;
		}
		document.querySelectorAll('.cb-enh-stage-tile-menu.open').forEach(m => m.classList.remove('open'));
		if(gStageOpen && e.target.closest('#cb-enh-stage-overlay') && !e.target.closest('.cb-enh-stage-tile, #cb-enh-stage-toolbar, #cb-enh-stage-lag-banner')) {
			stageClose();
		}
	}, true);

	document.getElementById('cb-enh-stage-group')?.addEventListener('change', (e) => {
		stageSwitchGroup(e.target.value);
	});

	document.getElementById('cb-enh-stage-layout')?.addEventListener('change', (e) => {
		stageSetMode(e.target.value);
	});

	document.getElementById('cb-enh-stage-max-streams')?.addEventListener('change', (e) => {
		stageSetMaxStreams(e.target.value, true);
	});

	const stageOverlayEl = document.getElementById('cb-enh-stage-overlay');
	let gStageDragUser = null;
	let gStageDragMeta = null;
	let gStageTouchDrag = null;
	const stageHandleDropOnTarget = (dragUser, targetEl) => {
		if(!dragUser || !targetEl) {
			return;
		}
		const targetTile = targetEl.closest('.cb-enh-stage-tile');
		const mainWrap = targetEl.closest('#cb-enh-stage-main-wrap');
		let targetUser = targetTile?.dataset?.username || null;
		if(!targetUser && mainWrap && gStageOrder[0]) {
			targetUser = gStageOrder[0];
		}
		if(!targetUser || targetUser === dragUser) {
			return;
		}
		if(targetUser === gStageOrder[0]) {
			stagePromoteRoom(dragUser);
			return;
		}
		const a = gStageOrder.indexOf(dragUser);
		const b = gStageOrder.indexOf(targetUser);
		if(a !== -1 && b !== -1) {
			gStageOrder[a] = targetUser;
			gStageOrder[b] = dragUser;
			stageSaveState();
			stageRender();
		}
	};

	stageOverlayEl?.addEventListener('dragstart', (e) => {
		if(e.target.closest('a, button, select, .cb-enh-stage-tile-menu')) {
			e.preventDefault();
			return;
		}
		const tile = e.target.closest('.cb-enh-stage-tile');
		if(!tile?.dataset?.username) {
			return;
		}
		gStageDragUser = tile.dataset.username;
		gStageDragMeta = {
			user: gStageDragUser,
			x: Number(e.clientX) || 0,
			y: Number(e.clientY) || 0,
			t: Date.now(),
			dropped: false
		};
		tile.classList.add('is-dragging');
		if(e.dataTransfer) {
			e.dataTransfer.effectAllowed = 'move';
			e.dataTransfer.setData('text/plain', gStageDragUser);
		}
	});

	stageOverlayEl?.addEventListener('dragover', (e) => {
		if(!gStageDragUser) {
			return;
		}
		const tile = e.target.closest('.cb-enh-stage-tile');
		if(tile && tile.dataset.username !== gStageDragUser) {
			e.preventDefault();
			stageOverlayEl.querySelectorAll('.cb-enh-stage-tile.is-drop-target').forEach(el => {
				if(el !== tile) el.classList.remove('is-drop-target');
			});
			tile.classList.add('is-drop-target');
		}
	});

	stageOverlayEl?.addEventListener('dragleave', (e) => {
		const tile = e.target.closest('.cb-enh-stage-tile');
		if(tile && !tile.contains(e.relatedTarget)) {
			tile.classList.remove('is-drop-target');
		}
	});

	stageOverlayEl?.addEventListener('drop', (e) => {
		if(!gStageDragUser) {
			return;
		}
		e.preventDefault();
		const dragUser = gStageDragUser;
		gStageDragUser = null;
		if(gStageDragMeta && gStageDragMeta.user === dragUser) {
			gStageDragMeta.dropped = true;
		}
		stageOverlayEl.querySelectorAll('.cb-enh-stage-tile.is-dragging, .cb-enh-stage-tile.is-drop-target').forEach(el => {
			el.classList.remove('is-dragging', 'is-drop-target');
		});
		stageHandleDropOnTarget(dragUser, e.target);
	});

	stageOverlayEl?.addEventListener('dragend', (e) => {
		const meta = gStageDragMeta;
		gStageDragUser = null;
		gStageDragMeta = null;
		stageOverlayEl.querySelectorAll('.cb-enh-stage-tile.is-dragging, .cb-enh-stage-tile.is-drop-target').forEach(el => {
			el.classList.remove('is-dragging', 'is-drop-target');
		});
		if(meta && !meta.dropped && gStageOpen && !gDiscoverOpen && !gTheaterOpen) {
			const hasCoords = Boolean(e.clientX || e.clientY);
			const dist = hasCoords ? Math.hypot(e.clientX - meta.x, e.clientY - meta.y) : 0;
			const elapsed = Date.now() - meta.t;
			if((hasCoords && dist < 24) || elapsed < 450) {
				const entry = gStageStreams.get(meta.user);
				if(entry) {
					stageToggleAudio(entry, !e.shiftKey);
				}
			}
		}
	});

	stageOverlayEl?.addEventListener('touchstart', (e) => {
		if(e.touches.length !== 1 || e.target.closest('a, button, select, .cb-enh-stage-tile-menu')) {
			return;
		}
		const tile = e.target.closest('.cb-enh-stage-tile');
		if(!tile?.dataset?.username) {
			return;
		}
		const t = e.touches[0];
		gStageTouchDrag = { user: tile.dataset.username, startX: t.clientX, startY: t.clientY, active: false, tile };
	}, { passive: true });

	stageOverlayEl?.addEventListener('touchmove', (e) => {
		if(!gStageTouchDrag || e.touches.length !== 1) {
			return;
		}
		const t = e.touches[0];
		const dx = t.clientX - gStageTouchDrag.startX;
		const dy = t.clientY - gStageTouchDrag.startY;
		if(!gStageTouchDrag.active && (dx * dx + dy * dy) > 900) {
			gStageTouchDrag.active = true;
			gStageTouchDrag.tile.classList.add('is-dragging');
		}
		if(gStageTouchDrag.active) {
			const under = document.elementFromPoint(t.clientX, t.clientY)?.closest('.cb-enh-stage-tile');
			stageOverlayEl.querySelectorAll('.cb-enh-stage-tile.is-drop-target').forEach(el => {
				if(el !== under) el.classList.remove('is-drop-target');
			});
			if(under && under.dataset.username !== gStageTouchDrag.user) {
				under.classList.add('is-drop-target');
			}
		}
	}, { passive: true });

	stageOverlayEl?.addEventListener('touchend', (e) => {
		if(!gStageTouchDrag) {
			return;
		}
		const drag = gStageTouchDrag;
		gStageTouchDrag = null;
		stageOverlayEl.querySelectorAll('.cb-enh-stage-tile.is-dragging, .cb-enh-stage-tile.is-drop-target').forEach(el => {
			el.classList.remove('is-dragging', 'is-drop-target');
		});
		if(drag.active && e.changedTouches.length > 0) {
			const t = e.changedTouches[0];
			const under = document.elementFromPoint(t.clientX, t.clientY);
			if(under) {
				stageHandleDropOnTarget(drag.user, under);
			}
		}
	}, { passive: true });

	document.getElementById('cb-enh-stage-overlay')?.addEventListener('contextmenu', (e) => {
		if(e.target.closest('a')) {
			return;
		}
		e.preventDefault();
		stageClose();
	});

	document.addEventListener('keydown', (e) => {
		if(e.key === 'Escape' && gStageOpen && !gDiscoverOpen && !gTheaterOpen) {
			stageClose();
		}
	});

	document.addEventListener('fullscreenchange', () => {
		const btnFs = document.getElementById('cb-enh-stage-fullscreen');
		const overlay = document.getElementById('cb-enh-stage-overlay');
		if(btnFs && overlay) {
			btnFs.textContent = document.fullscreenElement === overlay ? 'Exit FS' : 'Fullscreen';
		}
	});

	window.addEventListener('popstate', () => {
		if(gStageOpen && !gDiscoverOpen && !(history.state && history.state.cbEnhStage)) {
			stageClose(true);
		}
	});
}

// === Advanced Discover Page ===
const DISCOVER_OPEN_KEY = 'cb-enh-discover-open';
const DISCOVER_FILTERS_KEY = 'cb-enh-discover-filters';
const DISCOVER_PRESETS_KEY = 'cb-enh-discover-presets';
const DISCOVER_LIVE_MODE_KEY = 'cb-enh-discover-live-mode';
const DISCOVER_SIZE_KEY = 'cb-enh-discover-size';
const DISCOVER_SIDE_PREVIEW_KEY = 'cb_enh_discover_side_preview';
const DISCOVER_SIDE_MUTED_KEY = 'cb-enh-discover-side-muted';
const DISCOVER_TAG_MODE_KEY = 'cb-enh-discover-tag-mode';
const DISCOVER_ADV_OPEN_KEY = 'cb-enh-discover-adv-open';
const DISCOVER_CHARTS_OPEN_KEY = 'cb-radar-charts-open';
let gDiscoverChartsOpen = localStorage.getItem(DISCOVER_CHARTS_OPEN_KEY) === '1';
const DISCOVER_MAX_LIVE_PREVIEWS = 12;
function discoverGetMaxAutoPreviews() {
	const isMobile = /Android|iPhone|iPad|Mobile|Tablet/i.test(navigator.userAgent || '') || window.innerWidth <= 900;
	if(gDiscoverSidePreview) {
		return isMobile ? 4 : 10;
	}
	return isMobile ? 6 : DISCOVER_MAX_LIVE_PREVIEWS;
}
let gDiscoverOpen = false;
let gDiscoverRooms = [];
let gDiscoverFiltered = [];
let gDiscoverRenderLimit = 150;
let gDiscoverFetching = false;
let gDiscoverTagClickMode = localStorage.getItem(DISCOVER_TAG_MODE_KEY) === 'exc' ? 'exc' : 'inc';
let gDiscoverHasHistoryState = false;
let gDiscoverLiveMode = localStorage.getItem(DISCOVER_LIVE_MODE_KEY) || 'auto';
if(!['hover', 'auto', 'off'].includes(gDiscoverLiveMode)) {
	gDiscoverLiveMode = 'auto';
}
let gDiscoverCardSize = localStorage.getItem(DISCOVER_SIZE_KEY) || 'm';
if(!['s', 'm', 'l', 'xl', 'page'].includes(gDiscoverCardSize)) {
	gDiscoverCardSize = 'm';
}
const DISCOVER_HLS_CACHE_TTL_MS = 90000;
let gDiscoverSidePreview = localStorage.getItem(DISCOVER_SIDE_PREVIEW_KEY) === '1';
const gDiscoverHlsCache = new Map();
const gDiscoverPrewarmInFlight = new Set();
const gDiscoverBigPreview = {
	mode: null,
	username: null,
	room: null,
	hls: null,
	req: null,
	hoverTimer: null,
	hideTimer: null,
	sideMuted: localStorage.getItem(DISCOVER_SIDE_MUTED_KEY) !== '0'
};
const gDiscoverPreviews = new Map();
const gDiscoverDismissed = new Set();
const gDiscoverQualityCache = new Map();
let gDiscoverQualityProbeId = 0;
let gDiscoverQualityProbing = false;
let gDiscoverQualityProbeDone = 0;
let gDiscoverQualityProbeTotal = 0;
let gDiscoverScrollTimer = null;
let gDiscoverHoverTimer = null;

function discoverDefaultFilters() {
	return {
		q: '',
		genders: ['f', 'm', 'c', 't'],
		hdOnly: false,
		newOnly: false,
		publicOnly: true,
		hideInStage: false,
		sort: 'viewers_desc',
		fetchTarget: 180,
		includeTags: '',
		tagMode: 'all',
		excludeTags: '',
		minViewers: '',
		maxViewers: '',
		minAge: '',
		maxAge: '',
		ageRanges: '',
		country: '',
		qualities: '',
		minOnlineMins: ''
	};
}

let gDiscoverFilters = discoverDefaultFilters();

function discoverLoadFilters() {
	try {
		const raw = localStorage.getItem(DISCOVER_FILTERS_KEY);
		if(raw) {
			const parsed = JSON.parse(raw);
			if(parsed && typeof parsed === 'object') {
				gDiscoverFilters = Object.assign(discoverDefaultFilters(), parsed);
			}
		}
	}
	catch(_e) {}
}

function discoverSaveFilters() {
	try {
		localStorage.setItem(DISCOVER_FILTERS_KEY, JSON.stringify(gDiscoverFilters));
	}
	catch(_e) {}
}

function discoverGetPresets() {
	try {
		const raw = localStorage.getItem(DISCOVER_PRESETS_KEY);
		const parsed = raw ? JSON.parse(raw) : {};
		return (parsed && typeof parsed === 'object') ? parsed : {};
	}
	catch(_e) {
		return {};
	}
}

function discoverSavePresets(presets) {
	try {
		localStorage.setItem(DISCOVER_PRESETS_KEY, JSON.stringify(presets));
	}
	catch(_e) {}
}

function discoverNormalizeRoom(raw) {
	if(!raw || !raw.username) {
		return null;
	}
	const subject = String(raw.room_subject || raw.subject || '');
	const tagsSet = new Set();
	if(Array.isArray(raw.tags)) {
		raw.tags.forEach(t => {
			if(t) {
				tagsSet.add(String(t).toLowerCase().replace(/^#/, ''));
			}
		});
	}
	const hashMatches = subject.match(/#([a-zA-Z0-9_]+)/g);
	if(hashMatches) {
		hashMatches.forEach(m => tagsSet.add(m.slice(1).toLowerCase()));
	}
	const ageVal = parseInt(raw.display_age ?? raw.age, 10);
	const secVal = parseInt(raw.seconds_online, 10);
	let thumb = String(raw.img || raw.image_url || raw.image_url_360x270 || raw.thumb_url || '').trim();
	if(thumb.startsWith('//')) {
		thumb = 'https:' + thumb;
	}
	else if(thumb.startsWith('/')) {
		thumb = location.origin + thumb;
	}
	if(!thumb) {
		thumb = 'https://jpeg.live.mmcdn.com/stream?room=' + encodeURIComponent(raw.username);
	}
	const roomObj = {
		username: String(raw.username),
		gender: String(raw.gender || 'f').toLowerCase(),
		age: Number.isInteger(ageVal) && ageVal >= 18 && ageVal < 120 ? ageVal : null,
		numUsers: parseInt(raw.num_users, 10) || 0,
		isHd: Boolean(raw.is_hd),
		isExtreme: false,
		maxHeight: 0,
		maxFps: 0,
		maxBitrate: 0,
		qualityLabel: '',
		qualityProbed: false,
		isNew: Boolean(raw.is_new),
		country: String(raw.country || '').toUpperCase(),
		location: String(raw.location || '').trim(),
		languages: String(raw.spoken_languages || raw.languages || ''),
		subject,
		tags: Array.from(tagsSet),
		showType: String(raw.current_show || 'public').toLowerCase(),
		secondsOnline: Number.isInteger(secVal) ? secVal : 0,
		thumb
	};
	const cachedQ = gDiscoverQualityCache.get(roomObj.username);
	if(cachedQ && (Date.now() - cachedQ.ts) < 300000) {
		discoverApplyQualityToRoom(roomObj, cachedQ);
	}
	return roomObj;
}

function discoverBuildQualityInfo(maxHeight, maxFps, maxBitrate) {
	const h = maxHeight || 0;
	const fps = Math.round(maxFps || 0);
	const br = maxBitrate || 0;
	const isHd = h >= 720;
	const isExtreme = h >= 1080 || (h >= 720 && fps >= 55) || br >= 4500000;
	let label = '';
	if(h > 0) {
		label = h + 'p' + (fps >= 50 ? fps : '');
	}
	return { maxHeight: h, maxFps: fps, maxBitrate: br, label, isHd, isExtreme, ts: Date.now() };
}

function discoverApplyQualityToRoom(room, info) {
	if(!room || !info) {
		return;
	}
	room.maxHeight = info.maxHeight;
	room.maxFps = info.maxFps;
	room.maxBitrate = info.maxBitrate;
	room.qualityLabel = info.label;
	room.isHd = info.isHd || room.isHd;
	room.isExtreme = info.isExtreme;
	room.qualityProbed = true;
}

function discoverRecordQualityFromLevels(username, levels) {
	if(!username || !Array.isArray(levels) || levels.length === 0) {
		return;
	}
	let maxH = 0;
	let maxFps = 0;
	let maxBr = 0;
	levels.forEach(lv => {
		const h = lv.height || 0;
		const fps = lv.frameRate || 0;
		const br = lv.bitrate || 0;
		if(h > maxH || (h === maxH && fps > maxFps) || (h === maxH && fps === maxFps && br > maxBr)) {
			maxH = h;
			maxFps = fps;
			maxBr = br;
		}
	});
	if(maxH <= 0 && maxBr <= 0) {
		return;
	}
	const info = discoverBuildQualityInfo(maxH, maxFps, maxBr);
	gDiscoverQualityCache.set(username, info);
	const room = gDiscoverRooms.find(r => r.username === username);
	if(room) {
		discoverApplyQualityToRoom(room, info);
	}
}

function discoverParseM3U8Quality(text) {
	if(!text || typeof text !== 'string') {
		return null;
	}
	let maxH = 0;
	let maxFps = 0;
	let maxBr = 0;
	const lines = text.split(/\r?\n/);
	for(const line of lines) {
		if(!line.startsWith('#EXT-X-STREAM-INF:')) {
			continue;
		}
		const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
		const fpsMatch = line.match(/FRAME-RATE=([\d.]+)/i);
		const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
		const h = resMatch ? parseInt(resMatch[1], 10) : 0;
		const fps = fpsMatch ? parseFloat(fpsMatch[1]) : 0;
		const br = bwMatch ? parseInt(bwMatch[1], 10) : 0;
		if(h > maxH || (h === maxH && fps > maxFps) || (h === maxH && fps === maxFps && br > maxBr)) {
			maxH = h;
			maxFps = fps;
			maxBr = br;
		}
	}
	if(maxH <= 0 && maxBr <= 0) {
		return null;
	}
	return discoverBuildQualityInfo(maxH, maxFps, maxBr);
}

function discoverProbeRoomQuality(room) {
	return new Promise((resolve) => {
		if(!room || !room.username) {
			resolve();
			return;
		}
		const cachedQ = gDiscoverQualityCache.get(room.username);
		if(cachedQ && (Date.now() - cachedQ.ts) < 300000) {
			discoverApplyQualityToRoom(room, cachedQ);
			resolve();
			return;
		}
		const fetchM3U8 = (hlsUrl) => {
			if(!hlsUrl) {
				room.qualityProbed = true;
				resolve();
				return;
			}
			xmlhttpRequest_tryNative({
				method: 'GET',
				url: cutPlaylistUrl(hlsUrl),
				timeout: 10000,
				onload: (res) => {
					const info = discoverParseM3U8Quality(res.responseText);
					if(info) {
						gDiscoverQualityCache.set(room.username, info);
						discoverApplyQualityToRoom(room, info);
					}
					else {
						room.qualityProbed = true;
					}
					resolve();
				},
				onerror: () => {
					room.qualityProbed = true;
					resolve();
				}
			});
		};
		const cachedHls = discoverGetCachedHls(room.username);
		if(cachedHls && cachedHls.hls_source) {
			fetchM3U8(cachedHls.hls_source);
			return;
		}
		xmlhttpRequest_tryNative({
			method: 'GET',
			url: '/api/chatvideocontext/' + room.username + '/',
			timeout: 12000,
			onload: (res) => {
				try {
					const data = JSON.parse(res.responseText);
					if(data && data.hls_source && data.room_status === 'public') {
						gDiscoverHlsCache.set(room.username, {
							room_status: data.room_status,
							hls_source: data.hls_source,
							ts: Date.now()
						});
						fetchM3U8(data.hls_source);
						return;
					}
				}
				catch(_e) {}
				room.qualityProbed = true;
				resolve();
			},
			onerror: () => {
				room.qualityProbed = true;
				resolve();
			}
		});
	});
}

async function discoverEnsureQualityProbe() {
	const needsQuality = gDiscoverFilters.hdOnly || gDiscoverFilters.sort === 'quality_desc';
	if(!needsQuality || !gDiscoverOpen || gDiscoverQualityProbing || gDiscoverRooms.length === 0) {
		return;
	}
	const f = gDiscoverFilters;
	const activeGenders = f.genders.length > 0 ? f.genders : ['f', 'm', 'c', 't'];
	const qTokens = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
	const matchesBase = (r) => {
		if(gDiscoverDismissed.has(r.username) || !activeGenders.includes(r.gender)) {
			return false;
		}
		if(f.publicOnly && r.showType !== 'public') {
			return false;
		}
		if(f.newOnly && !r.isNew) {
			return false;
		}
		if(qTokens.length > 0) {
			const hay = (r.username + ' ' + r.subject + ' ' + r.tags.join(' ') + ' ' + r.country).toLowerCase();
			if(qTokens.some(t => !t.startsWith('-') && !t.includes('|') && !hay.includes(t))) {
				return false;
			}
		}
		return true;
	};
	const pending = gDiscoverRooms
		.filter(r => !r.qualityProbed && (!f.publicOnly || r.showType === 'public'))
		.sort((a, b) => (matchesBase(b) ? 1 : 0) - (matchesBase(a) ? 1 : 0));
	if(pending.length === 0) {
		return;
	}
	const runId = ++gDiscoverQualityProbeId;
	gDiscoverQualityProbing = true;
	gDiscoverQualityProbeDone = 0;
	gDiscoverQualityProbeTotal = pending.length;
	let cursor = 0;
	let lastRenderDone = 0;
	const worker = async () => {
		while(cursor < pending.length && gDiscoverOpen && runId === gDiscoverQualityProbeId) {
			const idx = cursor++;
			await discoverProbeRoomQuality(pending[idx]);
			gDiscoverQualityProbeDone++;
			if((gDiscoverQualityProbeDone - lastRenderDone) >= 15) {
				lastRenderDone = gDiscoverQualityProbeDone;
				if(gDiscoverOpen && runId === gDiscoverQualityProbeId) {
					discoverApplyFilters(true);
				}
			}
		}
	};
	const workers = Array.from({ length: Math.min(6, pending.length) }, worker);
	await Promise.all(workers);
	if(runId === gDiscoverQualityProbeId) {
		gDiscoverQualityProbing = false;
		if(gDiscoverOpen) {
			discoverApplyFilters(true);
		}
	}
}

function discoverRequestJSON(url) {
	return new Promise((resolve, reject) => {
		xmlhttpRequest_tryNative({
			method: 'GET',
			url,
			headers: { 'Accept': 'application/json' },
			timeout: 15000,
			onload: (res) => {
				if(res.status && (res.status < 200 || res.status >= 300)) {
					reject(new Error('HTTP ' + res.status));
					return;
				}
				try {
					resolve(JSON.parse(res.responseText));
				}
				catch(err) {
					reject(err);
				}
			},
			onerror: () => reject(new Error('Network error')),
			ontimeout: () => reject(new Error('Timeout'))
		});
	});
}

function discoverScrapeDOMFallback(map) {
	document.querySelectorAll('.RoomCard, .roomCard').forEach(card => {
		const uname = card.querySelector('a[data-room]')?.getAttribute('data-room');
		if(!uname || map.has(uname)) {
			return;
		}
		const subj = card.querySelector('.subject, [data-testid="room-card-subject"]')?.textContent?.trim() || '';
		const thumb = card.querySelector('img.RoomCardThumbnail__image, img.room_thumbnail')?.getAttribute('src') || ('https://thumb.live.mmcdn.com/riw/' + uname + '.jpg');
		const ageText = card.querySelector('.age')?.textContent?.trim() || '';
		const genderClass = card.querySelector('[class*="gender"]')?.className || '';
		let gender = 'f';
		if(/\bgender_m\b|male/i.test(genderClass)) {
			gender = 'm';
		}
		else if(/\bgender_c\b|couple/i.test(genderClass)) {
			gender = 'c';
		}
		else if(/\bgender_t\b|trans/i.test(genderClass)) {
			gender = 't';
		}
		const norm = discoverNormalizeRoom({
			username: uname,
			gender,
			age: parseInt(ageText, 10) || null,
			num_users: 0,
			is_hd: Boolean(card.querySelector('.thumbnail_label_hd, [class*="hd"]')),
			is_new: Boolean(card.querySelector('.thumbnail_label_new')),
			room_subject: subj,
			img: thumb,
			current_show: 'public'
		});
		if(norm) {
			map.set(norm.username, norm);
		}
	});
}

async function discoverFetchRooms() {
	if(gDiscoverFetching) {
		return;
	}
	gDiscoverFetching = true;
	const statusEl = document.getElementById('cb-enh-disc-status');
	const target = parseInt(gDiscoverFilters.fetchTarget, 10) || 180;
	if(statusEl) {
		statusEl.textContent = 'Fetching live rooms (target ' + target + ')...';
	}
	const map = new Map();
	const domThumbs = new Map();
	document.querySelectorAll('.RoomCard, .roomCard').forEach(card => {
		const uname = card.querySelector('a[data-room]')?.getAttribute('data-room');
		const src = card.querySelector('img.RoomCardThumbnail__image, img.room_thumbnail, img')?.getAttribute('src');
		if(uname && src && !src.startsWith('data:')) {
			domThumbs.set(uname, src.startsWith('//') ? ('https:' + src) : src);
		}
	});
	let firstRendered = false;
	const pushBatch = (list) => {
		list.forEach(item => {
			const norm = discoverNormalizeRoom(item);
			if(norm && !map.has(norm.username)) {
				if(domThumbs.has(norm.username)) {
					norm.thumb = domThumbs.get(norm.username);
				}
				map.set(norm.username, norm);
			}
		});
		if(!firstRendered && map.size > 0) {
			firstRendered = true;
			gDiscoverRooms = Array.from(map.values());
			gDiscoverRenderLimit = 150;
			discoverApplyFilters();
		}
	};

	// 1. Primary: Chaturbate internal SPA room-list API (batches of 90)
	try {
		let offset = 0;
		const pageSize = 90;
		while(map.size < target) {
			const data = await discoverRequestJSON('/api/ts/roomlist/room-list/?offset=' + offset + '&limit=' + pageSize);
			const list = Array.isArray(data?.rooms) ? data.rooms : (Array.isArray(data?.results) ? data.results : []);
			if(list.length === 0) {
				break;
			}
			pushBatch(list);
			offset += list.length;
			if(statusEl) {
				statusEl.textContent = 'Loaded ' + map.size + ' rooms...';
			}
			if(list.length < pageSize) {
				break;
			}
		}
	}
	catch(_err) {}

	// 2. Fallback: Public affiliates online rooms JSON API (if primary returned 0)
	if(map.size === 0) {
		try {
			let offset = 0;
			const pageSize = Math.min(target, 250);
			while(map.size < target) {
				const data = await discoverRequestJSON('/api/public/affiliates/onlinerooms/?wm=9bmhN&client_ip=request_ip&format=json&limit=' + pageSize + '&offset=' + offset);
				const list = Array.isArray(data?.results) ? data.results : [];
				if(list.length === 0) {
					break;
				}
				pushBatch(list);
				offset += list.length;
				if(statusEl) {
					statusEl.textContent = 'Loaded ' + map.size + ' rooms...';
				}
				if(list.length < pageSize) {
					break;
				}
			}
		}
		catch(_err2) {}
	}

	// 3. Final fallback: Scrape visible room cards from current page DOM
	if(map.size === 0) {
		discoverScrapeDOMFallback(map);
	}

	gDiscoverRooms = Array.from(map.values());
	gDiscoverFetching = false;
	gDiscoverRenderLimit = 150;
	discoverApplyFilters();
}

function discoverEnsureStylesAndDOM() {
	if(document.getElementById('cb-enh-disc-overlay')) {
		return;
	}
	addStyle(`
		#cb-enh-discover-pill {
			position: fixed; right: 168px; bottom: 16px; z-index: 99990;
			background: rgba(15, 23, 42, 0.92); color: #f8fafc;
			border: 1px solid #10b981; border-radius: 999px;
			padding: 8px 14px; font-size: 13px; font-weight: 600;
			cursor: pointer; display: flex; align-items: center; gap: 6px;
			box-shadow: 0 6px 20px rgba(0,0,0,0.45); user-select: none;
			backdrop-filter: blur(6px);
		}
		#cb-enh-discover-pill:hover { background: rgba(30, 41, 59, 0.98); }
		html.cb-enh-disc-lock, body.cb-enh-disc-lock { overflow: hidden !important; }
		#cb-enh-disc-overlay {
			display: none; position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 99996;
			background: rgba(7, 10, 16, 0.95); backdrop-filter: blur(8px);
			flex-direction: column; padding: 12px; box-sizing: border-box; gap: 8px;
			overflow: hidden; overscroll-behavior: contain;
			color: #f1f5f9; font-family: system-ui, -apple-system, sans-serif;
		}
		#cb-enh-disc-overlay.open { display: flex; }
		#cb-enh-disc-overlay.side-preview-open .cb-enh-disc-zoom-btn { display: none; }
		.cb-enh-disc-bar {
			display: flex; flex-wrap: wrap; align-items: center; gap: 8px; flex: 0 0 auto;
			padding: 10px 12px; background: rgba(15, 23, 42, 0.95);
			border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 8px;
		}
		.cb-enh-disc-input {
			background: #0f172a; color: #f8fafc; border: 1px solid #334155;
			border-radius: 6px; padding: 6px 10px; font-size: 13px; outline: none;
		}
		.cb-enh-disc-input:focus { border-color: #3b82f6; }
		#cb-enh-disc-q { flex: 1 1 240px; min-width: 180px; }
		.cb-enh-disc-btn {
			background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
			border-radius: 6px; padding: 6px 10px; font-size: 12px; font-weight: 600;
			cursor: pointer; white-space: nowrap;
		}
		.cb-enh-disc-btn:hover { background: #334155; }
		.cb-enh-disc-btn.active { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-btn.emerald { background: #059669; border-color: #34d399; color: #fff; }
		.cb-enh-disc-btn.emerald:hover { background: #047857; }
		.cb-enh-disc-btn.stage-link { background: #1d4ed8; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-btn.stage-link:hover { background: #1e40af; }
		.cb-enh-disc-btn.exit-btn { background: #991b1b; border-color: #f87171; color: #fff; margin-left: auto; }
		.cb-enh-disc-btn.exit-btn:hover { background: #b91c1c; }
		#cb-enh-disc-adv {
			display: none; flex-wrap: wrap; gap: 10px; padding: 10px 12px; flex: 0 0 auto;
			background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(148, 163, 184, 0.25);
			border-radius: 8px; font-size: 12px; max-height: 36vh; overflow-y: auto;
		}
		#cb-enh-disc-adv.open { display: flex; }
		.cb-enh-disc-field { display: flex; flex-direction: column; gap: 4px; min-width: 130px; flex: 1 1 150px; }
		.cb-enh-disc-field label { color: #94a3b8; font-weight: 600; font-size: 11px; }
		.cb-enh-disc-chips {
			display: flex; flex-wrap: wrap; gap: 4px; align-items: center;
			min-height: 28px; padding: 4px 6px; background: #0f172a;
			border: 1px solid #334155; border-radius: 6px;
		}
		.cb-enh-disc-chip {
			display: inline-flex; align-items: center; gap: 4px;
			border-radius: 999px; padding: 2px 8px; font-size: 11px; font-weight: 600;
			cursor: pointer; border: 1px solid transparent;
		}
		.cb-enh-disc-chip.inc { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-chip.exc { background: #991b1b; border-color: #f87171; color: #fee2e2; }
		.cb-enh-disc-chip:hover { opacity: 0.85; }
		.cb-enh-disc-meta {
			display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
			gap: 8px; font-size: 12px; color: #94a3b8; padding: 0 4px; flex: 0 0 auto;
		}
		#cb-enh-disc-grid {
			flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: grid;
			grid-template-columns: repeat(auto-fill, minmax(235px, 1fr));
			grid-auto-rows: max-content;
			gap: 10px; align-content: start; padding-right: 4px;
		}
		#cb-enh-disc-overlay[data-size="s"] #cb-enh-disc-grid {
			grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap: 8px;
		}
		#cb-enh-disc-overlay[data-size="l"] #cb-enh-disc-grid {
			grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px;
		}
		#cb-enh-disc-overlay[data-size="xl"] #cb-enh-disc-grid {
			grid-template-columns: repeat(auto-fill, minmax(460px, 1fr)); gap: 14px;
		}
		#cb-enh-disc-overlay[data-size="page"] #cb-enh-disc-grid {
			grid-template-columns: 1fr; gap: 16px;
		}
		#cb-enh-disc-overlay[data-size="page"] .cb-enh-disc-card {
			max-width: 1120px; width: 100%; margin: 0 auto;
		}
		.cb-enh-disc-card {
			background: #0f172a; border: 1px solid #1e293b; border-radius: 8px;
			overflow: hidden; display: flex; flex-direction: column; min-height: 250px;
		}
		.cb-enh-disc-card:hover { border-color: #3b82f6; }
		.cb-enh-disc-card.is-live { border-color: #60a5fa; }
		.cb-enh-disc-card.is-unmuted { border-color: #22c55e !important; box-shadow: 0 0 0 1px rgba(34, 197, 94, 0.45); }
		.cb-enh-disc-thumb-wrap {
			position: relative; width: 100%; height: 155px !important; min-height: 155px !important;
			flex: 0 0 auto; background: #020617; overflow: hidden;
		}
		#cb-enh-disc-overlay[data-size="s"] .cb-enh-disc-thumb-wrap { height: 125px !important; min-height: 125px !important; }
		#cb-enh-disc-overlay[data-size="l"] .cb-enh-disc-thumb-wrap { height: 210px !important; min-height: 210px !important; }
		#cb-enh-disc-overlay[data-size="xl"] .cb-enh-disc-thumb-wrap { height: 290px !important; min-height: 290px !important; }
		#cb-enh-disc-overlay[data-size="page"] .cb-enh-disc-thumb-wrap {
			height: auto !important; min-height: 360px !important; max-height: 68vh !important; aspect-ratio: 16 / 9;
		}
		.cb-enh-disc-thumb-wrap img {
			width: 100% !important; height: 100% !important; object-fit: cover !important;
			display: block !important; opacity: 1 !important; visibility: visible !important;
			position: static !important;
		}
		.cb-enh-disc-thumb-wrap video {
			position: absolute; inset: 0; width: 100% !important; height: 100% !important;
			object-fit: cover; z-index: 1; background: transparent; pointer-events: none;
			opacity: 0; transition: opacity 0.18s ease;
		}
		.cb-enh-disc-thumb-wrap video.is-playing { opacity: 1; }
		.cb-enh-disc-badges {
			position: absolute; top: 6px; left: 6px; display: flex; gap: 4px; font-size: 10px; font-weight: 700; z-index: 2;
		}
		.cb-enh-disc-thumb-controls {
			display: flex; align-items: center; gap: 6px; margin-top: auto; padding-top: 2px;
		}
		.cb-enh-disc-icon-btn {
			flex: 1 1 0; display: inline-flex; align-items: center; justify-content: center;
			background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
			border-radius: 5px; padding: 5px 8px; font-size: 14px; font-weight: 700; line-height: 1.2;
			cursor: pointer; min-width: 0;
		}
		.cb-enh-disc-icon-btn:hover { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-icon-btn.active { background: #1d4ed8; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-mute-btn { display: inline-flex; align-items: center; justify-content: center; }
		.cb-enh-disc-card.is-unmuted .cb-enh-disc-mute-btn {
			background: rgba(34, 197, 94, 0.88); border-color: #4ade80; color: #052e16;
		}
		.cb-enh-disc-live-status {
			position: absolute; bottom: 6px; left: 6px; z-index: 2; font-size: 10px; font-weight: 700;
			background: rgba(15, 23, 42, 0.82); color: #93c5fd; padding: 2px 6px; border-radius: 4px;
			display: none; pointer-events: none;
		}
		.cb-enh-disc-live-status.show { display: block; }
		.cb-enh-disc-badge {
			padding: 2px 5px; border-radius: 4px; background: rgba(0,0,0,0.75); color: #fff;
		}
		.cb-enh-disc-badge.hd { background: #2563eb; }
		.cb-enh-disc-badge.extreme { background: linear-gradient(135deg, #d97706, #9333ea); color: #fff; }
		.cb-enh-disc-badge.new { background: #10b981; }
		.cb-enh-disc-badge.watched { background: rgba(124, 58, 237, 0.9); color: #f5f3ff; }
		.cb-enh-disc-reason {
			font-size: 11px; font-weight: 600; color: #c4b5fd; background: rgba(109, 40, 217, 0.16);
			border: 1px solid rgba(139, 92, 246, 0.3); border-radius: 5px; padding: 2px 6px;
			white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
		}
		.cb-enh-disc-viewers {
			position: absolute; bottom: 6px; right: 6px; font-size: 11px; font-weight: 700; z-index: 2;
			background: rgba(0,0,0,0.78); color: #f8fafc; padding: 2px 6px; border-radius: 4px;
		}
		.cb-enh-disc-card-body { padding: 8px; display: flex; flex-direction: column; gap: 6px; flex: 1 1 auto; }
		.cb-enh-disc-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
		.cb-enh-disc-user { color: #60a5fa; font-weight: 700; font-size: 13px; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
		.cb-enh-disc-user:hover { text-decoration: underline; }
		.cb-enh-disc-info { font-size: 11px; color: #94a3b8; white-space: nowrap; }
		.cb-enh-disc-subj {
			font-size: 11px; color: #cbd5e1; line-height: 1.35;
			display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
		}
		.cb-enh-disc-tags { display: flex; flex-wrap: wrap; gap: 4px; }
		.cb-enh-disc-tag {
			font-size: 10px; background: #1e293b; color: #93c5fd; padding: 2px 5px;
			border-radius: 4px; cursor: pointer;
		}
		.cb-enh-disc-tag:hover { background: #2563eb; color: #fff; }
		.cb-enh-disc-actions { display: flex; gap: 6px; padding-top: 0; }
		.cb-enh-disc-actions button, .cb-enh-disc-actions a {
			flex: 1 1 0; text-align: center; text-decoration: none;
			padding: 5px 6px; font-size: 11px; font-weight: 600; border-radius: 5px;
			cursor: pointer; border: 1px solid #334155; background: #1e293b; color: #e2e8f0;
		}
		.cb-enh-disc-actions .add-stage.in-stage { background: #065f46; border-color: #10b981; color: #d1fae5; }
		.cb-enh-disc-actions button:hover, .cb-enh-disc-actions a:hover { background: #334155; }
		#cb-enh-disc-tagbar {
			display: none; padding: 7px 12px; gap: 8px; align-items: center;
		}
		#cb-enh-disc-tagbar.open { display: flex; }
		.cb-enh-disc-tagbar-label {
			font-size: 11px; font-weight: 700; color: #94a3b8; white-space: nowrap; user-select: none;
		}
		.cb-enh-disc-tagmode-wrap {
			display: inline-flex; gap: 3px; flex: 0 0 auto;
		}
		.cb-enh-disc-tagmode-btn {
			background: #1e293b; color: #94a3b8; border: 1px solid #334155;
			border-radius: 5px; padding: 3px 8px; font-size: 11px; font-weight: 700; cursor: pointer;
		}
		.cb-enh-disc-tagmode-btn.active-inc { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-tagmode-btn.active-exc { background: #991b1b; border-color: #f87171; color: #fee2e2; }
		#cb-enh-disc-tag-bubbles {
			display: flex; flex-wrap: wrap; gap: 5px; flex: 1 1 auto;
			max-height: 64px; overflow-y: auto; align-items: center;
		}
		.cb-enh-disc-bubble {
			background: #1e293b; color: #cbd5e1; border: 1px solid #334155;
			border-radius: 999px; padding: 3px 9px; font-size: 11px; font-weight: 600;
			cursor: pointer; white-space: nowrap; transition: background 0.12s, border-color 0.12s, color 0.12s;
		}
		.cb-enh-disc-bubble:hover { background: #334155; color: #fff; }
		.cb-enh-disc-bubble.inc { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-bubble.exc { background: #991b1b; border-color: #f87171; color: #fee2e2; text-decoration: line-through; }
		.cb-enh-disc-bubble-clear {
			background: transparent; color: #f87171; border: 1px dashed #ef4444;
			border-radius: 999px; padding: 3px 9px; font-size: 11px; font-weight: 600; cursor: pointer;
		}
		.cb-enh-disc-bubble-clear:hover { background: rgba(239, 68, 68, 0.15); }
		#cb-enh-disc-countrybar {
			display: none; padding: 7px 12px; gap: 8px; align-items: center;
		}
		#cb-enh-disc-countrybar.open { display: flex; }
		#cb-enh-disc-country-bubbles {
			display: flex; flex-wrap: wrap; gap: 5px; flex: 1 1 auto;
			max-height: 60px; overflow-y: auto; align-items: center;
		}
		#cb-enh-disc-qualbar {
			display: none; padding: 7px 12px; gap: 8px; align-items: center;
		}
		#cb-enh-disc-qualbar.open { display: flex; }
		#cb-enh-disc-qual-bubbles {
			display: flex; flex-wrap: wrap; gap: 5px; flex: 1 1 auto; align-items: center;
		}
		.cb-enh-disc-age-presets {
			display: flex; flex-wrap: wrap; gap: 4px; align-items: center;
		}
		.cb-enh-disc-age-pill {
			background: #1e293b; color: #cbd5e1; border: 1px solid #334155;
			border-radius: 6px; padding: 4px 8px; font-size: 11px; font-weight: 600; cursor: pointer;
		}
		.cb-enh-disc-age-pill:hover { background: #334155; color: #fff; }
		.cb-enh-disc-age-pill.active, .cb-enh-disc-age-pill.inc { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-disc-age-pill.exc { background: #7f1d1d; border-color: #f87171; color: #fecaca; text-decoration: line-through; }
		#cb-enh-disc-charts {
			display: none; grid-template-columns: repeat(4, minmax(200px, 1fr)); gap: 10px;
			padding: 10px 12px; background: rgba(15, 23, 42, 0.94);
			border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 8px;
			flex: 0 0 auto; max-height: 240px; overflow-y: auto;
		}
		#cb-enh-disc-charts.open { display: grid; }
		@media (max-width: 1150px) {
			#cb-enh-disc-charts { grid-template-columns: repeat(2, minmax(200px, 1fr)); }
		}
		.cb-radar-chart-card {
			background: #0b1220; border: 1px solid #1e293b; border-radius: 8px;
			padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; min-width: 0;
		}
		.cb-radar-chart-title {
			font-size: 11px; font-weight: 700; color: #94a3b8;
			display: flex; justify-content: space-between; align-items: center;
		}
		.cb-radar-chart-body {
			display: flex; align-items: center; gap: 10px; min-height: 112px;
		}
		.cb-radar-chart-legend {
			display: flex; flex-direction: column; gap: 3px; flex: 1 1 auto; min-width: 0; font-size: 11px;
		}
		.cb-radar-chart-leg-item {
			display: flex; align-items: center; gap: 5px; cursor: pointer;
			padding: 1px 4px; border-radius: 4px; color: #cbd5e1; white-space: nowrap;
			border: 1px solid transparent;
		}
		.cb-radar-chart-leg-item:hover { background: #1e293b; color: #fff; }
		.cb-radar-chart-leg-item.inc { background: rgba(37, 99, 235, 0.25); border-color: #60a5fa; color: #fff; font-weight: 700; }
		.cb-radar-chart-leg-item.exc { background: rgba(127, 29, 29, 0.35); border-color: #f87171; color: #fca5a5; text-decoration: line-through; }
		.cb-radar-chart-leg-item.dim { opacity: 0.55; }
		.cb-radar-chart-swatch {
			width: 8px; height: 8px; border-radius: 2px; flex: 0 0 auto;
		}
		.cb-radar-chart-bar-hit { cursor: pointer; transition: opacity 0.12s; }
		.cb-radar-chart-bar-hit:hover { opacity: 0.8; }
		#cb-enh-disc-workspace {
			flex: 1 1 0; min-height: 0; display: flex; gap: 12px; overflow: hidden;
		}
		#cb-enh-disc-side-pane {
			display: none; width: 42%; min-width: 360px; max-width: 680px; flex: 0 0 auto;
			background: #0b1120; border: 1px solid #1e293b; border-radius: 10px;
			flex-direction: column; overflow: hidden;
		}
		#cb-enh-disc-overlay.side-preview-open #cb-enh-disc-side-pane { display: flex; }
		#cb-enh-disc-hover-pop {
			position: fixed; z-index: 1000010; display: none; width: min(920px, 78vw); max-height: calc(100vh - 24px);
			background: #0b1120; border: 1px solid #3b82f6; border-radius: 10px;
			box-shadow: 0 20px 50px rgba(0, 0, 0, 0.8); overflow: hidden; flex-direction: column;
		}
		#cb-enh-disc-hover-pop.open { display: flex; }
		.cb-enh-disc-big-head {
			display: flex; align-items: center; justify-content: space-between; gap: 8px;
			padding: 8px 10px; background: #0f172a; border-bottom: 1px solid #1e293b; flex: 0 0 auto;
		}
		.cb-enh-disc-big-title {
			font-size: 13px; font-weight: 700; color: #60a5fa; text-decoration: none;
			overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;
		}
		.cb-enh-disc-big-title:hover { text-decoration: underline; }
		.cb-enh-disc-big-actions { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
		.cb-enh-disc-big-video-wrap {
			position: relative; background: #000; display: flex; align-items: center; justify-content: center;
			overflow: hidden;
		}
		#cb-enh-disc-side-pane .cb-enh-disc-big-video-wrap { flex: 1 1 0; min-height: 0; }
		#cb-enh-disc-hover-pop .cb-enh-disc-big-video-wrap { width: 100%; aspect-ratio: 16 / 9; flex: 1 1 auto; min-height: 0; max-height: calc(100vh - 115px); }
		.cb-enh-disc-big-video-wrap video {
			width: 100%; height: 100%; object-fit: contain; background: #000;
		}
		.cb-enh-disc-big-status {
			position: absolute; padding: 6px 12px; border-radius: 6px;
			background: rgba(15, 23, 42, 0.86); color: #cbd5e1; font-size: 12px; font-weight: 600;
			pointer-events: none;
		}
		.cb-enh-disc-big-meta {
			padding: 8px 10px; font-size: 11px; color: #94a3b8; background: #0f172a;
			border-top: 1px solid #1e293b; line-height: 1.35; flex: 0 0 auto;
			overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
		}
		.cb-enh-disc-btn.unmuted, .cb-enh-disc-icon-btn.unmuted {
			background: #065f46 !important; border-color: #22c55e !important; color: #86efac !important;
		}
		.cb-enh-disc-close-btn:hover {
			background: #991b1b !important; border-color: #f87171 !important; color: #fff !important;
		}
		@media (max-width: 960px) {
			#cb-enh-disc-workspace { flex-direction: column; }
			#cb-enh-disc-side-pane { width: 100%; min-width: 0; max-width: 100%; height: 42vh; }
		}
	`);

	document.body.insertAdjacentHTML('beforeend', `
		<div id="cb-enh-discover-pill" title="Open Advanced Discover Page">
			<span>Discover</span>
		</div>
		<div id="cb-enh-disc-overlay">
			<div class="cb-enh-disc-bar">
				<input type="text" id="cb-enh-disc-q" class="cb-enh-disc-input" placeholder="Search user, subject, #tags, country... (use -word to exclude, a|b for OR)">
				<div class="cb-enh-stage-btn-group" id="cb-enh-disc-genders">
					<button type="button" class="cb-enh-disc-btn active" data-gender="f">Women</button>
					<button type="button" class="cb-enh-disc-btn active" data-gender="m">Men</button>
					<button type="button" class="cb-enh-disc-btn active" data-gender="c">Couples</button>
					<button type="button" class="cb-enh-disc-btn active" data-gender="t">Trans</button>
				</div>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-hd">HD</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-new">New</button>
				<button type="button" class="cb-enh-disc-btn active" id="cb-enh-disc-pub">Public</button>
				<select id="cb-enh-disc-sort" class="cb-enh-disc-input" title="Sort Results">
					<option value="for_you">✨ For You (Recommended)</option>
					<option value="quality_desc">⚡ Best Quality (Res/FPS)</option>
					<option value="viewers_desc">Most Viewers</option>
					<option value="viewers_asc">Least Viewers</option>
					<option value="online_asc">Just Started</option>
					<option value="online_desc">Longest Online</option>
					<option value="age_asc">Age: Youngest</option>
					<option value="age_desc">Age: Oldest</option>
					<option value="name_asc">Username A-Z</option>
					<option value="random">Randomize</option>
				</select>
				<select id="cb-enh-disc-depth" class="cb-enh-disc-input" title="How many live rooms to fetch">
					<option value="90">Fetch 90</option>
					<option value="180">Fetch 180</option>
					<option value="360">Fetch 360</option>
					<option value="500">Fetch 500</option>
					<option value="1000">Fetch 1000</option>
				</select>
				<select id="cb-enh-disc-preset-sel" class="cb-enh-disc-input" title="Load Bookmarked Filter"></select>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-preset-save" title="Bookmark Current Filters">★ Save Filter</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-preset-del" title="Delete Selected Bookmark">Del</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-adv-toggle">Filters ▾</button>
				<button type="button" class="cb-enh-disc-btn active" id="cb-enh-disc-live-toggle" title="Cycle live preview mode: Auto (Center 2 Rows) / Hover / Off">▶ Live: Auto</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-preview-toggle" title="Split view: Grid on left + large live preview pane on right">👁 Side Preview</button>
				<select id="cb-enh-disc-size-btn" class="cb-enh-disc-input" title="Card Size">
					<option value="s">Size: S</option>
					<option value="m">Size: M</option>
					<option value="l">Size: L</option>
					<option value="xl">Size: XL</option>
					<option value="page">Size: Page</option>
				</select>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-refresh">Refresh</button>
				<button type="button" class="cb-enh-disc-btn emerald" id="cb-enh-disc-send-stage" title="Load top filtered results into active Live Stage group">Top → Stage</button>
				<button type="button" class="cb-enh-disc-btn emerald" id="cb-enh-disc-rand-stage" title="Load random filtered results into active Live Stage group">Random → Stage</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-open-stage" title="Switch to Live Stage without changing its streams">🎬 Live Stage</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-charts-toggle" title="Toggle live Pie & XY charts for filtered rooms">📈 Charts</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-stats" title="View Watch History, Time Spent per Room & Personalized Stats">📊 History</button>
				<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-settings" title="Global Settings &amp; User Guide">⚙ Settings</button>
				<button type="button" class="cb-enh-disc-btn exit-btn" id="cb-enh-disc-close" title="Exit Discover (or press Esc / Back)">✕ Exit</button>
			</div>
			<div id="cb-enh-disc-tagbar" class="cb-enh-disc-bar">
				<span class="cb-enh-disc-tagbar-label">Tags:</span>
				<div class="cb-enh-disc-tagmode-wrap" title="Choose whether clicking a tag includes or excludes it">
					<button type="button" class="cb-enh-disc-tagmode-btn active-inc" id="cb-enh-disc-mode-inc">+ Include</button>
					<button type="button" class="cb-enh-disc-tagmode-btn" id="cb-enh-disc-mode-exc">− Exclude</button>
				</div>
				<div id="cb-enh-disc-tag-bubbles"></div>
			</div>
			<div id="cb-enh-disc-countrybar" class="cb-enh-disc-bar">
				<span class="cb-enh-disc-tagbar-label">Countries:</span>
				<div id="cb-enh-disc-country-bubbles"></div>
			</div>
			<div id="cb-enh-disc-qualbar" class="cb-enh-disc-bar">
				<span class="cb-enh-disc-tagbar-label">Quality:</span>
				<div id="cb-enh-disc-qual-bubbles"></div>
			</div>
			<div id="cb-enh-disc-adv">
				<div class="cb-enh-disc-field" style="min-width:190px;">
					<label>Include Tags (click chip to remove)</label>
					<div id="cb-enh-disc-inc-chips" class="cb-enh-disc-chips"></div>
					<input type="text" id="cb-enh-disc-inc-tags" class="cb-enh-disc-input" placeholder="Type tag + Enter...">
				</div>
				<div class="cb-enh-disc-field" style="max-width:110px;">
					<label>Tag Match</label>
					<select id="cb-enh-disc-tag-mode" class="cb-enh-disc-input">
						<option value="all">Match ALL</option>
						<option value="any">Match ANY</option>
					</select>
				</div>
				<div class="cb-enh-disc-field" style="min-width:190px;">
					<label>Exclude Tags / Words (click chip to remove)</label>
					<div id="cb-enh-disc-exc-chips" class="cb-enh-disc-chips"></div>
					<input type="text" id="cb-enh-disc-exc-tags" class="cb-enh-disc-input" placeholder="Type tag + Enter...">
				</div>
				<div class="cb-enh-disc-field" style="max-width:105px;">
					<label>Min Viewers</label>
					<input type="number" id="cb-enh-disc-min-v" class="cb-enh-disc-input" min="0" placeholder="0">
				</div>
				<div class="cb-enh-disc-field" style="max-width:105px;">
					<label>Max Viewers</label>
					<input type="number" id="cb-enh-disc-max-v" class="cb-enh-disc-input" min="0" placeholder="Any">
				</div>
				<div class="cb-enh-disc-field" style="max-width:90px;">
					<label>Min Age</label>
					<input type="number" id="cb-enh-disc-min-age" class="cb-enh-disc-input" min="18" max="99" placeholder="18">
				</div>
				<div class="cb-enh-disc-field" style="max-width:90px;">
					<label>Max Age</label>
					<input type="number" id="cb-enh-disc-max-age" class="cb-enh-disc-input" min="18" max="99" placeholder="99">
				</div>
				<div class="cb-enh-disc-field" style="min-width:255px;">
					<label>Age Range (Presets or Custom)</label>
					<div id="cb-enh-disc-age-presets" class="cb-enh-disc-age-presets">
						<button type="button" class="cb-enh-disc-age-pill" data-min="" data-max="">All</button>
						<button type="button" class="cb-enh-disc-age-pill" data-min="18" data-max="21">18–21</button>
						<button type="button" class="cb-enh-disc-age-pill" data-min="22" data-max="25">22–25</button>
						<button type="button" class="cb-enh-disc-age-pill" data-min="26" data-max="30">26–30</button>
						<button type="button" class="cb-enh-disc-age-pill" data-min="31" data-max="40">31–40</button>
						<button type="button" class="cb-enh-disc-age-pill" data-min="40" data-max="">40+</button>
						<button type="button" class="cb-enh-disc-age-pill" data-custom="1">Custom</button>
					</div>
				</div>
				<div class="cb-enh-disc-field" style="max-width:140px;">
					<label>Country (e.g. US,CO or -IN)</label>
					<input type="text" id="cb-enh-disc-country" class="cb-enh-disc-input" placeholder="US, CA, GB">
				</div>
				<div class="cb-enh-disc-field" style="max-width:115px;">
					<label>Min Online (mins)</label>
					<input type="number" id="cb-enh-disc-min-online" class="cb-enh-disc-input" min="0" placeholder="0">
				</div>
				<div class="cb-enh-disc-field" style="max-width:110px; justify-content:flex-end;">
					<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-reset">Reset Filters</button>
				</div>
			</div>
			<div class="cb-enh-disc-meta">
				<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
					<span id="cb-enh-disc-status">Ready</span>
					<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-clear-all" style="display:none; padding:2px 8px; font-size:11px; color:#fca5a5; border-color:#7f1d1d;">✕ Clear Filters</button>
					<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-restore-hidden" style="display:none; padding:2px 8px; font-size:11px; color:#93c5fd; border-color:#1d4ed8;">↺ Restore 0 hidden</button>
					<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-top-btn" style="display:none; padding:2px 8px; font-size:11px;">↑ Top</button>
				</div>
				<label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
					<input type="checkbox" id="cb-enh-disc-hide-stage"> Hide rooms already in active Live Stage group
				</label>
			</div>
			<div id="cb-enh-disc-charts"></div>
			<div id="cb-enh-disc-workspace">
				<div id="cb-enh-disc-grid"></div>
				<div id="cb-enh-disc-side-pane">
					<div class="cb-enh-disc-big-head">
						<a id="cb-enh-disc-side-title" class="cb-enh-disc-big-title" href="#" target="_blank" rel="noopener">Hover a room to preview</a>
						<div class="cb-enh-disc-big-actions">
							<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-side-mute" title="Toggle preview audio">🔇</button>
							<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-side-stage">+ Stage</button>
							<button type="button" class="cb-enh-disc-btn active" id="cb-enh-disc-side-watch" title="Open full screen with chat">⛶ Watch</button>
							<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-side-close" title="Close Side Preview">✕</button>
						</div>
					</div>
					<div class="cb-enh-disc-big-video-wrap">
						<video id="cb-enh-disc-side-video" muted autoplay playsinline></video>
						<div id="cb-enh-disc-side-status" class="cb-enh-disc-big-status">Hover any card to preview</div>
					</div>
					<div id="cb-enh-disc-side-meta" class="cb-enh-disc-big-meta">Tip: Move mouse over any room card to load its live stream here.</div>
				</div>
			</div>
			<div id="cb-enh-disc-hover-pop">
				<div class="cb-enh-disc-big-head">
					<a id="cb-enh-disc-hover-title" class="cb-enh-disc-big-title" href="#" target="_blank" rel="noopener">Preview</a>
					<div class="cb-enh-disc-big-actions">
						<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-hover-mute" title="Toggle preview audio">🔇</button>
						<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-hover-stage">+ Stage</button>
						<button type="button" class="cb-enh-disc-btn active" id="cb-enh-disc-hover-watch" title="Open full screen with chat">⛶ Watch</button>
						<button type="button" class="cb-enh-disc-btn" id="cb-enh-disc-hover-close" title="Close Zoom Preview">✕</button>
					</div>
				</div>
				<div class="cb-enh-disc-big-video-wrap">
					<video id="cb-enh-disc-hover-video" muted autoplay playsinline></video>
					<div id="cb-enh-disc-hover-status" class="cb-enh-disc-big-status">Connecting...</div>
				</div>
				<div id="cb-enh-disc-hover-meta" class="cb-enh-disc-big-meta"></div>
			</div>
		</div>
	`);
}

function discoverSyncInputsFromFilters() {
	const setVal = (id, val) => {
		const el = document.getElementById(id);
		if(el) {
			el.value = val ?? '';
		}
	};
	setVal('cb-enh-disc-q', gDiscoverFilters.q);
	setVal('cb-enh-disc-sort', gDiscoverFilters.sort);
	setVal('cb-enh-disc-depth', String(gDiscoverFilters.fetchTarget));
	setVal('cb-enh-disc-inc-tags', gDiscoverFilters.includeTags);
	setVal('cb-enh-disc-tag-mode', gDiscoverFilters.tagMode);
	setVal('cb-enh-disc-exc-tags', gDiscoverFilters.excludeTags);
	setVal('cb-enh-disc-min-v', gDiscoverFilters.minViewers);
	setVal('cb-enh-disc-max-v', gDiscoverFilters.maxViewers);
	setVal('cb-enh-disc-min-age', gDiscoverFilters.minAge);
	setVal('cb-enh-disc-max-age', gDiscoverFilters.maxAge);
	setVal('cb-enh-disc-country', gDiscoverFilters.country);
	setVal('cb-enh-disc-min-online', gDiscoverFilters.minOnlineMins);

	document.querySelectorAll('#cb-enh-disc-genders button').forEach(btn => {
		btn.classList.toggle('active', gDiscoverFilters.genders.includes(btn.dataset.gender));
	});
	document.getElementById('cb-enh-disc-hd')?.classList.toggle('active', gDiscoverFilters.hdOnly);
	document.getElementById('cb-enh-disc-new')?.classList.toggle('active', gDiscoverFilters.newOnly);
	document.getElementById('cb-enh-disc-pub')?.classList.toggle('active', gDiscoverFilters.publicOnly);
	const hideStageEl = document.getElementById('cb-enh-disc-hide-stage');
	if(hideStageEl) {
		hideStageEl.checked = Boolean(gDiscoverFilters.hideInStage);
	}
	discoverRenderTagBubbles();
	discoverRenderCountryBubbles();
	discoverRenderQualityBubbles();
	discoverSyncAgePresetPills();
}

function discoverGetRoomQualityTier(r) {
	const h = r?.maxHeight || (r?.isHd ? 720 : 480);
	if(h >= 1440) return '1440p+';
	if(h >= 1080) return '1080p';
	if(h >= 720) return '720p';
	return 'SD';
}

function discoverParseQualityFilter(str) {
	const tokens = String(str || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
	const inc = [];
	const exc = [];
	tokens.forEach(tok => {
		if(tok.startsWith('-')) {
			const q = tok.slice(1).trim();
			if(q && !exc.includes(q)) exc.push(q);
		}
		else if(!inc.includes(tok)) {
			inc.push(tok);
		}
	});
	return { inc, exc };
}

function discoverRenderQualityBubbles() {
	const box = document.getElementById('cb-enh-disc-qual-bubbles');
	if(!box) {
		return;
	}
	const { inc, exc } = discoverParseQualityFilter(gDiscoverFilters.qualities);
	const incSet = new Set(inc);
	const excSet = new Set(exc);
	const counts = { '1440p+': 0, '1080p': 0, '720p': 0, 'SD': 0 };
	gDiscoverRooms.forEach(r => {
		const tier = discoverGetRoomQualityTier(r);
		if(counts[tier] !== undefined) counts[tier]++;
	});

	box.replaceChildren();
	const frag = document.createDocumentFragment();
	['1440p+', '1080p', '720p', 'SD'].forEach(q => {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'cb-enh-disc-bubble' + (incSet.has(q) ? ' inc' : (excSet.has(q) ? ' exc' : ''));
		btn.dataset.qual = q;
		btn.textContent = q + ' (' + (counts[q] || 0) + ')';
		btn.title = 'Click: include ' + q + ' | Right-click (or Shift+click): exclude ' + q;
		frag.appendChild(btn);
	});
	if(inc.length > 0 || exc.length > 0) {
		const clr = document.createElement('button');
		clr.type = 'button';
		clr.className = 'cb-enh-disc-bubble-clear';
		clr.id = 'cb-enh-disc-clear-quals';
		clr.textContent = '✕ Clear quality';
		frag.appendChild(clr);
	}
	box.appendChild(frag);
}

function discoverParseCountryFilter(str) {
	const tokens = String(str || '').split(/[\s,]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
	const inc = [];
	const exc = [];
	tokens.forEach(tok => {
		if(tok.startsWith('-')) {
			const c = tok.slice(1).trim();
			if(c && !exc.includes(c)) exc.push(c);
		}
		else if(!inc.includes(tok)) {
			inc.push(tok);
		}
	});
	return { inc, exc };
}

function discoverFormatCountryFilter(inc, exc) {
	return [...inc, ...exc.map(c => '-' + c)].join(', ');
}

function discoverRenderCountryBubbles() {
	const box = document.getElementById('cb-enh-disc-country-bubbles');
	if(!box) {
		return;
	}
	const { inc, exc } = discoverParseCountryFilter(gDiscoverFilters.country);
	const incSet = new Set(inc);
	const excSet = new Set(exc);

	const counts = new Map();
	gDiscoverRooms.forEach(r => {
		const c = String(r.country || '').trim().toUpperCase() || 'UNKNOWN';
		counts.set(c, (counts.get(c) || 0) + 1);
	});

	const ordered = [];
	const seen = new Set();
	const pushCode = (c) => {
		if(c && !seen.has(c)) {
			seen.add(c);
			ordered.push(c);
		}
	};
	inc.forEach(pushCode);
	exc.forEach(pushCode);
	Array.from(counts.entries())
		.sort((a, b) => b[1] - a[1])
		.slice(0, 24)
		.forEach(([c]) => pushCode(c));

	box.replaceChildren();
	const frag = document.createDocumentFragment();
	ordered.slice(0, 28).forEach(c => {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'cb-enh-disc-bubble' + (incSet.has(c) ? ' inc' : (excSet.has(c) ? ' exc' : ''));
		btn.dataset.country = c;
		const cnt = counts.get(c);
		btn.textContent = c + (cnt ? ' (' + cnt + ')' : '');
		btn.title = 'Click: include ' + c + ' | Right-click (or Shift+click): exclude ' + c;
		frag.appendChild(btn);
	});
	if(inc.length > 0 || exc.length > 0) {
		const clr = document.createElement('button');
		clr.type = 'button';
		clr.className = 'cb-enh-disc-bubble-clear';
		clr.id = 'cb-enh-disc-clear-countries';
		clr.textContent = '✕ Clear countries';
		frag.appendChild(clr);
	}
	box.appendChild(frag);
}

function discoverNormalizeAgeKey(minStr, maxStr) {
	const mn = String(minStr ?? '').trim();
	const mx = String(maxStr ?? '').trim();
	if(!mn && !mx) return '';
	return mn + '-' + mx;
}

function discoverParseAgeRangeBounds(key) {
	const parts = String(key || '').split('-');
	const mn = parts[0] ? parseInt(parts[0], 10) : null;
	const mx = parts[1] ? parseInt(parts[1], 10) : null;
	return {
		key: discoverNormalizeAgeKey(parts[0] || '', parts[1] || ''),
		min: Number.isFinite(mn) ? mn : null,
		max: Number.isFinite(mx) ? mx : null
	};
}

function discoverParseAgeFilter(str) {
	const tokens = String(str || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
	const inc = [];
	const exc = [];
	tokens.forEach(tok => {
		if(tok.startsWith('-')) {
			const k = tok.slice(1).trim();
			if(k && !exc.includes(k)) exc.push(k);
		}
		else if(!inc.includes(tok)) {
			inc.push(tok);
		}
	});
	return { inc, exc };
}

function discoverSyncAgePresetPills() {
	const wrap = document.getElementById('cb-enh-disc-age-presets');
	if(!wrap) {
		return;
	}
	let { inc, exc } = discoverParseAgeFilter(gDiscoverFilters.ageRanges);
	const minA = String(gDiscoverFilters.minAge ?? '').trim();
	const maxA = String(gDiscoverFilters.maxAge ?? '').trim();
	if(inc.length === 1 && exc.length === 0 && (minA || maxA) && discoverNormalizeAgeKey(minA, maxA) !== inc[0]) {
		gDiscoverFilters.ageRanges = '';
		inc = [];
	}
	const incSet = new Set(inc);
	const excSet = new Set(exc);
	const hasRanges = inc.length > 0 || exc.length > 0;
	let matchedPreset = false;
	wrap.querySelectorAll('.cb-enh-disc-age-pill[data-min]').forEach(btn => {
		const mn = btn.dataset.min || '';
		const mx = btn.dataset.max || '';
		const key = discoverNormalizeAgeKey(mn, mx);
		if(!key) {
			const isAll = !hasRanges && !minA && !maxA;
			btn.classList.toggle('active', isAll);
			btn.classList.remove('inc', 'exc');
			return;
		}
		const isInc = hasRanges ? incSet.has(key) : (mn === minA && mx === maxA);
		const isExc = hasRanges && excSet.has(key);
		btn.classList.toggle('active', isInc);
		btn.classList.toggle('inc', isInc);
		btn.classList.toggle('exc', isExc);
		btn.title = 'Click: include | Right-click (or Shift+click): exclude';
		if(isInc || isExc) matchedPreset = true;
	});
	const customBtn = wrap.querySelector('.cb-enh-disc-age-pill[data-custom="1"]');
	if(customBtn) {
		customBtn.classList.toggle('active', !hasRanges && !matchedPreset && Boolean(minA || maxA));
	}
}

const RADAR_CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#64748b'];

function discoverGetChartItemState(val, stateOpts) {
	if(!val || !stateOpts) return '';
	if(stateOpts.excSet && stateOpts.excSet.has(val)) return 'exc';
	if(stateOpts.incSet && stateOpts.incSet.has(val)) return 'inc';
	if(stateOpts.incSet && stateOpts.incSet.size > 0) return 'dim';
	return '';
}

function discoverBuildPieChartCard(title, items, filterAttr, stateOpts = null) {
	const total = items.reduce((s, it) => s + it.count, 0);
	const card = document.createElement('div');
	card.className = 'cb-radar-chart-card';
	card.dataset.chartFilter = filterAttr || '';
	const activeCount = (stateOpts?.incSet?.size || 0) + (stateOpts?.excSet?.size || 0);
	const head = document.createElement('div');
	head.className = 'cb-radar-chart-title';
	head.innerHTML = `<span>${title}${activeCount ? ` <span style="color:#60a5fa;font-weight:600;">(${activeCount})</span>` : ''}</span><span style="color:#64748b;font-weight:500;">${total} rooms</span>`;
	card.appendChild(head);

	const body = document.createElement('div');
	body.className = 'cb-radar-chart-body';
	if(total === 0) {
		body.innerHTML = '<span style="color:#64748b;font-size:11px;">No matching rooms</span>';
		card.appendChild(body);
		return card;
	}

	const cx = 52;
	const cy = 52;
	const rOuter = 46;
	const rInner = 24;
	let angle = -Math.PI / 2;
	let paths = '';
	items.forEach((it, idx) => {
		if(it.count <= 0) return;
		const color = it.color || RADAR_CHART_COLORS[idx % RADAR_CHART_COLORS.length];
		const frac = it.count / total;
		const sweep = frac * Math.PI * 2;
		const attr = it.value ? ` data-${filterAttr}="${it.value}"` : '';
		const st = discoverGetChartItemState(it.value, stateOpts);
		const sliceExtra = st === 'inc'
			? ' stroke="#ffffff" stroke-width="1.8"'
			: (st === 'exc' ? ' opacity="0.32" stroke="#f87171" stroke-width="1.2" stroke-dasharray="3 2"' : (st === 'dim' ? ' opacity="0.52"' : ''));
		if(frac >= 0.999) {
			paths += `<circle cx="${cx}" cy="${cy}" r="${(rOuter + rInner) / 2}" fill="none" stroke="${color}" stroke-width="${rOuter - rInner}" class="cb-radar-chart-bar-hit"${attr}${st === 'dim' ? ' opacity="0.52"' : ''}><title>${it.label}: ${it.count} (100%)</title></circle>`;
		}
		else {
			const end = angle + sweep;
			const x1 = cx + rOuter * Math.cos(angle);
			const y1 = cy + rOuter * Math.sin(angle);
			const x2 = cx + rOuter * Math.cos(end);
			const y2 = cy + rOuter * Math.sin(end);
			const x3 = cx + rInner * Math.cos(end);
			const y3 = cy + rInner * Math.sin(end);
			const x4 = cx + rInner * Math.cos(angle);
			const y4 = cy + rInner * Math.sin(angle);
			const large = sweep > Math.PI ? 1 : 0;
			const pct = Math.round(frac * 100);
			paths += `<path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter} ${rOuter} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rInner} ${rInner} 0 ${large} 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z" fill="${color}" class="cb-radar-chart-bar-hit"${attr}${sliceExtra}><title>${it.label}: ${it.count} (${pct}%)</title></path>`;
			angle = end;
		}
	});

	const svgWrap = document.createElement('div');
	svgWrap.innerHTML = `<svg width="104" height="104" viewBox="0 0 104 104" style="flex:0 0 auto;">${paths}<text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700">${total}</text></svg>`;
	body.appendChild(svgWrap.firstElementChild || svgWrap);

	const legend = document.createElement('div');
	legend.className = 'cb-radar-chart-legend';
	items.forEach((it, idx) => {
		const color = it.color || RADAR_CHART_COLORS[idx % RADAR_CHART_COLORS.length];
		const pct = Math.round((it.count / total) * 100);
		const st = discoverGetChartItemState(it.value, stateOpts);
		const row = document.createElement('div');
		row.className = 'cb-radar-chart-leg-item' + (st ? ' ' + st : '');
		if(it.value) row.setAttribute('data-' + filterAttr, it.value);
		const badge = st === 'inc' ? '<span style="color:#60a5fa;font-size:10px;">✓</span>' : (st === 'exc' ? '<span style="color:#f87171;font-size:10px;">✕</span>' : '');
		row.innerHTML = `<span class="cb-radar-chart-swatch" style="background:${color};"></span><span style="overflow:hidden;text-overflow:ellipsis;flex:1;">${it.label}</span>${badge}<span style="color:#94a3b8;font-weight:600;">${it.count} (${pct}%)</span>`;
		legend.appendChild(row);
	});
	body.appendChild(legend);
	card.appendChild(body);
	return card;
}

function discoverBuildBarChartCard(title, items, filterAttr, stateOpts = null) {
	const total = items.reduce((s, it) => s + it.count, 0);
	const maxVal = Math.max(1, ...items.map(it => it.count));
	const card = document.createElement('div');
	card.className = 'cb-radar-chart-card';
	card.dataset.chartFilter = filterAttr || '';
	const activeCount = (stateOpts?.incSet?.size || 0) + (stateOpts?.excSet?.size || 0);
	const head = document.createElement('div');
	head.className = 'cb-radar-chart-title';
	head.innerHTML = `<span>${title}${activeCount ? ` <span style="color:#60a5fa;font-weight:600;">(${activeCount})</span>` : ''}</span><span style="color:#64748b;font-weight:500;">XY Count</span>`;
	card.appendChild(head);

	const w = 230;
	const h = 110;
	const padB = 22;
	const padT = 16;
	const chartH = h - padB - padT;
	const barSlot = w / Math.max(1, items.length);
	const barW = Math.max(14, Math.min(30, barSlot - 8));

	let bars = `<line x1="4" y1="${h - padB}" x2="${w - 4}" y2="${h - padB}" stroke="#334155" stroke-width="1"/>`;
	items.forEach((it, idx) => {
		const bh = Math.round((it.count / maxVal) * chartH);
		const x = Math.round(idx * barSlot + (barSlot - barW) / 2);
		const y = h - padB - bh;
		const color = it.color || RADAR_CHART_COLORS[idx % RADAR_CHART_COLORS.length];
		const attr = it.value ? ` data-${filterAttr}="${it.value}"` : '';
		const pct = total > 0 ? Math.round((it.count / total) * 100) : 0;
		const st = discoverGetChartItemState(it.value, stateOpts);
		const barExtra = st === 'inc'
			? ' stroke="#ffffff" stroke-width="1.6"'
			: (st === 'exc' ? ' opacity="0.3" stroke="#f87171" stroke-width="1.2" stroke-dasharray="3 2"' : (st === 'dim' ? ' opacity="0.5"' : ''));
		const lblColor = st === 'inc' ? '#ffffff' : (st === 'exc' ? '#f87171' : '#94a3b8');
		bars += `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, bh)}" rx="3" fill="${color}" class="cb-radar-chart-bar-hit"${attr}${barExtra}><title>${it.label}: ${it.count} (${pct}%)</title></rect>`;
		bars += `<text x="${x + barW / 2}" y="${Math.max(10, y - 3)}" text-anchor="middle" fill="#cbd5e1" font-size="9" font-weight="600">${it.count}</text>`;
		bars += `<text x="${x + barW / 2}" y="${h - 7}" text-anchor="middle" fill="${lblColor}" font-size="9" font-weight="${st === 'inc' ? '700' : '400'}" class="cb-radar-chart-xlabel">${it.label}</text>`;
	});

	const wrap = document.createElement('div');
	wrap.innerHTML = `<svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet">${bars}</svg>`;
	card.appendChild(wrap.firstElementChild || wrap);
	return card;
}

function discoverRenderCharts() {
	const box = document.getElementById('cb-enh-disc-charts');
	if(!box || !gDiscoverChartsOpen) {
		return;
	}
	const f = gDiscoverFilters;
	const ageRooms = discoverFilterRooms(f, 'age');
	const countryRooms = discoverFilterRooms(f, 'country');
	const genderRooms = discoverFilterRooms(f, 'gender');
	const qualRooms = discoverFilterRooms(f, 'quality');
	box.replaceChildren();

	// 1. Age XY Bar Chart (clickable ranges, cross-filtered excluding age)
	const { inc: ageInc, exc: ageExc } = discoverParseAgeFilter(f.ageRanges);
	const ageBuckets = [
		{ label: '18-20', min: 18, max: 20, count: 0, value: '18-20', color: '#3b82f6' },
		{ label: '21-24', min: 21, max: 24, count: 0, value: '21-24', color: '#10b981' },
		{ label: '25-29', min: 25, max: 29, count: 0, value: '25-29', color: '#f59e0b' },
		{ label: '30-34', min: 30, max: 34, count: 0, value: '30-34', color: '#ec4899' },
		{ label: '35-44', min: 35, max: 44, count: 0, value: '35-44', color: '#8b5cf6' },
		{ label: '45+', min: 45, max: 99, count: 0, value: '45-99', color: '#06b6d4' }
	];
	ageRooms.forEach(r => {
		if(typeof r.age !== 'number') return;
		const b = ageBuckets.find(x => r.age >= x.min && r.age <= x.max);
		if(b) b.count++;
	});
	box.appendChild(discoverBuildBarChartCard('Age Distribution (XY)', ageBuckets, 'chart-age', {
		incSet: new Set(ageInc),
		excSet: new Set(ageExc)
	}));

	// 2. Top Countries Pie Chart (cross-filtered excluding country)
	const { inc: cInc, exc: cExc } = discoverParseCountryFilter(f.country);
	const countryMap = new Map();
	countryRooms.forEach(r => {
		const c = String(r.country || 'Unknown').trim().toUpperCase() || 'Unknown';
		countryMap.set(c, (countryMap.get(c) || 0) + 1);
	});
	const sortedCountries = Array.from(countryMap.entries()).sort((a, b) => b[1] - a[1]);
	const countryItems = sortedCountries.slice(0, 6).map(([c, count]) => ({
		label: c,
		count,
		value: c
	}));
	const otherCountries = sortedCountries.slice(6).reduce((s, x) => s + x[1], 0);
	if(otherCountries > 0) {
		countryItems.push({ label: 'Other', count: otherCountries, value: '' });
	}
	box.appendChild(discoverBuildPieChartCard('Countries (Pie)', countryItems, 'chart-country', {
		incSet: new Set(cInc),
		excSet: new Set(cExc)
	}));

	// 3. Gender Pie Chart (cross-filtered excluding gender)
	const gMap = { f: 0, c: 0, m: 0, t: 0 };
	genderRooms.forEach(r => {
		if(gMap[r.gender] !== undefined) gMap[r.gender]++;
	});
	const genderItems = [
		{ label: 'Women', count: gMap.f, value: 'f', color: '#ec4899' },
		{ label: 'Couples', count: gMap.c, value: 'c', color: '#3b82f6' },
		{ label: 'Men', count: gMap.m, value: 'm', color: '#10b981' },
		{ label: 'Trans', count: gMap.t, value: 't', color: '#8b5cf6' }
	].filter(it => it.count > 0);
	const activeG = Array.isArray(f.genders) && f.genders.length > 0 && f.genders.length < 4 ? new Set(f.genders) : new Set();
	box.appendChild(discoverBuildPieChartCard('Gender Mix (Pie)', genderItems, 'chart-gender', {
		incSet: activeG,
		excSet: new Set()
	}));

	// 4. Resolution / Quality XY Bar Chart (cross-filtered excluding quality)
	const { inc: qInc, exc: qExc } = discoverParseQualityFilter(f.qualities);
	const qBuckets = [
		{ label: '1440p+', value: '1440p+', count: 0, color: '#f59e0b' },
		{ label: '1080p', value: '1080p', count: 0, color: '#10b981' },
		{ label: '720p', value: '720p', count: 0, color: '#3b82f6' },
		{ label: 'SD', value: 'SD', count: 0, color: '#64748b' }
	];
	qualRooms.forEach(r => {
		const tier = discoverGetRoomQualityTier(r);
		const qb = qBuckets.find(x => x.value === tier);
		if(qb) qb.count++;
	});
	box.appendChild(discoverBuildBarChartCard('Stream Quality (XY)', qBuckets, 'chart-qual', {
		incSet: new Set(qInc),
		excSet: new Set(qExc)
	}));
}

function discoverRenderTagBubbles() {
	const box = document.getElementById('cb-enh-disc-tag-bubbles');
	if(!box) {
		return;
	}
	const incSet = new Set(gDiscoverFilters.includeTags.split(',').map(s => s.trim().toLowerCase().replace(/^#/, '')).filter(Boolean));
	const excSet = new Set(gDiscoverFilters.excludeTags.split(',').map(s => s.trim().toLowerCase().replace(/^#/, '')).filter(Boolean));

	const counts = new Map();
	gDiscoverRooms.forEach(r => {
		r.tags.forEach(t => {
			if(t) {
				counts.set(t, (counts.get(t) || 0) + 1);
			}
		});
	});

	const popularFallback = ['asian', 'latina', 'teen', 'milf', 'bbw', 'squirt', 'lovense', 'anal', 'feet', 'bigboobs', 'ebony', 'blonde', 'redhead', 'brunette', 'petite', 'curvy', 'couple', 'interactive', 'new', 'hd'];
	const ordered = [];
	const seen = new Set();
	const pushTag = (t) => {
		if(t && !seen.has(t)) {
			seen.add(t);
			ordered.push(t);
		}
	};

	incSet.forEach(pushTag);
	excSet.forEach(pushTag);

	Array.from(counts.entries())
		.sort((a, b) => b[1] - a[1])
		.slice(0, 32)
		.forEach(([t]) => pushTag(t));

	if(ordered.length < 16) {
		popularFallback.forEach(pushTag);
	}

	box.replaceChildren();
	const frag = document.createDocumentFragment();
	ordered.slice(0, 40).forEach(t => {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'cb-enh-disc-bubble' + (incSet.has(t) ? ' inc' : (excSet.has(t) ? ' exc' : ''));
		btn.dataset.tag = t;
		const c = counts.get(t);
		btn.textContent = '#' + t + (c ? ' (' + c + ')' : '');
		btn.title = 'Click: include #' + t + ' | Right-click (or Shift+click): exclude #' + t;
		frag.appendChild(btn);
	});
	if(incSet.size > 0 || excSet.size > 0) {
		const clr = document.createElement('button');
		clr.type = 'button';
		clr.className = 'cb-enh-disc-bubble-clear';
		clr.id = 'cb-enh-disc-clear-tags';
		clr.textContent = '✕ Clear tags';
		frag.appendChild(clr);
	}
	box.appendChild(frag);
	discoverRenderFilterChips();
}

function discoverRenderFilterChips() {
	const renderList = (elId, str, cls, kind) => {
		const el = document.getElementById(elId);
		if(!el) {
			return;
		}
		const items = str.split(',').map(s => s.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
		el.replaceChildren();
		if(items.length === 0) {
			const empty = document.createElement('span');
			empty.style.cssText = 'color:#64748b; font-size:11px;';
			empty.textContent = 'None selected';
			el.appendChild(empty);
			return;
		}
		items.forEach(t => {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'cb-enh-disc-chip ' + cls;
			btn.dataset.tag = t;
			btn.dataset.kind = kind;
			btn.textContent = '#' + t + ' ✕';
			btn.title = 'Click to remove #' + t;
			el.appendChild(btn);
		});
	};
	renderList('cb-enh-disc-inc-chips', gDiscoverFilters.includeTags, 'inc', 'inc');
	renderList('cb-enh-disc-exc-chips', gDiscoverFilters.excludeTags, 'exc', 'exc');
}

function discoverRefreshPresetDropdown() {
	const sel = document.getElementById('cb-enh-disc-preset-sel');
	if(!sel) {
		return;
	}
	const presets = discoverGetPresets();
	sel.replaceChildren();
	const defOpt = document.createElement('option');
	defOpt.value = '';
	defOpt.textContent = '★ Bookmarks (' + Object.keys(presets).length + ')';
	sel.appendChild(defOpt);
	Object.keys(presets).sort().forEach(name => {
		const opt = document.createElement('option');
		opt.value = name;
		opt.textContent = name;
		sel.appendChild(opt);
	});
}

function discoverRoomMatchesAgeBounds(age, b) {
	if(typeof age !== 'number') return false;
	if(b.min !== null && age < b.min) return false;
	if(b.max !== null && age > b.max) return false;
	return true;
}

function discoverFilterRooms(f, skipDimension = null) {
	const activeGenders = f.genders.length > 0 ? f.genders : ['f', 'm', 'c', 't'];
	const qTokens = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
	const incTags = f.includeTags.split(',').map(s => s.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
	const excTags = f.excludeTags.split(',').map(s => s.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
	const { inc: incCountries, exc: excCountries } = discoverParseCountryFilter(f.country);
	const { inc: incQuals, exc: excQuals } = discoverParseQualityFilter(f.qualities);
	let { inc: incAgeToks, exc: excAgeToks } = discoverParseAgeFilter(f.ageRanges);
	const minAgeStr = String(f.minAge ?? '').trim();
	const maxAgeStr = String(f.maxAge ?? '').trim();
	if(incAgeToks.length === 1 && excAgeToks.length === 0 && (minAgeStr || maxAgeStr) && discoverNormalizeAgeKey(minAgeStr, maxAgeStr) !== incAgeToks[0]) {
		incAgeToks = [];
	}
	const incAgeBounds = incAgeToks.map(discoverParseAgeRangeBounds).filter(b => b.key);
	const excAgeBounds = excAgeToks.map(discoverParseAgeRangeBounds).filter(b => b.key);
	const minV = f.minViewers !== '' ? parseInt(f.minViewers, 10) : null;
	const maxV = f.maxViewers !== '' ? parseInt(f.maxViewers, 10) : null;
	const minAge = f.minAge !== '' ? parseInt(f.minAge, 10) : null;
	const maxAge = f.maxAge !== '' ? parseInt(f.maxAge, 10) : null;
	const minOnlineSec = f.minOnlineMins !== '' ? (parseInt(f.minOnlineMins, 10) * 60) : null;

	return gDiscoverRooms.filter(r => {
		if(gDiscoverDismissed.has(r.username)) {
			return false;
		}
		if(skipDimension !== 'gender' && !activeGenders.includes(r.gender)) {
			return false;
		}
		if(f.hdOnly && !r.isHd) {
			return false;
		}
		if(f.newOnly && !r.isNew) {
			return false;
		}
		if(f.publicOnly && r.showType !== 'public') {
			return false;
		}
		if(f.hideInStage && gStageOrder.includes(r.username)) {
			return false;
		}
		if(minV !== null && r.numUsers < minV) {
			return false;
		}
		if(maxV !== null && r.numUsers > maxV) {
			return false;
		}
		if(skipDimension !== 'age') {
			if(incAgeBounds.length > 0 || excAgeBounds.length > 0) {
				if(incAgeBounds.length > 0 && !incAgeBounds.some(b => discoverRoomMatchesAgeBounds(r.age, b))) {
					return false;
				}
				if(excAgeBounds.length > 0 && excAgeBounds.some(b => discoverRoomMatchesAgeBounds(r.age, b))) {
					return false;
				}
			}
			else {
				if(minAge !== null && (r.age === null || r.age < minAge)) {
					return false;
				}
				if(maxAge !== null && (r.age === null || r.age > maxAge)) {
					return false;
				}
			}
		}
		if(minOnlineSec !== null && r.secondsOnline < minOnlineSec) {
			return false;
		}
		if(skipDimension !== 'country') {
			const roomCountry = String(r.country || '').trim().toUpperCase() || 'UNKNOWN';
			if(incCountries.length > 0 && !incCountries.includes(roomCountry)) {
				return false;
			}
			if(excCountries.length > 0 && excCountries.includes(roomCountry)) {
				return false;
			}
		}
		if(skipDimension !== 'quality' && (incQuals.length > 0 || excQuals.length > 0)) {
			const tier = discoverGetRoomQualityTier(r);
			if(incQuals.length > 0 && !incQuals.includes(tier)) {
				return false;
			}
			if(excQuals.includes(tier)) {
				return false;
			}
		}
		const haystack = (r.username + ' ' + r.subject + ' ' + r.tags.join(' ') + ' ' + r.country + ' ' + r.languages).toLowerCase();
		for(const tok of qTokens) {
			if(tok.startsWith('-') && tok.length > 1) {
				if(haystack.includes(tok.slice(1))) {
					return false;
				}
			}
			else if(tok.includes('|')) {
				const parts = tok.split('|').filter(Boolean);
				if(parts.length > 0 && !parts.some(p => haystack.includes(p))) {
					return false;
				}
			}
			else if(!haystack.includes(tok)) {
				return false;
			}
		}
		if(incTags.length > 0) {
			const matchTag = (t) => r.tags.includes(t) || r.subject.toLowerCase().includes(t);
			if(f.tagMode === 'any') {
				if(!incTags.some(matchTag)) {
					return false;
				}
			}
			else if(!incTags.every(matchTag)) {
				return false;
			}
		}
		if(excTags.length > 0) {
			if(excTags.some(t => r.tags.includes(t) || haystack.includes(t))) {
				return false;
			}
		}
		return true;
	});
}

function discoverApplyFilters(fromProbe = false) {
	discoverSaveFilters();
	const f = gDiscoverFilters;
	const filtered = discoverFilterRooms(f, null);

	if(f.sort === 'random') {
		for(let i = filtered.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			const tmp = filtered[i];
			filtered[i] = filtered[j];
			filtered[j] = tmp;
		}
	}
	else {
		filtered.sort((a, b) => {
			switch(f.sort) {
				case 'for_you': return watchScoreRoom(b).score - watchScoreRoom(a).score;
				case 'quality_desc': {
					const hDiff = (b.maxHeight || (b.isHd ? 720 : 0)) - (a.maxHeight || (a.isHd ? 720 : 0));
					if(hDiff !== 0) {
						return hDiff;
					}
					const fpsDiff = (b.maxFps || 0) - (a.maxFps || 0);
					if(fpsDiff !== 0) {
						return fpsDiff;
					}
					const brDiff = (b.maxBitrate || 0) - (a.maxBitrate || 0);
					if(brDiff !== 0) {
						return brDiff;
					}
					return b.numUsers - a.numUsers;
				}
				case 'viewers_asc': return a.numUsers - b.numUsers;
				case 'online_asc': return a.secondsOnline - b.secondsOnline;
				case 'online_desc': return b.secondsOnline - a.secondsOnline;
				case 'age_asc': return (a.age ?? 999) - (b.age ?? 999);
				case 'age_desc': return (b.age ?? 0) - (a.age ?? 0);
				case 'name_asc': return a.username.localeCompare(b.username);
				default: return b.numUsers - a.numUsers;
			}
		});
	}

	const discGridEl = document.getElementById('cb-enh-disc-grid');
	const savedScrollTop = fromProbe && discGridEl ? discGridEl.scrollTop : 0;
	gDiscoverFiltered = filtered;
	discoverRenderTagBubbles();
	discoverRenderCountryBubbles();
	discoverRenderQualityBubbles();
	discoverSyncAgePresetPills();
	discoverRenderCharts();
	discoverRenderGrid();
	if(fromProbe && discGridEl && savedScrollTop > 0) {
		discGridEl.scrollTop = savedScrollTop;
	}
	if(!fromProbe && (f.hdOnly || f.sort === 'quality_desc')) {
		discoverEnsureQualityProbe();
	}
}

function discoverUpdateLiveButton() {
	const btn = document.getElementById('cb-enh-disc-live-toggle');
	if(!btn) {
		return;
	}
	const labels = { auto: '▶ Live: Auto', hover: '▶ Live: Hover', off: '▶ Live: Off' };
	btn.textContent = labels[gDiscoverLiveMode] || '▶ Live: Auto';
	btn.classList.toggle('active', gDiscoverLiveMode !== 'off');
}

function discoverUpdateSizeButton() {
	const overlay = document.getElementById('cb-enh-disc-overlay');
	const sel = document.getElementById('cb-enh-disc-size-btn');
	if(overlay) {
		overlay.setAttribute('data-size', gDiscoverCardSize);
	}
	if(sel && sel.value !== gDiscoverCardSize) {
		sel.value = gDiscoverCardSize;
	}
}

function discoverUpdateClearButton() {
	const btn = document.getElementById('cb-enh-disc-clear-all');
	if(!btn) {
		return;
	}
	const f = gDiscoverFilters;
	const hasAny = Boolean(
		(f.q && f.q.trim()) ||
		(f.includeTags && f.includeTags.trim()) ||
		(f.excludeTags && f.excludeTags.trim()) ||
		f.hdOnly || f.newOnly || !f.publicOnly ||
		f.genders.length !== 4 ||
		f.minViewers !== '' || f.maxViewers !== '' ||
		f.minAge !== '' || f.maxAge !== '' ||
		(f.country && f.country.trim()) ||
		(f.qualities && f.qualities.trim()) ||
		f.minOnlineMins !== ''
	);
	btn.style.display = hasAny ? 'inline-block' : 'none';
	const restoreBtn = document.getElementById('cb-enh-disc-restore-hidden');
	if(restoreBtn) {
		const count = gDiscoverDismissed.size;
		restoreBtn.style.display = count > 0 ? 'inline-block' : 'none';
		restoreBtn.textContent = '↺ Restore ' + count + ' hidden';
	}
}

function discoverSyncStageButtons() {
	document.querySelectorAll('#cb-enh-disc-grid .add-stage[data-username]').forEach(btn => {
		const inStage = gStageOrder.includes(btn.dataset.username);
		btn.classList.toggle('in-stage', inStage);
		btn.textContent = inStage ? '✓ In Stage' : '+ Stage';
		btn.title = inStage ? 'Click to remove from Live Stage' : 'Add to Live Stage';
	});
}

function discoverStopPreview(username) {
	const prev = gDiscoverPreviews.get(username);
	if(!prev) {
		return;
	}
	gDiscoverPreviews.delete(username);
	if(prev.req && typeof prev.req.abort === 'function') {
		prev.req.abort();
	}
	if(prev.video) {
		try {
			prev.video.muted = true;
			prev.video.pause();
			prev.video.srcObject = null;
			prev.video.removeAttribute('src');
			prev.video.load();
		}
		catch(_e) {}
	}
	if(prev.hls) {
		try {
			prev.hls.stopLoad();
			prev.hls.detachMedia();
			prev.hls.destroy();
		}
		catch(_e) {}
	}
	if(prev.video) {
		prev.video.remove();
	}
	if(prev.card) {
		prev.card.classList.remove('is-live', 'is-unmuted');
		const statusEl = prev.card.querySelector('.cb-enh-disc-live-status');
		if(statusEl) {
			statusEl.classList.remove('show');
			statusEl.textContent = '';
		}
		const btnPlay = prev.card.querySelector('.cb-enh-disc-live-btn');
		if(btnPlay) {
			btnPlay.textContent = '▶';
			btnPlay.classList.remove('active');
			btnPlay.title = 'Start live preview';
		}
		const btnMute = prev.card.querySelector('.cb-enh-disc-mute-btn');
		if(btnMute) {
			btnMute.textContent = '🔇';
		}
	}
}

function discoverStopAllPreviews(keepUnmuted = false) {
	if(gDiscoverHoverTimer) {
		clearTimeout(gDiscoverHoverTimer);
		gDiscoverHoverTimer = null;
	}
	if(gDiscoverScrollTimer) {
		clearTimeout(gDiscoverScrollTimer);
		gDiscoverScrollTimer = null;
	}
	[...gDiscoverPreviews.keys()].forEach(uname => {
		if(keepUnmuted) {
			const prev = gDiscoverPreviews.get(uname);
			if(prev?.video && !prev.video.muted) {
				return;
			}
		}
		discoverStopPreview(uname);
	});
}

function discoverTogglePreviewAudio(username, solo = false) {
	const prev = gDiscoverPreviews.get(username);
	if(!prev || !prev.video) {
		return;
	}
	const willUnmute = prev.video.muted;
	if(willUnmute && solo) {
		gDiscoverPreviews.forEach((other, otherUser) => {
			if(otherUser !== username && other.video && !other.video.muted) {
				other.video.muted = true;
				other.card?.classList.remove('is-unmuted');
				const ob = other.card?.querySelector('.cb-enh-disc-mute-btn');
				if(ob) {
					ob.textContent = '🔇';
				}
			}
		});
	}
	prev.video.muted = !willUnmute;
	if(!prev.video.muted) {
		prev.video.volume = 1;
		prev.video.play().catch(() => {});
		['side', 'hover'].forEach(m => {
			const bigVid = document.getElementById(`cb-enh-disc-${m}-video`);
			if(bigVid && !bigVid.muted) {
				bigVid.muted = true;
				if(m === 'side') {
					gDiscoverBigPreview.sideMuted = true;
					localStorage.setItem(DISCOVER_SIDE_MUTED_KEY, '1');
				}
				discoverSyncBigPreviewButtons(m);
			}
		});
	}
	prev.card?.classList.toggle('is-unmuted', !prev.video.muted);
	const btnMute = prev.card?.querySelector('.cb-enh-disc-mute-btn');
	if(btnMute) {
		btnMute.textContent = prev.video.muted ? '🔇' : '🔊';
	}
	if(prev.video.muted && gDiscoverLiveMode === 'auto') {
		discoverSyncAutoPreviews();
	}
}

function discoverGetCachedHls(username) {
	const cached = gDiscoverHlsCache.get(username);
	if(!cached) {
		return null;
	}
	if(Date.now() - cached.ts > DISCOVER_HLS_CACHE_TTL_MS) {
		gDiscoverHlsCache.delete(username);
		return null;
	}
	return cached;
}

function discoverPrewarmRoom(username) {
	if(!username || discoverGetCachedHls(username) || gDiscoverPrewarmInFlight.has(username)) {
		return;
	}
	gDiscoverPrewarmInFlight.add(username);
	xmlhttpRequest_tryNative({
		method: 'GET',
		url: '/api/chatvideocontext/' + username + '/',
		timeout: 15000,
		onload: function(res) {
			gDiscoverPrewarmInFlight.delete(username);
			try {
				const data = JSON.parse(res.responseText);
				if(data && data.hls_source) {
					gDiscoverHlsCache.set(username, {
						room_status: data.room_status,
						hls_source: data.hls_source,
						ts: Date.now()
					});
				}
			}
			catch(_e) {}
		},
		onerror: function() {
			gDiscoverPrewarmInFlight.delete(username);
		}
	});
}

function discoverStartPreview(card, username, manual = false) {
	if(!card || !username || !gDiscoverOpen) {
		return;
	}
	if(gDiscoverPreviews.has(username)) {
		return;
	}
	const maxPreviews = discoverGetMaxAutoPreviews();
	if(!manual && gDiscoverPreviews.size >= maxPreviews) {
		for(const [oldUser, oldPrev] of gDiscoverPreviews) {
			if(!oldPrev.manual && !(oldPrev.video && !oldPrev.video.muted)) {
				discoverStopPreview(oldUser);
				if(gDiscoverPreviews.size < maxPreviews) {
					break;
				}
			}
		}
		if(gDiscoverPreviews.size >= maxPreviews) {
			return;
		}
	}
	const thumbWrap = card.querySelector('.cb-enh-disc-thumb-wrap');
	if(!thumbWrap) {
		return;
	}
	const video = document.createElement('video');
	video.setAttribute('autoplay', '');
	video.setAttribute('playsinline', '');
	video.setAttribute('muted', '');
	video.autoplay = true;
	video.playsInline = true;
	video.muted = true;
	video.preload = 'auto';
	const markPlaying = () => video.classList.add('is-playing');
	video.addEventListener('playing', markPlaying, { once: true });
	video.addEventListener('loadeddata', () => {
		if(video.readyState >= 2) {
			markPlaying();
		}
	}, { once: true });
	thumbWrap.appendChild(video);

	const statusEl = card.querySelector('.cb-enh-disc-live-status');
	if(statusEl) {
		statusEl.textContent = 'Live...';
		statusEl.classList.add('show');
	}
	card.classList.add('is-live');
	const btnPlay = card.querySelector('.cb-enh-disc-live-btn');
	if(btnPlay) {
		btnPlay.textContent = '⏹';
		btnPlay.classList.add('active');
		btnPlay.title = 'Stop live preview';
	}

	const entry = { username, hls: null, video, req: null, card, manual };
	gDiscoverPreviews.set(username, entry);

	const attachStreamData = (data) => {
		if(!gDiscoverPreviews.has(username) || !gDiscoverOpen) {
			return;
		}
		if(data.room_status !== 'public' || !data.hls_source) {
			if(statusEl) {
				statusEl.textContent = data.room_status || 'Offline';
			}
			setTimeout(() => discoverStopPreview(username), 1500);
			return;
		}
		const hlsUrl = cutPlaylistUrl(data.hls_source);
		const hls = createHLS({
			startFragPrefetch: true,
			liveSyncDurationCount: 2,
			liveMaxLatencyDurationCount: 5,
			maxBufferLength: 6,
			maxMaxBufferLength: 12,
			backBufferLength: 3
		});
		entry.hls = hls;
		hls.on(Hls.Events.MANIFEST_PARSED, function() {
			if(!gDiscoverPreviews.has(username) || !gDiscoverOpen) {
				hls.destroy();
				return;
			}
			discoverRecordQualityFromLevels(username, hls.levels);
			if(hls.levels && hls.levels.length > 1) {
				const targetRes = (gDiscoverCardSize === 'xl' || gDiscoverCardSize === 'page') ? 480 : 240;
				multiUpdateVideoQuality(hls, targetRes);
				hls.currentLevel = hls.autoLevelCapping;
			}
			hls.startLoad();
			video.play().catch(() => {});
			if(statusEl) {
				statusEl.classList.remove('show');
			}
		});
		hls.on(Hls.Events.ERROR, function(_ev, errData) {
			if(errData && errData.fatal) {
				gDiscoverHlsCache.delete(username);
				discoverStopPreview(username);
			}
		});
		hls.loadSource(hlsUrl);
		hls.attachMedia(video);
	};

	const cached = discoverGetCachedHls(username);
	if(cached) {
		attachStreamData(cached);
		return;
	}

	entry.req = xmlhttpRequest_tryNative({
		method: 'GET',
		url: '/api/chatvideocontext/' + username + '/',
		timeout: 20000,
		onload: function(res) {
			entry.req = null;
			if(!gDiscoverPreviews.has(username) || !gDiscoverOpen) {
				return;
			}
			let data;
			try {
				data = JSON.parse(res.responseText);
			}
			catch(_err) {
				discoverStopPreview(username);
				return;
			}
			if(data && data.hls_source) {
				gDiscoverHlsCache.set(username, {
					room_status: data.room_status,
					hls_source: data.hls_source,
					ts: Date.now()
				});
			}
			attachStreamData(data);
		},
		onerror: function() {
			entry.req = null;
			discoverStopPreview(username);
		}
	});
}

function discoverSyncBigPreviewButtons(mode) {
	const prefix = mode === 'hover' ? 'cb-enh-disc-hover-' : 'cb-enh-disc-side-';
	const video = document.getElementById(prefix + 'video');
	const muteBtn = document.getElementById(prefix + 'mute');
	const stageBtn = document.getElementById(prefix + 'stage');
	if(muteBtn && video) {
		const isMuted = Boolean(video.muted);
		muteBtn.classList.toggle('unmuted', !isMuted);
		muteBtn.textContent = isMuted ? '🔇' : '🔊';
	}
	if(stageBtn) {
		const uname = gDiscoverBigPreview.username;
		const inStage = Boolean(uname && typeof stageGetRoomIndex === 'function' && stageGetRoomIndex(uname) !== -1);
		stageBtn.classList.toggle('in-stage', inStage);
		stageBtn.textContent = inStage ? '✓ Stage' : '+ Stage';
	}
}

function discoverStopBigPreview(onlyMode = null, skipAutoResync = false) {
	if(gDiscoverBigPreview.hoverTimer) {
		clearTimeout(gDiscoverBigPreview.hoverTimer);
		gDiscoverBigPreview.hoverTimer = null;
	}
	if(gDiscoverBigPreview.hideTimer) {
		clearTimeout(gDiscoverBigPreview.hideTimer);
		gDiscoverBigPreview.hideTimer = null;
	}
	if(onlyMode === 'hover' || !onlyMode) {
		document.getElementById('cb-enh-disc-hover-pop')?.classList.remove('open');
	}
	if(onlyMode && gDiscoverBigPreview.mode !== onlyMode) {
		return;
	}
	const prevUser = gDiscoverBigPreview.username;
	if(gDiscoverBigPreview.req) {
		try {
			gDiscoverBigPreview.req.abort();
		}
		catch(_e) {}
		gDiscoverBigPreview.req = null;
	}
	['side', 'hover'].forEach(m => {
		if(onlyMode && m !== onlyMode) {
			return;
		}
		const video = document.getElementById(`cb-enh-disc-${m}-video`);
		if(video) {
			try {
				video.muted = true;
				video.pause();
				video.srcObject = null;
				video.removeAttribute('src');
				video.removeAttribute('poster');
				video.load();
			}
			catch(_e) {}
		}
	});
	if(gDiscoverBigPreview.hls) {
		try {
			gDiscoverBigPreview.hls.stopLoad();
			gDiscoverBigPreview.hls.detachMedia();
			gDiscoverBigPreview.hls.destroy();
		}
		catch(_e) {}
		gDiscoverBigPreview.hls = null;
	}
	gDiscoverBigPreview.mode = null;
	gDiscoverBigPreview.username = null;
	gDiscoverBigPreview.room = null;
	if(!skipAutoResync && prevUser && gDiscoverOpen && gDiscoverLiveMode === 'auto') {
		requestAnimationFrame(() => {
			if(gDiscoverOpen && gDiscoverLiveMode === 'auto') {
				discoverSyncAutoPreviews();
			}
		});
	}
}

function discoverPositionHoverPop(anchorEl) {
	const pop = document.getElementById('cb-enh-disc-hover-pop');
	if(!pop || !anchorEl) {
		return;
	}
	pop.classList.add('open');
	const rect = anchorEl.getBoundingClientRect();
	const popW = Math.min(920, Math.round(window.innerWidth * 0.78), window.innerWidth - 24);
	const measuredH = pop.offsetHeight || Math.round(popW * 0.5625 + 78);
	const popH = Math.min(measuredH, window.innerHeight - 24);
	let left = rect.right + 12;
	if(left + popW > window.innerWidth - 12) {
		left = rect.left - popW - 12;
	}
	if(left < 12) {
		left = Math.max(12, Math.round((window.innerWidth - popW) / 2));
	}
	let top = Math.max(12, Math.min(window.innerHeight - popH - 12, rect.top - 20));
	pop.style.left = left + 'px';
	pop.style.top = top + 'px';
}

function discoverStartBigPreview(mode, room) {
	if(!gDiscoverOpen || !room || !room.username) {
		return;
	}
	if(gDiscoverBigPreview.mode === mode && gDiscoverBigPreview.username === room.username && (gDiscoverBigPreview.hls || gDiscoverBigPreview.req)) {
		return;
	}
	const prevBigUser = gDiscoverBigPreview.username;
	discoverStopBigPreview(null, true);
	const prefix = mode === 'hover' ? 'cb-enh-disc-hover-' : 'cb-enh-disc-side-';
	const titleEl = document.getElementById(prefix + 'title');
	const video = document.getElementById(prefix + 'video');
	const statusEl = document.getElementById(prefix + 'status');
	const metaEl = document.getElementById(prefix + 'meta');
	if(!video || !statusEl) {
		return;
	}
	if(room.imgUrl) {
		video.poster = room.imgUrl;
	}

	gDiscoverBigPreview.mode = mode;
	gDiscoverBigPreview.username = room.username;
	gDiscoverBigPreview.room = room;

	if(titleEl) {
		titleEl.textContent = room.username;
		titleEl.href = '/' + room.username + '/';
	}
	if(metaEl) {
		const details = [
			room.viewers ? (room.viewers + ' viewers') : '',
			room.age ? (room.age + 'y') : '',
			room.country || '',
			room.subject || ''
		].filter(Boolean);
		metaEl.textContent = details.join(' · ');
	}
	video.muted = mode === 'side' ? gDiscoverBigPreview.sideMuted : true;
	if(gDiscoverPreviews.has(room.username)) {
		discoverStopPreview(room.username);
	}
	if(gDiscoverLiveMode === 'auto' && prevBigUser && prevBigUser !== room.username) {
		requestAnimationFrame(() => {
			if(gDiscoverOpen && gDiscoverLiveMode === 'auto') {
				discoverSyncAutoPreviews();
			}
		});
	}
	const maxAuto = discoverGetMaxAutoPreviews();
	for(const [oldUser, oldPrev] of gDiscoverPreviews) {
		if(gDiscoverPreviews.size <= maxAuto) {
			break;
		}
		if(!oldPrev.manual && !(oldPrev.video && !oldPrev.video.muted)) {
			discoverStopPreview(oldUser);
		}
	}
	if(mode === 'side' && !video.muted) {
		gDiscoverPreviews.forEach((other) => {
			if(other.video && !other.video.muted) {
				other.video.muted = true;
				other.card?.classList.remove('is-unmuted');
				const ob = other.card?.querySelector('.cb-enh-disc-mute-btn');
				if(ob) {
					ob.textContent = '🔇';
				}
			}
		});
	}
	discoverSyncBigPreviewButtons(mode);
	statusEl.style.display = 'block';
	statusEl.textContent = 'Connecting...';

	let retriedFromCache = false;
	const fetchFreshContext = () => {
		gDiscoverBigPreview.req = xmlhttpRequest_tryNative({
			method: 'GET',
			url: '/api/chatvideocontext/' + room.username + '/',
			timeout: 20000,
			onload: function(res) {
				gDiscoverBigPreview.req = null;
				if(!gDiscoverOpen || gDiscoverBigPreview.mode !== mode || gDiscoverBigPreview.username !== room.username) {
					return;
				}
				let data;
				try {
					data = JSON.parse(res.responseText);
				}
				catch(_err) {
					statusEl.textContent = 'Parse error';
					return;
				}
				if(data && data.hls_source) {
					gDiscoverHlsCache.set(room.username, {
						room_status: data.room_status,
						hls_source: data.hls_source,
						ts: Date.now()
					});
				}
				attachBigStream(data, false);
			},
			onerror: function() {
				gDiscoverBigPreview.req = null;
				if(gDiscoverBigPreview.mode === mode && gDiscoverBigPreview.username === room.username) {
					statusEl.textContent = 'Network error';
				}
			}
		});
	};

	const attachBigStream = (data, fromCache) => {
		if(!gDiscoverOpen || gDiscoverBigPreview.mode !== mode || gDiscoverBigPreview.username !== room.username) {
			return;
		}
		if(!data || data.room_status !== 'public' || !data.hls_source) {
			statusEl.textContent = (data && data.room_status) || 'Offline';
			return;
		}
		let mediaRetries = 0;
		let netRetries = 0;
		const hls = createHLS({
			lowLatencyMode: false,
			startFragPrefetch: true,
			startLevel: 0,
			liveSyncDurationCount: 2,
			liveMaxLatencyDurationCount: 5,
			maxBufferLength: 8,
			maxMaxBufferLength: 16,
			maxBufferSize: 15 * 1000 * 1000,
			backBufferLength: 4
		});
		gDiscoverBigPreview.hls = hls;
		hls.on(Hls.Events.MANIFEST_PARSED, function() {
			if(!gDiscoverOpen || gDiscoverBigPreview.mode !== mode || gDiscoverBigPreview.username !== room.username) {
				hls.destroy();
				return;
			}
			discoverRecordQualityFromLevels(room.username, hls.levels);
			hls.autoLevelCapping = -1;
			hls.nextLevel = -1;
			hls.startLoad();
			video.play().catch(() => {});
			statusEl.style.display = 'none';
		});
		hls.on(Hls.Events.ERROR, function(_ev, errData) {
			if(!errData || !errData.fatal) {
				return;
			}
			if(fromCache && !retriedFromCache) {
				retriedFromCache = true;
				gDiscoverHlsCache.delete(room.username);
				try {
					hls.stopLoad();
					hls.detachMedia();
					hls.destroy();
				}
				catch(_e) {}
				if(gDiscoverBigPreview.hls === hls) {
					gDiscoverBigPreview.hls = null;
				}
				statusEl.style.display = 'block';
				statusEl.textContent = 'Reconnecting...';
				fetchFreshContext();
				return;
			}
			if(errData.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 1) {
				mediaRetries++;
				hls.recoverMediaError();
				return;
			}
			if(errData.type === Hls.ErrorTypes.NETWORK_ERROR && netRetries < 1) {
				netRetries++;
				hls.startLoad();
				return;
			}
			gDiscoverHlsCache.delete(room.username);
			statusEl.style.display = 'block';
			statusEl.textContent = 'Stream error';
		});
		hls.loadSource(cutPlaylistUrl(data.hls_source));
		hls.attachMedia(video);
	};

	const cached = discoverGetCachedHls(room.username);
	if(cached) {
		attachBigStream(cached, true);
		return;
	}
	fetchFreshContext();
}

function discoverSyncAutoPreviews() {
	if(gDiscoverLiveMode !== 'auto' || !gDiscoverOpen || gTheaterOpen) {
		return;
	}
	const grid = document.getElementById('cb-enh-disc-grid');
	if(!grid) {
		return;
	}
	const gridRect = grid.getBoundingClientRect();
	const centerY = gridRect.top + gridRect.height * 0.45;
	const bufMargin = gridRect.height * 0.75;
	const rows = [];
	const bufferCards = [];
	grid.querySelectorAll('.cb-enh-disc-card[data-username]').forEach(card => {
		const rect = card.getBoundingClientRect();
		if(rect.bottom <= gridRect.top - bufMargin || rect.top >= gridRect.bottom + bufMargin) {
			return;
		}
		if(rect.bottom <= gridRect.top || rect.top >= gridRect.bottom) {
			bufferCards.push(card);
			return;
		}
		let row = rows.find(r => Math.abs(r.top - rect.top) < 16);
		if(!row) {
			row = { top: rect.top, center: rect.top + rect.height / 2, cards: [] };
			rows.push(row);
		}
		row.cards.push(card);
	});
	rows.sort((a, b) => Math.abs(a.center - centerY) - Math.abs(b.center - centerY));
	const maxAuto = discoverGetMaxAutoPreviews();
	const targetCards = [];
	for(const row of rows) {
		for(const card of row.cards) {
			const uname = card.dataset.username;
			if(gDiscoverBigPreview.mode && gDiscoverBigPreview.username === uname) {
				continue;
			}
			if(targetCards.length < maxAuto) {
				targetCards.push(card);
			}
		}
		if(targetCards.length >= maxAuto) {
			break;
		}
	}
	const targetSet = new Set(targetCards.map(c => c.dataset.username));
	for(const [uname, prev] of gDiscoverPreviews) {
		if(!prev.manual && !(prev.video && !prev.video.muted) && !targetSet.has(uname)) {
			discoverStopPreview(uname);
		}
	}
	targetCards.forEach(card => {
		const uname = card.dataset.username;
		if(uname && !gDiscoverPreviews.has(uname)) {
			discoverStartPreview(card, uname, false);
		}
	});
	if(targetCards.length === 0 && !discoverSyncAutoPreviews._retryTimer) {
		const gridEl = document.getElementById('cb-enh-disc-grid');
		const cardCount = gridEl ? gridEl.querySelectorAll('.cb-enh-disc-card[data-username]').length : 0;
		const attempt = discoverSyncAutoPreviews._retryAttempt || 0;
		if(cardCount > 0 && gridEl && (gridEl.scrollTop || 0) < 20 && attempt < 30) {
			discoverSyncAutoPreviews._retryAttempt = attempt + 1;
			discoverSyncAutoPreviews._retryTimer = setTimeout(() => {
				discoverSyncAutoPreviews._retryTimer = null;
				if(gDiscoverOpen && !gTheaterOpen && (gDiscoverLiveMode === 'auto' || gDiscoverLiveMode === 'row')) {
					discoverSyncAutoPreviews();
				}
			}, 150);
		}
	}
	else if(targetCards.length > 0) {
		discoverSyncAutoPreviews._retryAttempt = 0;
	}
	// Pre-warm HLS playlist URLs for adjacent off-screen rows so scrolling stays instant
	let warmed = 0;
	for(const card of bufferCards) {
		if(warmed >= 6) {
			break;
		}
		const uname = card.dataset.username;
		if(uname && !discoverGetCachedHls(uname)) {
			discoverPrewarmRoom(uname);
			warmed++;
		}
	}
}

function discoverGetAudioKeepalive() {
	let el = document.getElementById('cb-enh-disc-audio-keepalive');
	if(!el) {
		el = document.createElement('div');
		el.id = 'cb-enh-disc-audio-keepalive';
		el.style.display = 'none';
		(document.getElementById('cb-enh-disc-overlay') || document.body).appendChild(el);
	}
	return el;
}

function discoverRenderGrid() {
	const grid = document.getElementById('cb-enh-disc-grid');
	const statusEl = document.getElementById('cb-enh-disc-status');
	if(!grid) {
		return;
	}
	discoverStopAllPreviews(true);
	const keepalive = gDiscoverPreviews.size > 0 ? discoverGetAudioKeepalive() : null;
	const keptCardMap = new Map();
	if(keepalive) {
		gDiscoverPreviews.forEach((prev, uname) => {
			if(prev?.video && !prev.video.muted) {
				keepalive.appendChild(prev.video);
				prev.card = null;
				keptCardMap.set(uname, prev);
			}
		});
	}
	discoverUpdateClearButton();
	if(statusEl) {
		let statusTxt = 'Showing ' + gDiscoverFiltered.length + ' of ' + gDiscoverRooms.length + ' live rooms';
		if(gDiscoverQualityProbing) {
			statusTxt += ' · Scanning quality (' + gDiscoverQualityProbeDone + '/' + gDiscoverQualityProbeTotal + ')...';
		}
		statusEl.textContent = statusTxt;
	}
	grid.replaceChildren();
	if(gDiscoverFiltered.length === 0) {
		const empty = document.createElement('div');
		empty.style.cssText = 'grid-column: 1 / -1; text-align:center; padding:40px; color:#94a3b8;';
		empty.textContent = gDiscoverRooms.length === 0 ? 'Click Refresh to load live rooms.' : 'No rooms match your current filters.';
		grid.appendChild(empty);
		return;
	}

	const slice = gDiscoverFiltered.slice(0, gDiscoverRenderLimit);
	const frag = document.createDocumentFragment();
	slice.forEach(r => {
		const card = document.createElement('div');
		card.className = 'cb-enh-disc-card';
		card.dataset.username = r.username;
		const inStage = gStageOrder.includes(r.username);
		const onlineMins = Math.floor(r.secondsOnline / 60);
		const onlineStr = onlineMins >= 60 ? (Math.floor(onlineMins / 60) + 'h ' + (onlineMins % 60) + 'm') : (onlineMins + 'm');

		const thumbWrap = document.createElement('div');
		thumbWrap.className = 'cb-enh-disc-thumb-wrap';
		thumbWrap.style.cursor = 'pointer';
		thumbWrap.title = 'Click to toggle audio';
		const img = document.createElement('img');
		const fallbacks = [
			r.thumb,
			'https://jpeg.live.mmcdn.com/stream?room=' + encodeURIComponent(r.username),
			'https://roomimg.stream.highwebmedia.com/riw/' + encodeURIComponent(r.username) + '.jpg',
			'https://thumb.live.mmcdn.com/riw/' + encodeURIComponent(r.username) + '.jpg'
		].filter((u, i, arr) => u && arr.indexOf(u) === i);
		img.dataset.fbIdx = '0';
		img.src = fallbacks[0];
		img.alt = '';
		img.addEventListener('error', () => {
			const next = (parseInt(img.dataset.fbIdx || '0', 10) || 0) + 1;
			if(next < fallbacks.length) {
				img.dataset.fbIdx = String(next);
				img.src = fallbacks[next];
			}
		});
		thumbWrap.appendChild(img);

		const badges = document.createElement('div');
		badges.className = 'cb-enh-disc-badges';
		if(r.isExtreme) {
			const b = document.createElement('span');
			b.className = 'cb-enh-disc-badge extreme';
			b.textContent = '⚡ ' + (r.qualityLabel || 'Extreme');
			badges.appendChild(b);
		}
		else if(r.isHd) {
			const b = document.createElement('span');
			b.className = 'cb-enh-disc-badge hd';
			b.textContent = r.qualityLabel || 'HD';
			badges.appendChild(b);
		}
		if(r.isNew) {
			const b = document.createElement('span');
			b.className = 'cb-enh-disc-badge new';
			b.textContent = 'NEW';
			badges.appendChild(b);
		}
		const watchStats = watchGetRoomStats(r.username);
		if(watchStats && watchStats.seconds >= 15) {
			const b = document.createElement('span');
			b.className = 'cb-enh-disc-badge watched';
			b.textContent = '⏱ ' + watchFormatDuration(watchStats.seconds);
			b.title = 'Watched ' + watchFormatDuration(watchStats.seconds) + ' (' + (watchStats.visits || 1) + ' visits)';
			badges.appendChild(b);
		}
		thumbWrap.appendChild(badges);

		const liveStatus = document.createElement('div');
		liveStatus.className = 'cb-enh-disc-live-status';
		thumbWrap.appendChild(liveStatus);

		const thumbControls = document.createElement('div');
		thumbControls.className = 'cb-enh-disc-thumb-controls';
		const btnZoom = document.createElement('button');
		btnZoom.type = 'button';
		btnZoom.className = 'cb-enh-disc-icon-btn cb-enh-disc-zoom-btn';
		btnZoom.textContent = '🔍';
		btnZoom.title = 'Hover here for large live preview';
		const btnMute = document.createElement('button');
		btnMute.type = 'button';
		btnMute.className = 'cb-enh-disc-icon-btn cb-enh-disc-mute-btn';
		btnMute.textContent = '🔇';
		btnMute.title = 'Toggle live preview audio (Shift+click for solo)';
		const btnPlay = document.createElement('button');
		btnPlay.type = 'button';
		btnPlay.className = 'cb-enh-disc-icon-btn cb-enh-disc-live-btn';
		btnPlay.textContent = '▶';
		btnPlay.title = 'Start live preview';
		const btnClose = document.createElement('button');
		btnClose.type = 'button';
		btnClose.className = 'cb-enh-disc-icon-btn cb-enh-disc-close-btn';
		btnClose.textContent = '✕';
		btnClose.title = 'Hide stream temporarily';
		thumbControls.append(btnZoom, btnMute, btnPlay, btnClose);

		const body = document.createElement('div');
		body.className = 'cb-enh-disc-card-body';

		const head = document.createElement('div');
		head.className = 'cb-enh-disc-card-head';
		const link = document.createElement('a');
		link.className = 'cb-enh-disc-user';
		link.href = '/' + r.username + '/';
		link.target = '_blank';
		link.textContent = r.username;
		const info = document.createElement('span');
		info.className = 'cb-enh-disc-info';
		const discLoc = formatRoomLocation(r.country, r.location, true);
		info.textContent = [r.numUsers + ' viewers', r.age ? r.age : '', r.gender.toUpperCase(), discLoc, onlineStr].filter(Boolean).join(' · ');
		head.append(link, info);

		const subj = document.createElement('div');
		subj.className = 'cb-enh-disc-subj';
		subj.title = r.subject;
		subj.textContent = r.subject || '—';

		const tagsEl = document.createElement('div');
		tagsEl.className = 'cb-enh-disc-tags';
		r.tags.slice(0, 5).forEach(t => {
			const span = document.createElement('span');
			span.className = 'cb-enh-disc-tag';
			span.dataset.tag = t;
			span.textContent = '#' + t;
			tagsEl.appendChild(span);
		});

		const actions = document.createElement('div');
		actions.className = 'cb-enh-disc-actions';

		const btnStage = document.createElement('button');
		btnStage.type = 'button';
		btnStage.className = 'add-stage' + (inStage ? ' in-stage' : '');
		btnStage.dataset.username = r.username;
		btnStage.textContent = inStage ? '✓ In Stage' : '+ Stage';
		btnStage.title = inStage ? 'Click to remove from Live Stage' : 'Add to Live Stage';

		const btnOpen = document.createElement('a');
		btnOpen.href = '/' + r.username + '/';
		btnOpen.target = '_blank';
		btnOpen.textContent = 'Open';
		actions.append(btnStage, btnOpen);

		if(gDiscoverFilters.sort === 'for_you') {
			const rec = watchScoreRoom(r);
			if(rec.reason) {
				const reasonEl = document.createElement('div');
				reasonEl.className = 'cb-enh-disc-reason';
				reasonEl.textContent = '✨ ' + rec.reason;
				reasonEl.title = rec.reason;
				body.append(head, subj, reasonEl, tagsEl, thumbControls, actions);
			}
			else {
				body.append(head, subj, tagsEl, thumbControls, actions);
			}
		}
		else {
			body.append(head, subj, tagsEl, thumbControls, actions);
		}
		card.append(thumbWrap, body);
		frag.appendChild(card);
	});
	grid.appendChild(frag);

	if(keptCardMap.size > 0) {
		keptCardMap.forEach((prev, uname) => {
			if(!prev.video) {
				return;
			}
			const newCard = grid.querySelector('.cb-enh-disc-card[data-username="' + CSS.escape(uname) + '"]');
			if(newCard) {
				const thumbWrap = newCard.querySelector('.cb-enh-disc-thumb-wrap');
				if(thumbWrap) {
					thumbWrap.appendChild(prev.video);
				}
				prev.card = newCard;
				newCard.classList.add('is-live', 'is-unmuted');
				const btnPlay = newCard.querySelector('.cb-enh-disc-live-btn');
				if(btnPlay) {
					btnPlay.textContent = '⏹';
					btnPlay.classList.add('active');
					btnPlay.title = 'Stop live preview';
				}
				const btnMute = newCard.querySelector('.cb-enh-disc-mute-btn');
				if(btnMute) {
					btnMute.textContent = '🔊';
				}
			}
			if(prev.video.paused) {
				prev.video.play().catch(() => {});
			}
		});
	}

	if(gDiscoverFiltered.length > gDiscoverRenderLimit) {
		const moreBtn = document.createElement('button');
		moreBtn.type = 'button';
		moreBtn.id = 'cb-enh-disc-more';
		moreBtn.className = 'cb-enh-disc-btn';
		moreBtn.style.cssText = 'grid-column: 1 / -1; padding: 10px; margin: 6px 0 12px;';
		moreBtn.textContent = 'Load More (' + (gDiscoverFiltered.length - gDiscoverRenderLimit) + ' remaining)';
		grid.appendChild(moreBtn);
	}
	requestAnimationFrame(discoverSyncAutoPreviews);
}

function discoverOpen() {
	if(gStageOpen && typeof stagePauseAllVideos === 'function') {
		stagePauseAllVideos();
	}
	discoverEnsureStylesAndDOM();
	discoverSyncInputsFromFilters();
	discoverRefreshPresetDropdown();
	discoverUpdateLiveButton();
	discoverUpdateSizeButton();
	gDiscoverOpen = true;
	localStorage.setItem(DISCOVER_OPEN_KEY, '1');
	document.documentElement.classList.add('cb-enh-disc-lock');
	document.body.classList.add('cb-enh-disc-lock');
	document.getElementById('cb-enh-disc-overlay')?.classList.add('open');
	try {
		if(!history.state || !history.state.cbEnhDiscover) {
			history.pushState(Object.assign({}, history.state || {}, { cbEnhDiscover: true }), '');
			gDiscoverHasHistoryState = true;
		}
	}
	catch(_e) {}
	if(gDiscoverRooms.length === 0) {
		discoverFetchRooms();
	}
	else {
		discoverApplyFilters();
	}
}

function discoverClose(fromPopState = false) {
	if(!gDiscoverOpen) {
		return;
	}
	gDiscoverOpen = false;
	localStorage.setItem(DISCOVER_OPEN_KEY, '0');
	gDiscoverQualityProbing = false;
	gDiscoverQualityProbeId++;
	discoverStopAllPreviews();
	discoverStopBigPreview();
	document.documentElement.classList.remove('cb-enh-disc-lock');
	document.body.classList.remove('cb-enh-disc-lock');
	document.getElementById('cb-enh-disc-overlay')?.classList.remove('open');
	if(!fromPopState && gDiscoverHasHistoryState) {
		gDiscoverHasHistoryState = false;
		try {
			if(history.state && history.state.cbEnhDiscover) {
				history.back();
			}
		}
		catch(_e) {}
	}
	else {
		gDiscoverHasHistoryState = false;
	}
	if(gStageOpen && !gTheaterOpen && typeof stageResumeVisibleVideos === 'function') {
		stageResumeVisibleVideos();
	}
}

let gDiscoverInitialized = false;
function initDiscover() {
	if(gDiscoverInitialized || isMultiViewPage()) {
		return;
	}
	gDiscoverInitialized = true;
	gDiscoverSidePreview = localStorage.getItem(DISCOVER_SIDE_PREVIEW_KEY) === '1';
	discoverLoadFilters();
	discoverEnsureStylesAndDOM();
	const discOverlayInit = document.getElementById('cb-enh-disc-overlay');
	const sideToggleInit = document.getElementById('cb-enh-disc-preview-toggle');
	if(discOverlayInit) {
		discOverlayInit.classList.toggle('side-preview-open', gDiscoverSidePreview);
	}
	if(sideToggleInit) {
		sideToggleInit.classList.toggle('active', gDiscoverSidePreview);
	}
	const advOpen = localStorage.getItem(DISCOVER_ADV_OPEN_KEY) === '1';
	if(advOpen) {
		document.getElementById('cb-enh-disc-adv')?.classList.add('open');
		document.getElementById('cb-enh-disc-tagbar')?.classList.add('open');
		document.getElementById('cb-enh-disc-countrybar')?.classList.add('open');
		document.getElementById('cb-enh-disc-qualbar')?.classList.add('open');
		document.getElementById('cb-enh-disc-adv-toggle')?.classList.add('active');
	}
	if(gDiscoverChartsOpen) {
		document.getElementById('cb-enh-disc-charts')?.classList.add('open');
		document.getElementById('cb-enh-disc-charts-toggle')?.classList.add('active');
	}
	document.getElementById('cb-enh-disc-mode-inc')?.classList.toggle('active-inc', gDiscoverTagClickMode === 'inc');
	document.getElementById('cb-enh-disc-mode-exc')?.classList.toggle('active-exc', gDiscoverTagClickMode === 'exc');
	discoverSyncInputsFromFilters();
	discoverRefreshPresetDropdown();

	const bindInput = (id, key, isNumeric = false) => {
		document.getElementById(id)?.addEventListener('input', (e) => {
			gDiscoverFilters[key] = isNumeric ? e.target.value : e.target.value;
			if(key === 'minAge' || key === 'maxAge') {
				gDiscoverFilters.ageRanges = '';
			}
			gDiscoverRenderLimit = 150;
			discoverApplyFilters();
		});
	};
	bindInput('cb-enh-disc-q', 'q');
	bindInput('cb-enh-disc-inc-tags', 'includeTags');
	bindInput('cb-enh-disc-exc-tags', 'excludeTags');
	bindInput('cb-enh-disc-min-v', 'minViewers', true);
	bindInput('cb-enh-disc-max-v', 'maxViewers', true);
	bindInput('cb-enh-disc-min-age', 'minAge', true);
	bindInput('cb-enh-disc-max-age', 'maxAge', true);
	bindInput('cb-enh-disc-country', 'country');
	bindInput('cb-enh-disc-min-online', 'minOnlineMins', true);

	document.getElementById('cb-enh-disc-sort')?.addEventListener('change', (e) => {
		gDiscoverFilters.sort = e.target.value;
		discoverApplyFilters();
	});
	document.getElementById('cb-enh-disc-tag-mode')?.addEventListener('change', (e) => {
		gDiscoverFilters.tagMode = e.target.value;
		discoverApplyFilters();
	});
	document.getElementById('cb-enh-disc-depth')?.addEventListener('change', (e) => {
		gDiscoverFilters.fetchTarget = parseInt(e.target.value, 10) || 500;
		discoverSaveFilters();
		discoverFetchRooms();
	});
	document.getElementById('cb-enh-disc-size-btn')?.addEventListener('change', (e) => {
		const val = e.target.value;
		if(['s', 'm', 'l', 'xl', 'page'].includes(val)) {
			gDiscoverCardSize = val;
			localStorage.setItem(DISCOVER_SIZE_KEY, gDiscoverCardSize);
			discoverUpdateSizeButton();
			if(gDiscoverLiveMode === 'auto') {
				requestAnimationFrame(discoverSyncAutoPreviews);
			}
		}
	});
	document.getElementById('cb-enh-disc-hide-stage')?.addEventListener('change', (e) => {
		gDiscoverFilters.hideInStage = e.target.checked;
		discoverApplyFilters();
	});

	document.getElementById('cb-enh-disc-preset-sel')?.addEventListener('change', (e) => {
		const name = e.target.value;
		if(!name) {
			return;
		}
		const presets = discoverGetPresets();
		if(presets[name]) {
			gDiscoverFilters = Object.assign(discoverDefaultFilters(), presets[name]);
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
		}
	});

	const toggleBubbleTag = (tag, targetMode) => {
		const t = String(tag || '').trim().toLowerCase().replace(/^#/, '');
		if(!t) {
			return;
		}
		const parseList = (str) => str.split(',').map(s => s.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
		let inc = parseList(gDiscoverFilters.includeTags);
		let exc = parseList(gDiscoverFilters.excludeTags);
		if(targetMode === 'exc') {
			inc = inc.filter(x => x !== t);
			if(exc.includes(t)) {
				exc = exc.filter(x => x !== t);
			}
			else {
				exc.push(t);
			}
		}
		else {
			exc = exc.filter(x => x !== t);
			if(inc.includes(t)) {
				inc = inc.filter(x => x !== t);
			}
			else {
				inc.push(t);
			}
		}
		gDiscoverFilters.includeTags = inc.join(', ');
		gDiscoverFilters.excludeTags = exc.join(', ');
		gDiscoverRenderLimit = 150;
		discoverSyncInputsFromFilters();
		discoverApplyFilters();
	};

	const toggleCountryBubble = (code, targetMode) => {
		const c = String(code || '').trim().toUpperCase();
		if(!c) {
			return;
		}
		let { inc, exc } = discoverParseCountryFilter(gDiscoverFilters.country);
		if(targetMode === 'exc') {
			inc = inc.filter(x => x !== c);
			if(exc.includes(c)) {
				exc = exc.filter(x => x !== c);
			}
			else {
				exc.push(c);
			}
		}
		else {
			exc = exc.filter(x => x !== c);
			if(inc.includes(c)) {
				inc = inc.filter(x => x !== c);
			}
			else {
				inc.push(c);
			}
		}
		gDiscoverFilters.country = discoverFormatCountryFilter(inc, exc);
		gDiscoverRenderLimit = 150;
		discoverSyncInputsFromFilters();
		discoverApplyFilters();
	};

	const toggleQualityBubble = (qual, targetMode) => {
		const q = String(qual || '').trim();
		if(!q) {
			return;
		}
		let { inc, exc } = discoverParseQualityFilter(gDiscoverFilters.qualities);
		if(targetMode === 'exc') {
			inc = inc.filter(x => x !== q);
			if(exc.includes(q)) {
				exc = exc.filter(x => x !== q);
			}
			else {
				exc.push(q);
			}
		}
		else {
			exc = exc.filter(x => x !== q);
			if(inc.includes(q)) {
				inc = inc.filter(x => x !== q);
			}
			else {
				inc.push(q);
			}
		}
		gDiscoverFilters.qualities = discoverFormatCountryFilter(inc, exc);
		gDiscoverRenderLimit = 150;
		discoverSyncInputsFromFilters();
		discoverApplyFilters();
	};

	const toggleAgeRange = (minStr, maxStr, targetMode) => {
		const key = discoverNormalizeAgeKey(minStr, maxStr);
		if(!key) {
			gDiscoverFilters.ageRanges = '';
			gDiscoverFilters.minAge = '';
			gDiscoverFilters.maxAge = '';
			gDiscoverRenderLimit = 150;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		let { inc, exc } = discoverParseAgeFilter(gDiscoverFilters.ageRanges);
		if(inc.length === 0 && exc.length === 0 && (gDiscoverFilters.minAge || gDiscoverFilters.maxAge)) {
			const curKey = discoverNormalizeAgeKey(gDiscoverFilters.minAge, gDiscoverFilters.maxAge);
			if(curKey) inc = [curKey];
		}
		if(targetMode === 'exc') {
			inc = inc.filter(x => x !== key);
			if(exc.includes(key)) {
				exc = exc.filter(x => x !== key);
			}
			else {
				exc.push(key);
			}
		}
		else {
			exc = exc.filter(x => x !== key);
			if(inc.includes(key)) {
				inc = inc.filter(x => x !== key);
			}
			else {
				inc.push(key);
			}
		}
		gDiscoverFilters.ageRanges = discoverFormatCountryFilter(inc, exc);
		if(inc.length === 1 && exc.length === 0) {
			const b = discoverParseAgeRangeBounds(inc[0]);
			gDiscoverFilters.minAge = b.min !== null ? String(b.min) : '';
			gDiscoverFilters.maxAge = b.max !== null ? String(b.max) : '';
		}
		else {
			gDiscoverFilters.minAge = '';
			gDiscoverFilters.maxAge = '';
		}
		gDiscoverRenderLimit = 150;
		discoverSyncInputsFromFilters();
		discoverApplyFilters();
	};

	window.addEventListener('popstate', () => {
		if(gDiscoverOpen) {
			discoverClose(true);
		}
	});

	document.addEventListener('keydown', (e) => {
		if(gDiscoverOpen && !gTheaterOpen && e.key === 'Escape') {
			e.preventDefault();
			discoverClose();
		}
	});

	document.addEventListener('contextmenu', (e) => {
		if(!gDiscoverOpen) {
			return;
		}
		const bubble = e.target.closest('.cb-enh-disc-bubble[data-tag]');
		if(bubble) {
			e.preventDefault();
			toggleBubbleTag(bubble.dataset.tag, 'exc');
			return;
		}
		const countryBubble = e.target.closest('.cb-enh-disc-bubble[data-country]');
		if(countryBubble) {
			e.preventDefault();
			toggleCountryBubble(countryBubble.dataset.country, 'exc');
			return;
		}
		const qualBubble = e.target.closest('.cb-enh-disc-bubble[data-qual]');
		if(qualBubble) {
			e.preventDefault();
			toggleQualityBubble(qualBubble.dataset.qual, 'exc');
			return;
		}
		const agePill = e.target.closest('.cb-enh-disc-age-pill[data-min]');
		if(agePill && (agePill.dataset.min || agePill.dataset.max)) {
			e.preventDefault();
			toggleAgeRange(agePill.dataset.min || '', agePill.dataset.max || '', 'exc');
			return;
		}
		const chartAge = e.target.closest('[data-chart-age]');
		if(chartAge) {
			e.preventDefault();
			const [mn, mx] = String(chartAge.dataset.chartAge || '').split('-');
			toggleAgeRange(mn || '', mx || '', 'exc');
			return;
		}
		const chartCountry = e.target.closest('[data-chart-country]');
		if(chartCountry && chartCountry.dataset.chartCountry) {
			e.preventDefault();
			toggleCountryBubble(chartCountry.dataset.chartCountry, 'exc');
			return;
		}
		const chartQual = e.target.closest('[data-chart-qual]');
		if(chartQual && chartQual.dataset.chartQual) {
			e.preventDefault();
			toggleQualityBubble(chartQual.dataset.chartQual, 'exc');
		}
	});

	document.addEventListener('click', (e) => {
		if(e.target.closest('#cb-enh-discover-pill')) {
			if(gDiscoverOpen) {
				discoverClose();
			}
			else {
				discoverOpen();
			}
			return;
		}
		if(!gDiscoverOpen) {
			return;
		}
		if(e.target.closest('#cb-enh-disc-close')) {
			discoverClose();
			return;
		}
		if(e.target.closest('#cb-enh-disc-stats')) {
			watchStatsOpen();
			return;
		}
		if(e.target.closest('#cb-enh-disc-refresh')) {
			discoverFetchRooms();
			return;
		}
		if(e.target.closest('#cb-enh-disc-live-toggle')) {
			const order = ['auto', 'hover', 'off'];
			gDiscoverLiveMode = order[(order.indexOf(gDiscoverLiveMode) + 1) % order.length];
			localStorage.setItem(DISCOVER_LIVE_MODE_KEY, gDiscoverLiveMode);
			discoverUpdateLiveButton();
			discoverStopAllPreviews();
			if(gDiscoverLiveMode === 'auto') {
				requestAnimationFrame(discoverSyncAutoPreviews);
			}
			return;
		}
		if(e.target.closest('#cb-enh-disc-hover-close')) {
			discoverStopBigPreview('hover');
			return;
		}
		if(gDiscoverBigPreview.mode === 'hover' && !e.target.closest('#cb-enh-disc-hover-pop, .cb-enh-disc-zoom-btn')) {
			discoverStopBigPreview('hover');
		}
		if(e.target.closest('#cb-enh-disc-preview-toggle, #cb-enh-disc-side-close')) {
			gDiscoverSidePreview = e.target.closest('#cb-enh-disc-side-close') ? false : !gDiscoverSidePreview;
			localStorage.setItem(DISCOVER_SIDE_PREVIEW_KEY, gDiscoverSidePreview ? '1' : '0');
			document.getElementById('cb-enh-disc-overlay')?.classList.toggle('side-preview-open', gDiscoverSidePreview);
			document.getElementById('cb-enh-disc-preview-toggle')?.classList.toggle('active', gDiscoverSidePreview);
			if(!gDiscoverSidePreview) {
				discoverStopBigPreview('side');
			}
			if(gDiscoverLiveMode === 'auto') {
				setTimeout(() => {
					if(gDiscoverOpen && gDiscoverLiveMode === 'auto') {
						discoverSyncAutoPreviews();
					}
				}, 60);
			}
			return;
		}
		const bigMuteBtn = e.target.closest('#cb-enh-disc-side-mute, #cb-enh-disc-hover-mute');
		if(bigMuteBtn) {
			const mode = bigMuteBtn.id.includes('hover') ? 'hover' : 'side';
			const video = document.getElementById(`cb-enh-disc-${mode}-video`);
			if(video) {
				video.muted = !video.muted;
				if(!video.muted && video.volume === 0) {
					video.volume = 1;
				}
				if(!video.muted) {
					gDiscoverPreviews.forEach((other) => {
						if(other.video && !other.video.muted) {
							other.video.muted = true;
						}
					});
					document.querySelectorAll('.cb-enh-disc-mute-btn.unmuted').forEach((b) => {
						b.classList.remove('unmuted');
						b.textContent = '🔇';
					});
				}
				if(mode === 'side') {
					gDiscoverBigPreview.sideMuted = video.muted;
					localStorage.setItem(DISCOVER_SIDE_MUTED_KEY, video.muted ? '1' : '0');
				}
				discoverSyncBigPreviewButtons(mode);
			}
			return;
		}
		const bigStageBtn = e.target.closest('#cb-enh-disc-side-stage, #cb-enh-disc-hover-stage');
		if(bigStageBtn) {
			const mode = bigStageBtn.id.includes('hover') ? 'hover' : 'side';
			const uname = gDiscoverBigPreview.username;
			if(uname && typeof stageGetRoomIndex === 'function') {
				if(stageGetRoomIndex(uname) !== -1) {
					stageRemoveRoom(uname);
				}
				else {
					stageAddRoom(uname, false);
				}
				discoverSyncBigPreviewButtons(mode);
				discoverSyncStageButtons();
			}
			return;
		}
		const bigWatchBtn = e.target.closest('#cb-enh-disc-side-watch, #cb-enh-disc-hover-watch');
		if(bigWatchBtn) {
			const uname = gDiscoverBigPreview.username;
			if(uname) {
				roomTheaterOpen(uname);
			}
			return;
		}
		if(e.target.closest('#cb-enh-disc-clear-all')) {
			gDiscoverFilters = discoverDefaultFilters();
			gDiscoverRenderLimit = 150;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-disc-top-btn')) {
			const grid = document.getElementById('cb-enh-disc-grid');
			if(grid) {
				grid.scrollTo({ top: 0, behavior: 'smooth' });
			}
			return;
		}
		if(e.target.closest('#cb-enh-disc-adv-toggle')) {
			const adv = document.getElementById('cb-enh-disc-adv');
			const tagbar = document.getElementById('cb-enh-disc-tagbar');
			const countrybar = document.getElementById('cb-enh-disc-countrybar');
			const qualbar = document.getElementById('cb-enh-disc-qualbar');
			const btn = document.getElementById('cb-enh-disc-adv-toggle');
			const isOpen = adv?.classList.toggle('open');
			tagbar?.classList.toggle('open', Boolean(isOpen));
			countrybar?.classList.toggle('open', Boolean(isOpen));
			qualbar?.classList.toggle('open', Boolean(isOpen));
			btn?.classList.toggle('active', Boolean(isOpen));
			localStorage.setItem(DISCOVER_ADV_OPEN_KEY, isOpen ? '1' : '0');
			return;
		}
		if(e.target.closest('#cb-enh-disc-charts-toggle')) {
			gDiscoverChartsOpen = !gDiscoverChartsOpen;
			localStorage.setItem(DISCOVER_CHARTS_OPEN_KEY, gDiscoverChartsOpen ? '1' : '0');
			document.getElementById('cb-enh-disc-charts')?.classList.toggle('open', gDiscoverChartsOpen);
			document.getElementById('cb-enh-disc-charts-toggle')?.classList.toggle('active', gDiscoverChartsOpen);
			if(gDiscoverChartsOpen) {
				discoverRenderCharts();
			}
			return;
		}
		const agePill = e.target.closest('.cb-enh-disc-age-pill');
		if(agePill) {
			if(agePill.dataset.custom === '1') {
				document.getElementById('cb-enh-disc-min-age')?.focus();
				return;
			}
			toggleAgeRange(agePill.dataset.min || '', agePill.dataset.max || '', e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		const chartAge = e.target.closest('[data-chart-age]');
		if(chartAge) {
			const [mn, mx] = String(chartAge.dataset.chartAge || '').split('-');
			toggleAgeRange(mn || '', mx || '', e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		const chartCountry = e.target.closest('[data-chart-country]');
		if(chartCountry && chartCountry.dataset.chartCountry) {
			toggleCountryBubble(chartCountry.dataset.chartCountry, e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		const chartQual = e.target.closest('[data-chart-qual]');
		if(chartQual && chartQual.dataset.chartQual) {
			toggleQualityBubble(chartQual.dataset.chartQual, e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		const chartGender = e.target.closest('[data-chart-gender]');
		if(chartGender && chartGender.dataset.chartGender) {
			const g = chartGender.dataset.chartGender;
			if(gDiscoverFilters.genders.includes(g)) {
				if(gDiscoverFilters.genders.length > 1) {
					gDiscoverFilters.genders = gDiscoverFilters.genders.filter(x => x !== g);
				}
			}
			else {
				gDiscoverFilters.genders.push(g);
			}
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		const genderBtn = e.target.closest('#cb-enh-disc-genders button[data-gender]');
		if(genderBtn) {
			const g = genderBtn.dataset.gender;
			if(gDiscoverFilters.genders.includes(g)) {
				gDiscoverFilters.genders = gDiscoverFilters.genders.filter(x => x !== g);
			}
			else {
				gDiscoverFilters.genders.push(g);
			}
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-disc-hd')) {
			gDiscoverFilters.hdOnly = !gDiscoverFilters.hdOnly;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-disc-new')) {
			gDiscoverFilters.newOnly = !gDiscoverFilters.newOnly;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-disc-pub')) {
			gDiscoverFilters.publicOnly = !gDiscoverFilters.publicOnly;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-disc-preset-save')) {
			const name = prompt('Save filter preset as:');
			if(name && name.trim()) {
				const presets = discoverGetPresets();
				presets[name.trim()] = Object.assign({}, gDiscoverFilters);
				discoverSavePresets(presets);
				discoverRefreshPresetDropdown();
				const sel = document.getElementById('cb-enh-disc-preset-sel');
				if(sel) {
					sel.value = name.trim();
				}
			}
			return;
		}
		if(e.target.closest('#cb-enh-disc-preset-del')) {
			const sel = document.getElementById('cb-enh-disc-preset-sel');
			const name = sel?.value;
			if(name) {
				const presets = discoverGetPresets();
				delete presets[name];
				discoverSavePresets(presets);
				discoverRefreshPresetDropdown();
			}
			return;
		}
		if(e.target.closest('#cb-enh-disc-reset')) {
			gDiscoverDismissed.clear();
			gDiscoverFilters = discoverDefaultFilters();
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-disc-restore-hidden')) {
			gDiscoverDismissed.clear();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-disc-send-stage')) {
			const topRooms = gDiscoverFiltered.slice(0, stageGetMaxSlots()).map(r => r.username);
			if(topRooms.length > 0) {
				stageClearAll();
				topRooms.forEach(u => stageAddRoom(u, false));
				discoverClose(true);
				stageOpen();
			}
			return;
		}
		if(e.target.closest('#cb-enh-disc-rand-stage')) {
			const randRooms = stageShuffleArray(gDiscoverFiltered.map(r => r.username)).slice(0, stageGetMaxSlots());
			if(randRooms.length > 0) {
				stageClearAll();
				randRooms.forEach(u => stageAddRoom(u, false));
				discoverClose(true);
				stageOpen();
			}
			return;
		}
		if(e.target.closest('#cb-enh-disc-open-stage')) {
			discoverClose(true);
			stageOpen();
			return;
		}
		if(e.target.closest('#cb-enh-disc-more')) {
			gDiscoverRenderLimit += 150;
			discoverRenderGrid();
			return;
		}
		if(e.target.closest('#cb-enh-disc-mode-inc')) {
			gDiscoverTagClickMode = 'inc';
			localStorage.setItem(DISCOVER_TAG_MODE_KEY, 'inc');
			document.getElementById('cb-enh-disc-mode-inc')?.classList.add('active-inc');
			document.getElementById('cb-enh-disc-mode-exc')?.classList.remove('active-exc');
			return;
		}
		if(e.target.closest('#cb-enh-disc-mode-exc')) {
			gDiscoverTagClickMode = 'exc';
			localStorage.setItem(DISCOVER_TAG_MODE_KEY, 'exc');
			document.getElementById('cb-enh-disc-mode-exc')?.classList.add('active-exc');
			document.getElementById('cb-enh-disc-mode-inc')?.classList.remove('active-inc');
			return;
		}
		if(e.target.closest('#cb-enh-disc-clear-tags')) {
			gDiscoverFilters.includeTags = '';
			gDiscoverFilters.excludeTags = '';
			gDiscoverRenderLimit = 150;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		const chipEl = e.target.closest('.cb-enh-disc-chip[data-tag]');
		if(chipEl) {
			toggleBubbleTag(chipEl.dataset.tag, chipEl.dataset.kind === 'exc' ? 'exc' : 'inc');
			return;
		}
		const bubbleEl = e.target.closest('.cb-enh-disc-bubble[data-tag]');
		if(bubbleEl) {
			toggleBubbleTag(bubbleEl.dataset.tag, e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		const countryBubbleEl = e.target.closest('.cb-enh-disc-bubble[data-country]');
		if(countryBubbleEl) {
			toggleCountryBubble(countryBubbleEl.dataset.country, e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		if(e.target.closest('#cb-enh-disc-clear-countries')) {
			gDiscoverFilters.country = '';
			gDiscoverRenderLimit = 150;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		const qualBubbleEl = e.target.closest('.cb-enh-disc-bubble[data-qual]');
		if(qualBubbleEl) {
			toggleQualityBubble(qualBubbleEl.dataset.qual, e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		if(e.target.closest('#cb-enh-disc-clear-quals')) {
			gDiscoverFilters.qualities = '';
			gDiscoverRenderLimit = 150;
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		const tagEl = e.target.closest('.cb-enh-disc-tag[data-tag]');
		if(tagEl) {
			toggleBubbleTag(tagEl.dataset.tag, e.shiftKey ? 'exc' : gDiscoverTagClickMode);
			return;
		}
		const closeCardBtn = e.target.closest('.cb-enh-disc-close-btn');
		if(closeCardBtn) {
			const card = closeCardBtn.closest('.cb-enh-disc-card[data-username]');
			const uname = card?.dataset.username;
			if(card && uname) {
				discoverStopPreview(uname);
				gDiscoverDismissed.add(uname);
				gDiscoverFiltered = gDiscoverFiltered.filter(r => r.username !== uname);
				card.remove();
				const statusEl = document.getElementById('cb-enh-disc-status');
				if(statusEl) {
					statusEl.textContent = 'Showing ' + gDiscoverFiltered.length + ' of ' + gDiscoverRooms.length + ' live rooms';
				}
				discoverUpdateClearButton();
				if(gDiscoverLiveMode === 'auto') {
					requestAnimationFrame(discoverSyncAutoPreviews);
				}
			}
			return;
		}
		const liveBtn = e.target.closest('.cb-enh-disc-live-btn');
		if(liveBtn) {
			const card = liveBtn.closest('.cb-enh-disc-card[data-username]');
			const uname = card?.dataset.username;
			if(card && uname) {
				if(gDiscoverPreviews.has(uname)) {
					discoverStopPreview(uname);
				}
				else {
					discoverStartPreview(card, uname, true);
				}
			}
			return;
		}
		const zoomClickBtn = e.target.closest('.cb-enh-disc-zoom-btn');
		if(zoomClickBtn) {
			const card = zoomClickBtn.closest('.cb-enh-disc-card[data-username]');
			const uname = card?.dataset.username;
			if(card && uname) {
				if(gDiscoverBigPreview.mode === 'hover' && gDiscoverBigPreview.username === uname) {
					discoverStopBigPreview('hover');
				}
				else {
					const roomObj = gDiscoverRooms.find(r => r.username === uname) || { username: uname };
					discoverStartBigPreview('hover', roomObj);
					discoverPositionHoverPop(card);
				}
			}
			return;
		}
		const thumbClick = e.target.closest('.cb-enh-disc-thumb-wrap');
		if(thumbClick && !e.target.closest('.cb-enh-disc-icon-btn')) {
			const card = thumbClick.closest('.cb-enh-disc-card[data-username]');
			const uname = card?.dataset.username;
			if(uname && typeof roomTheaterOpen === 'function') {
				roomTheaterOpen(uname);
			}
			return;
		}
		const audioBtn = e.target.closest('.cb-enh-disc-mute-btn');
		if(audioBtn) {
			const card = audioBtn.closest('.cb-enh-disc-card[data-username]');
			const uname = card?.dataset.username;
			if(card && uname) {
				if(!gDiscoverPreviews.has(uname)) {
					discoverStartPreview(card, uname, true);
					setTimeout(() => {
						const prev = gDiscoverPreviews.get(uname);
						if(prev?.video && prev.video.muted) {
							discoverTogglePreviewAudio(uname, e.shiftKey);
						}
					}, 250);
				}
				else {
					discoverTogglePreviewAudio(uname, e.shiftKey);
				}
			}
			return;
		}
		const addBtn = e.target.closest('.cb-enh-disc-actions .add-stage[data-username]');
		if(addBtn) {
			const uname = addBtn.dataset.username;
			if(uname) {
				if(gStageOrder.includes(uname)) {
					stageRemoveRoom(uname);
				}
				else {
					stageAddRoom(uname, false);
				}
				discoverSyncStageButtons();
				if(gDiscoverFilters.hideInStage) {
					discoverApplyFilters();
				}
			}
			return;
		}
	});

	const discGrid = document.getElementById('cb-enh-disc-grid');
	if(discGrid) {
		let hoverCard = null;
		let bigHoverCard = null;
		discGrid.addEventListener('mouseover', (e) => {
			if(!gDiscoverOpen) {
				return;
			}
			const card = e.target.closest('.cb-enh-disc-card[data-username]');

			if(gDiscoverSidePreview && card && card.dataset.username && card !== bigHoverCard) {
				bigHoverCard = card;
				if(gDiscoverBigPreview.hoverTimer) {
					clearTimeout(gDiscoverBigPreview.hoverTimer);
				}
				const uname = card.dataset.username;
				gDiscoverBigPreview.hoverTimer = setTimeout(() => {
					gDiscoverBigPreview.hoverTimer = null;
					if(gDiscoverOpen && gDiscoverSidePreview && bigHoverCard === card) {
						const roomObj = gDiscoverRooms.find(r => r.username === uname) || { username: uname };
						discoverStartBigPreview('side', roomObj);
					}
				}, 120);
			}

			if(gDiscoverLiveMode !== 'hover') {
				return;
			}
			if(card === hoverCard) {
				return;
			}
			if(hoverCard && hoverCard.dataset.username) {
				const oldPrev = gDiscoverPreviews.get(hoverCard.dataset.username);
				if(oldPrev && !oldPrev.manual && !(oldPrev.video && !oldPrev.video.muted)) {
					discoverStopPreview(hoverCard.dataset.username);
				}
			}
			hoverCard = card;
			if(gDiscoverHoverTimer) {
				clearTimeout(gDiscoverHoverTimer);
				gDiscoverHoverTimer = null;
			}
			if(card && card.dataset.username) {
				const uname = card.dataset.username;
				gDiscoverHoverTimer = setTimeout(() => {
					if(gDiscoverOpen && gDiscoverLiveMode === 'hover' && hoverCard === card) {
						discoverStartPreview(card, uname, false);
					}
				}, 120);
			}
		});
		discGrid.addEventListener('mouseleave', () => {
			bigHoverCard = null;
			if(gDiscoverBigPreview.hoverTimer) {
				clearTimeout(gDiscoverBigPreview.hoverTimer);
				gDiscoverBigPreview.hoverTimer = null;
			}
			if(gDiscoverHoverTimer) {
				clearTimeout(gDiscoverHoverTimer);
				gDiscoverHoverTimer = null;
			}
			if(hoverCard && hoverCard.dataset.username) {
				const oldPrev = gDiscoverPreviews.get(hoverCard.dataset.username);
				if(oldPrev && !oldPrev.manual && !(oldPrev.video && !oldPrev.video.muted)) {
					discoverStopPreview(hoverCard.dataset.username);
				}
			}
			hoverCard = null;
		});
		discGrid.addEventListener('scroll', () => {
			const topBtn = document.getElementById('cb-enh-disc-top-btn');
			if(topBtn) {
				topBtn.style.display = discGrid.scrollTop > 400 ? 'inline-block' : 'none';
			}
			if(gDiscoverLiveMode === 'auto') {
				if(gDiscoverScrollTimer) {
					clearTimeout(gDiscoverScrollTimer);
				}
				gDiscoverScrollTimer = setTimeout(() => {
					gDiscoverScrollTimer = null;
					discoverSyncAutoPreviews();
				}, 50);
			}
		});
		window.addEventListener('resize', () => {
			if(gDiscoverOpen && gDiscoverLiveMode === 'auto') {
				if(gDiscoverScrollTimer) {
					clearTimeout(gDiscoverScrollTimer);
				}
				gDiscoverScrollTimer = setTimeout(() => {
					gDiscoverScrollTimer = null;
					discoverSyncAutoPreviews();
				}, 150);
			}
		});
	}

	document.addEventListener('keydown', (e) => {
		if(e.key === 'Escape' && gDiscoverOpen && !gTheaterOpen) {
			discoverClose();
		}
	});
}

// === Room Theater Modal (Full-Resolution Stream + Integrated Chat) ===
const THEATER_CHAT_KEY = 'cb-enh-theater-chat';
let gTheaterOpen = false;
let gTheaterRoom = null;
let gTheaterHls = null;
let gTheaterReq = null;
let gTheaterChatVisible = localStorage.getItem(THEATER_CHAT_KEY) === '1';
let gTheaterIframeObserver = null;
let gTheaterIframeFallbackTimer = null;

function roomTheaterEnsureDOM() {
	if(document.getElementById('cb-enh-theater-overlay')) {
		return;
	}
	addStyle(`
		#cb-enh-theater-overlay {
			display: none; position: fixed; inset: 0; width: 100%; height: 100%; max-height: 100%; z-index: 99998;
			background: #020617; flex-direction: column; color: #f8fafc; box-sizing: border-box;
			font-family: system-ui, -apple-system, sans-serif; overflow: hidden;
		}
		#cb-enh-theater-overlay.open { display: flex; }
		#cb-enh-theater-bar {
			display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 10px; flex: 0 0 auto;
			padding: 6px 12px; background: #0f172a; border-bottom: 1px solid #1e293b;
			box-sizing: border-box; max-width: 100%;
		}
		#cb-enh-theater-left { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; min-width: 80px; flex: 0 1 auto; max-width: 240px; }
		#cb-enh-theater-title { font-size: 15px; font-weight: 700; color: #60a5fa; text-decoration: none; word-break: break-word; }
		#cb-enh-theater-title:hover { text-decoration: underline; }
		#cb-enh-theater-location {
			display: none; font-size: 12px; color: #cbd5e1; background: #1e293b;
			border: 1px solid #334155; border-radius: 5px; padding: 2px 7px; white-space: nowrap;
		}
		#cb-enh-theater-status { font-size: 12px; color: #94a3b8; }
		#cb-enh-theater-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; flex: 1 1 260px; min-width: 0; }
		.cb-radar-sys-btns {
			display: inline-flex; flex-wrap: nowrap; align-items: center; gap: 6px; flex: 0 0 auto;
		}
		@media (max-width: 1180px) {
			#cb-enh-theater-actions { order: 3; flex: 1 1 100%; justify-content: flex-start; }
		}
		#cb-enh-theater-audio-flash {
			position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) scale(0.92);
			background: rgba(15, 23, 42, 0.86); color: #f8fafc; border: 1px solid #475569;
			border-radius: 999px; padding: 10px 18px; font-size: 15px; font-weight: 700;
			pointer-events: none; opacity: 0; transition: opacity 0.16s ease, transform 0.16s ease;
			z-index: 4;
		}
		#cb-enh-theater-audio-flash.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
		.cb-enh-theater-btn {
			background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
			border-radius: 6px; padding: 5px 10px; font-size: 12px; font-weight: 600;
			cursor: pointer; text-decoration: none;
		}
		.cb-enh-theater-btn:hover { background: #334155; }
		.cb-enh-theater-btn:disabled { opacity: 0.4; cursor: default; pointer-events: none; }
		.cb-enh-theater-btn.active { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-theater-btn.unmuted { background: #065f46; border-color: #22c55e; color: #86efac; }
		.cb-enh-theater-btn.in-stage { background: #065f46; border-color: #10b981; color: #d1fae5; }
		.cb-enh-theater-btn.danger { background: #991b1b; border-color: #f87171; color: #fff; }
		#cb-enh-theater-body {
			flex: 1 1 0; min-height: 0; display: flex; overflow: hidden;
		}
		#cb-enh-theater-video-wrap {
			flex: 1 1 0; min-width: 0; position: relative; background: #000;
			display: flex; align-items: center; justify-content: center; cursor: pointer;
		}
		#cb-enh-theater-video {
			width: 100%; height: 100%; object-fit: contain; background: #000; cursor: pointer;
		}
		#cb-enh-theater-video-status {
			position: absolute; padding: 8px 14px; border-radius: 8px;
			background: rgba(15, 23, 42, 0.88); color: #e2e8f0; font-size: 13px; font-weight: 600;
			pointer-events: none;
		}
		#cb-enh-theater-chat-wrap {
			width: 400px; max-width: 42vw; flex: 0 0 auto; display: flex; flex-direction: column;
			background: #0b1120; border-left: 1px solid #1e293b; position: relative;
		}
		#cb-enh-theater-overlay.chat-hidden #cb-enh-theater-chat-wrap { display: none; }
		#cb-enh-theater-iframe {
			width: 100%; height: 100%; border: none; background: #0b1120;
		}
		#cb-enh-theater-chat-loading {
			position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
			color: #94a3b8; font-size: 12px; pointer-events: none; background: #0b1120;
		}
		#cb-enh-theater-chat-fallback {
			position: absolute; inset: 0; display: none; flex-direction: column; gap: 12px;
			padding: 16px; background: #0b1120; color: #e2e8f0; overflow-y: auto;
		}
		#cb-enh-theater-chat-fallback.show { display: flex; }
		.cb-enh-theater-chat-card {
			background: #0f172a; border: 1px solid #1e293b; border-radius: 10px;
			padding: 12px; display: flex; flex-direction: column; gap: 8px;
		}
		.cb-enh-theater-chat-card h4 {
			margin: 0; font-size: 13px; color: #60a5fa; font-weight: 700;
		}
		.cb-enh-theater-chat-card p {
			margin: 0; font-size: 12px; color: #cbd5e1; line-height: 1.45;
		}
		.cb-enh-theater-chat-note {
			font-size: 11px; color: #94a3b8; line-height: 1.4;
		}
		@media (max-width: 900px) {
			#cb-enh-theater-body { flex-direction: column; }
			#cb-enh-theater-chat-wrap { width: 100%; max-width: 100%; height: 42vh; border-left: none; border-top: 1px solid #1e293b; }
		}
		#cb-enh-theater-picker {
			display: none; position: fixed; top: 52px; left: 12px; right: 12px; bottom: 12px;
			width: auto; height: auto; z-index: 2147483646;
			background: rgba(10, 15, 28, 0.97); border: 1px solid #334155; border-radius: 12px;
			box-shadow: 0 24px 60px rgba(0,0,0,0.75); backdrop-filter: blur(10px);
			flex-direction: column; overflow: hidden;
		}
		#cb-enh-theater-picker.open { display: flex; }
		.cb-theater-pick-head {
			display: flex; align-items: center; justify-content: space-between; gap: 8px;
			padding: 10px 14px; border-bottom: 1px solid #1e293b; background: #020617; flex: 0 0 auto;
		}
		.cb-theater-pick-tabs { display: flex; align-items: center; gap: 6px; }
		#cb-enh-theater-picker-grid {
			flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
			display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
			grid-auto-rows: max-content; align-content: start;
			gap: 14px; padding: 14px;
		}
		.cb-theater-pick-card {
			background: #0f172a; border: 1px solid #1e293b; border-radius: 8px; overflow: hidden;
			cursor: pointer; display: flex; flex-direction: column; transition: border-color 0.12s;
		}
		.cb-theater-pick-card:hover { border-color: #60a5fa; }
		.cb-theater-pick-card.active { border-color: #22c55e; box-shadow: 0 0 0 1px rgba(34,197,94,0.45); }
		.cb-theater-pick-thumb {
			position: relative; width: 100%; height: 175px; background: #020617; overflow: hidden;
		}
		.cb-theater-pick-thumb img, .cb-theater-pick-thumb video {
			position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
		}
		.cb-theater-pick-thumb video { opacity: 0; transition: opacity 0.15s; }
		.cb-theater-pick-thumb video.is-playing { opacity: 1; }
		.cb-theater-pick-badge {
			position: absolute; top: 5px; left: 5px; z-index: 2; font-size: 10px; font-weight: 700;
			background: rgba(22,163,74,0.9); color: #fff; padding: 1px 6px; border-radius: 4px;
		}
		.cb-theater-pick-meta {
			padding: 6px 8px; display: flex; justify-content: space-between; align-items: center;
			gap: 6px; font-size: 11px; color: #cbd5e1;
		}
	`);

	document.body.insertAdjacentHTML('beforeend', `
		<div id="cb-enh-theater-overlay">
			<div id="cb-enh-theater-bar">
				<div id="cb-enh-theater-left">
					<a id="cb-enh-theater-title" href="#" target="_blank" rel="noopener">Room</a>
					<span id="cb-enh-theater-location"></span>
					<span id="cb-enh-theater-status">Connecting...</span>
				</div>
				<div id="cb-enh-theater-actions">
					<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-prev-btn" title="Previous Stage Camera (←)" style="display:none;">◀ Prev</button>
					<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-browse-btn" title="Browse live streams popup" style="display:none;">☷ Streams</button>
					<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-next-btn" title="Next Stage Camera (→)" style="display:none;">Next ▶</button>
					<select id="cb-enh-theater-quality" class="cb-enh-theater-btn" title="Stream Resolution">
						<option value="-1">Quality: Auto (Max)</option>
					</select>
					<button type="button" class="cb-enh-theater-btn unmuted" id="cb-enh-theater-mute-btn" title="Toggle Audio (M)">🔊 Audio</button>
					<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-stage-btn">+ Stage</button>
					<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-open-discover-btn" title="Go to Discover">🔍 Discover</button>
					<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-open-stage-btn" title="Go to Live Stage">🎬 Stage</button>
					<button type="button" class="cb-enh-theater-btn active" id="cb-enh-theater-chat-toggle">Chat: On</button>
					<a class="cb-enh-theater-btn" id="cb-enh-theater-open-link" href="#" target="_blank" rel="noopener">Open Tab</a>
					<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-settings" title="Global Settings &amp; User Guide">⚙</button>
					<span class="cb-radar-sys-btns">
						<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-fullscreen" title="Toggle Fullscreen">Fullscreen</button>
						<button type="button" class="cb-enh-theater-btn danger" id="cb-enh-theater-close" title="Return (Esc)">✕ Back</button>
					</span>
				</div>
			</div>
			<div id="cb-enh-theater-body">
				<div id="cb-enh-theater-video-wrap" title="Click video to toggle audio">
					<video id="cb-enh-theater-video" autoplay playsinline></video>
					<div id="cb-enh-theater-video-status">Connecting...</div>
					<div id="cb-enh-theater-audio-flash"></div>
				</div>
				<div id="cb-enh-theater-chat-wrap">
					<div id="cb-enh-theater-chat-loading">Loading room chat...</div>
					<iframe id="cb-enh-theater-iframe" src="about:blank"></iframe>
					<div id="cb-enh-theater-chat-fallback">
						<div class="cb-enh-theater-chat-card">
							<h4>💬 Room Info &amp; Chat</h4>
							<p id="cb-enh-theater-fb-subject">Loading room details...</p>
							<p id="cb-enh-theater-fb-meta" style="color:#94a3b8;"></p>
							<p id="cb-enh-theater-fb-rules" style="color:#fbbf24; display:none;"></p>
						</div>
						<div class="cb-enh-theater-chat-card">
							<h4>Embed Blocked by Chaturbate</h4>
							<p class="cb-enh-theater-chat-note">Chaturbate sends <code>X-Frame-Options: DENY</code> on room pages, which prevents browsers from loading room chat inside an iframe.</p>
							<button type="button" class="cb-enh-theater-btn active" id="cb-enh-theater-popout-chat">💬 Popout Room Chat</button>
							<a class="cb-enh-theater-btn" id="cb-enh-theater-fb-open-tab" href="#" target="_blank" rel="noopener" style="text-align:center;">↗ Open Full Room Tab</a>
						</div>
					</div>
				</div>
			</div>
			<div id="cb-enh-theater-picker">
				<div class="cb-theater-pick-head">
					<div class="cb-theater-pick-tabs">
						<span style="font-size:13px;font-weight:700;color:#f8fafc;">Switch Stream</span>
						<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-pick-stage">Stage</button>
						<button type="button" class="cb-enh-theater-btn" id="cb-enh-theater-pick-disc">Discover</button>
					</div>
					<button type="button" class="cb-enh-theater-btn danger" id="cb-enh-theater-picker-close">✕</button>
				</div>
				<div id="cb-enh-theater-picker-grid"></div>
			</div>
		</div>
	`);
}

const THEATER_PICKER_SOURCE_KEY = 'cb-enh-theater-picker-source';
const THEATER_PICKER_OPEN_KEY = 'cb-enh-theater-picker-open';
const THEATER_STATE_KEY = 'cb-enh-theater-state';
let gTheaterPickerOpen = false;
let gTheaterPickerSource = localStorage.getItem(THEATER_PICKER_SOURCE_KEY) === 'discover' ? 'discover' : 'stage';
const gTheaterPickerPreviews = new Map();

function roomTheaterPickerStopAll() {
	gTheaterPickerPreviews.forEach((entry) => {
		try { entry.req?.abort?.(); } catch(_e) {}
		try {
			if(entry.hls) {
				entry.hls.stopLoad();
				entry.hls.detachMedia();
				entry.hls.destroy();
			}
		} catch(_e) {}
	});
	gTheaterPickerPreviews.clear();
}

function roomTheaterPickerClose() {
	gTheaterPickerOpen = false;
	localStorage.setItem(THEATER_PICKER_OPEN_KEY, '0');
	roomTheaterPickerStopAll();
	document.getElementById('cb-enh-theater-picker')?.classList.remove('open');
	document.getElementById('cb-enh-theater-browse-btn')?.classList.remove('active');
}

function roomTheaterPickerStartPreview(card, uname) {
	if(!gTheaterPickerOpen || !card || !uname || gTheaterPickerPreviews.has(uname)) {
		return;
	}
	const video = card.querySelector('video');
	if(!video) return;
	const entry = { hls: null, req: null };
	gTheaterPickerPreviews.set(uname, entry);

	const attachUrl = (hlsSource) => {
		if(!gTheaterPickerOpen || !gTheaterPickerPreviews.has(uname) || !hlsSource) return;
		const hls = createHLS({ startFragPrefetch: true, maxBufferLength: 6, maxMaxBufferLength: 10 });
		entry.hls = hls;
		hls.on(Hls.Events.MANIFEST_PARSED, () => {
			if(!gTheaterPickerOpen || !gTheaterPickerPreviews.has(uname)) {
				hls.destroy();
				return;
			}
			multiUpdateVideoQuality(hls, 240);
			hls.currentLevel = hls.autoLevelCapping;
			hls.startLoad();
			video.play().catch(() => {});
		});
		hls.loadSource(cutPlaylistUrl(hlsSource));
		hls.attachMedia(video);
	};

	const cached = typeof gDiscoverHlsCache !== 'undefined' ? gDiscoverHlsCache.get(uname) : null;
	if(cached && (Date.now() - cached.ts) < 90000 && cached.hls_source) {
		attachUrl(cached.hls_source);
		return;
	}
	entry.req = xmlhttpRequest_tryNative({
		method: 'GET',
		url: '/api/chatvideocontext/' + uname + '/',
		timeout: 12000,
		onload: (res) => {
			entry.req = null;
			try {
				const data = JSON.parse(res.responseText);
				if(data?.room_status === 'public' && data.hls_source) {
					if(typeof gDiscoverHlsCache !== 'undefined') {
						gDiscoverHlsCache.set(uname, { room_status: data.room_status, hls_source: data.hls_source, ts: Date.now() });
					}
					attachUrl(data.hls_source);
				}
			} catch(_e) {}
		}
	});
}

function roomTheaterPickerRender() {
	const grid = document.getElementById('cb-enh-theater-picker-grid');
	if(!grid) return;
	roomTheaterPickerStopAll();

	const stageUsers = Array.isArray(gStageOrder) ? gStageOrder : [];
	const discRooms = Array.isArray(gDiscoverFiltered) && gDiscoverFiltered.length > 0 ? gDiscoverFiltered : (Array.isArray(gDiscoverRooms) ? gDiscoverRooms : []);
	let activeSource = gTheaterPickerSource;
	if(activeSource === 'stage' && stageUsers.length === 0 && discRooms.length > 0) {
		activeSource = 'discover';
	}
	else if(activeSource === 'discover' && discRooms.length === 0 && stageUsers.length > 0) {
		activeSource = 'stage';
	}

	const stageTab = document.getElementById('cb-enh-theater-pick-stage');
	const discTab = document.getElementById('cb-enh-theater-pick-disc');
	if(stageTab) {
		stageTab.textContent = `Stage (${stageUsers.length})`;
		stageTab.classList.toggle('active', activeSource === 'stage');
		stageTab.style.display = stageUsers.length > 0 ? 'inline-flex' : 'none';
	}
	if(discTab) {
		discTab.textContent = `Discover (${discRooms.length})`;
		discTab.classList.toggle('active', activeSource === 'discover');
		discTab.style.display = discRooms.length > 0 ? 'inline-flex' : 'none';
	}

	const items = activeSource === 'stage'
		? stageUsers.map(u => {
			const r = (gDiscoverRooms || []).find(x => x.username === u);
			return {
				username: u,
				imgUrl: r?.imgUrl || ('https://thumb.live.mmcdn.com/riw/' + u + '.jpg'),
				numUsers: r?.numUsers || null,
				country: r?.country || ''
			};
		})
		: discRooms.slice(0, 60);

	grid.replaceChildren();
	items.forEach((r, idx) => {
		const card = document.createElement('div');
		const isCurrent = r.username === gTheaterRoom;
		card.className = 'cb-theater-pick-card' + (isCurrent ? ' active' : '');
		card.dataset.user = r.username;
		const thumb = document.createElement('div');
		thumb.className = 'cb-theater-pick-thumb';
		const img = document.createElement('img');
		img.src = r.imgUrl || ('https://thumb.live.mmcdn.com/riw/' + r.username + '.jpg');
		img.alt = r.username;
		const vid = document.createElement('video');
		vid.muted = true;
		vid.autoplay = true;
		vid.playsInline = true;
		vid.addEventListener('playing', () => vid.classList.add('is-playing'), { once: true });
		thumb.append(img, vid);
		if(isCurrent) {
			const badge = document.createElement('span');
			badge.className = 'cb-theater-pick-badge';
			badge.textContent = '● Playing';
			thumb.appendChild(badge);
		}
		const meta = document.createElement('div');
		meta.className = 'cb-theater-pick-meta';
		meta.innerHTML = `<strong style="color:#93c5fd;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${r.username}</strong><span style="color:#94a3b8;white-space:nowrap;">${r.numUsers ? r.numUsers + ' viewers' : (r.country || '')}</span>`;
		card.append(thumb, meta);
		grid.appendChild(card);

		if(idx < 8) {
			roomTheaterPickerStartPreview(card, r.username);
		}
	});
}

function roomTheaterPickerToggle() {
	if(gTheaterPickerOpen) {
		roomTheaterPickerClose();
		return;
	}
	gTheaterPickerOpen = true;
	localStorage.setItem(THEATER_PICKER_OPEN_KEY, '1');
	document.getElementById('cb-enh-theater-picker')?.classList.add('open');
	document.getElementById('cb-enh-theater-browse-btn')?.classList.add('active');
	roomTheaterPickerRender();
	if(gTheaterPickerSource === 'discover' && (!Array.isArray(gDiscoverRooms) || gDiscoverRooms.length === 0) && typeof discoverFetchRooms === 'function') {
		discoverFetchRooms().then(() => {
			if(gTheaterPickerOpen) {
				roomTheaterPickerRender();
				roomTheaterSyncStageNav();
			}
		});
	}
}

function roomTheaterSyncStageBtn() {
	const btn = document.getElementById('cb-enh-theater-stage-btn');
	if(!btn || !gTheaterRoom) {
		return;
	}
	const inStage = gStageOrder.includes(gTheaterRoom);
	btn.classList.toggle('in-stage', inStage);
	btn.textContent = inStage ? '✓ In Stage' : '+ Stage';
}

function roomTheaterGetCycleList() {
	const stageUsers = Array.isArray(gStageOrder) ? gStageOrder : [];
	const discList = (Array.isArray(gDiscoverFiltered) && gDiscoverFiltered.length > 0 ? gDiscoverFiltered : (Array.isArray(gDiscoverRooms) ? gDiscoverRooms : [])).map(r => r.username);
	if(gTheaterPickerSource === 'discover' && discList.length > 0) {
		return { source: 'discover', list: discList };
	}
	if(stageUsers.length > 0) {
		return { source: 'stage', list: stageUsers };
	}
	if(discList.length > 0) {
		return { source: 'discover', list: discList };
	}
	return { source: 'stage', list: [] };
}

function roomTheaterSyncStageNav() {
	const prevBtn = document.getElementById('cb-enh-theater-prev-btn');
	const nextBtn = document.getElementById('cb-enh-theater-next-btn');
	const browseBtn = document.getElementById('cb-enh-theater-browse-btn');
	if(!prevBtn || !nextBtn) {
		return;
	}
	const stageCount = Array.isArray(gStageOrder) ? gStageOrder.length : 0;
	const discCount = (Array.isArray(gDiscoverFiltered) && gDiscoverFiltered.length) || (Array.isArray(gDiscoverRooms) && gDiscoverRooms.length) || 0;
	const { source, list } = roomTheaterGetCycleList();
	const show = list.length > 0;
	prevBtn.style.display = show ? 'inline-flex' : 'none';
	nextBtn.style.display = show ? 'inline-flex' : 'none';
	prevBtn.title = source === 'discover' ? 'Previous Discover Camera (←)' : 'Previous Stage Camera (←)';
	nextBtn.title = source === 'discover' ? 'Next Discover Camera (→)' : 'Next Stage Camera (→)';
	if(browseBtn) {
		browseBtn.style.display = (stageCount > 0 || discCount > 0) ? 'inline-flex' : 'none';
	}
	const disabled = list.length <= 1 && list[0] === gTheaterRoom;
	prevBtn.disabled = disabled;
	nextBtn.disabled = disabled;
}

function roomTheaterCycleStage(dir = 1) {
	const { list } = roomTheaterGetCycleList();
	if(list.length === 0) {
		return;
	}
	const len = list.length;
	const idx = list.indexOf(gTheaterRoom);
	const nextIdx = idx === -1 ? (dir > 0 ? 0 : len - 1) : (idx + dir + len) % len;
	const nextUser = list[nextIdx];
	if(!nextUser || (nextUser === gTheaterRoom && len === 1)) {
		return;
	}
	const video = document.getElementById('cb-enh-theater-video');
	const keepMuted = video ? Boolean(video.muted) : true;
	roomTheaterOpen(nextUser, keepMuted);
}

function roomTheaterStripIframeVideo(doc) {
	if(!doc) {
		return;
	}
	doc.querySelectorAll('video').forEach(v => {
		try {
			v.muted = true;
			v.pause();
			if(v.srcObject) {
				v.srcObject = null;
			}
			if(v.src) {
				v.removeAttribute('src');
				v.load();
			}
		}
		catch(_e) {}
	});
}

function roomTheaterShowChatFallback() {
	const loading = document.getElementById('cb-enh-theater-chat-loading');
	const iframe = document.getElementById('cb-enh-theater-iframe');
	const fb = document.getElementById('cb-enh-theater-chat-fallback');
	if(loading) {
		loading.style.display = 'none';
	}
	if(iframe) {
		iframe.style.display = 'none';
	}
	if(fb) {
		fb.classList.add('show');
	}
}

function roomTheaterClampEmbedLayout(doc) {
	if(!doc) return;
	doc.querySelectorAll('.BaseRoomContents, [data-testid="room-top-section-wrapper"], .topSectionWrapper, .embedChatTabContainer, #ChatTabContainer').forEach((el) => {
		try {
			if(el.style.minWidth !== '0px') el.style.minWidth = '0px';
			if(el.style.maxWidth !== '100%') el.style.maxWidth = '100%';
			if(el.style.width !== '100%') el.style.width = '100%';
			if(el.style.boxSizing !== 'border-box') el.style.boxSizing = 'border-box';
		}
		catch(_e) {}
	});
	doc.querySelectorAll('[data-msg-scroll-wrapper], .msg-list-wrapper-split').forEach((wrap) => {
		try {
			if(!wrap.dataset?.cbRadarInitScroll && wrap.scrollHeight > wrap.clientHeight) {
				if(wrap.dataset) wrap.dataset.cbRadarInitScroll = '1';
				wrap.scrollTop = wrap.scrollHeight;
			}
		}
		catch(_e) {}
	});
}

function roomTheaterIsolateIframeChat(iframe) {
	if(gTheaterIframeFallbackTimer) {
		clearTimeout(gTheaterIframeFallbackTimer);
		gTheaterIframeFallbackTimer = null;
	}
	let doc;
	try {
		doc = iframe.contentDocument;
	}
	catch(_e) {
		roomTheaterShowChatFallback();
		return;
	}
	if(!doc || !doc.head || !doc.body || doc.body.children.length === 0) {
		roomTheaterShowChatFallback();
		return;
	}
	if(!doc.getElementById('cb-enh-theater-iframe-css')) {
		const st = doc.createElement('style');
		st.id = 'cb-enh-theater-iframe-css';
		st.textContent = `
			#header, #desktop-spa-header, .top-section, #footer-holder,
			#VideoPanel, .VideoPanel, .embedVideoPanel, [data-testid="video-panel"],
			#VideoPanel video, .video-js, [data-testid="video-player"], .TheatermodeVideo, #player,
			.ad, .vote-banner, .MoreRooms, .BioContents, .pm_notifications_container,
			.offlineContentContainer, .resizeHandle {
				display: none !important;
			}
			html, body {
				margin: 0 !important; padding: 0 !important; overflow: hidden !important;
				min-width: 0 !important; width: 100% !important; height: 100% !important;
				box-sizing: border-box !important;
			}
			#main, #main > div, .BaseRoomContents, [data-testid="room-top-section-wrapper"], .topSectionWrapper,
			#ChatTabContainer, .embedChatTabContainer, [data-testid="chat-tab-container"] {
				display: flex !important; flex-direction: column !important; flex: 1 1 0 !important;
				width: 100% !important; min-width: 0 !important; max-width: 100% !important;
				height: 100% !important; min-height: 0 !important; max-height: 100% !important;
				margin: 0 !important; padding: 0 !important; left: 0 !important; right: 0 !important;
				border: none !important; box-sizing: border-box !important; overflow: hidden !important;
			}
			#ChatTabContainer > #tab-row, #ChatTabContainer > .tabHandlesRow {
				flex: 0 0 auto !important;
			}
			#ChatTabContainer > .window {
				position: relative !important; flex: 1 1 0 !important; min-height: 0 !important;
				height: auto !important; max-height: 100% !important; width: 100% !important;
				overflow: hidden !important;
			}
			#ChatTabContainer > .window > div {
				width: 100% !important; height: 100% !important; min-height: 0 !important;
				max-height: 100% !important; overflow-y: auto !important; box-sizing: border-box !important;
			}
			#ChatTabContents, .TheatermodeChatDivChat, .TheatermodeChatDivPm, #FVChatTabContents {
				width: 100% !important; min-width: 0 !important; max-width: 100% !important;
				height: 100% !important; min-height: 0 !important; max-height: 100% !important;
				overflow: hidden !important; box-sizing: border-box !important;
			}
			[data-msg-scroll-wrapper], .msg-list-wrapper-split {
				flex: 1 1 0 !important; min-height: 0 !important; max-height: 100% !important;
				overflow-y: auto !important; overflow-x: hidden !important;
				overscroll-behavior: contain !important;
			}
		`;
		doc.head.appendChild(st);
	}
	roomTheaterStripIframeVideo(doc);
	roomTheaterClampEmbedLayout(doc);
	if(gTheaterIframeObserver) {
		gTheaterIframeObserver.disconnect();
	}
	let obsScheduled = false;
	gTheaterIframeObserver = new MutationObserver(() => {
		if(obsScheduled) return;
		obsScheduled = true;
		const run = () => {
			obsScheduled = false;
			if(!gTheaterOpen) return;
			roomTheaterStripIframeVideo(doc);
			roomTheaterClampEmbedLayout(doc);
		};
		if(typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
		else setTimeout(run, 16);
	});
	gTheaterIframeObserver.observe(doc.body, { childList: true, subtree: true });
	const loading = document.getElementById('cb-enh-theater-chat-loading');
	if(loading) {
		loading.style.display = 'none';
	}
}

function roomTheaterStopStream() {
	if(gTheaterIframeFallbackTimer) {
		clearTimeout(gTheaterIframeFallbackTimer);
		gTheaterIframeFallbackTimer = null;
	}
	if(gTheaterReq && typeof gTheaterReq.abort === 'function') {
		gTheaterReq.abort();
		gTheaterReq = null;
	}
	const video = document.getElementById('cb-enh-theater-video');
	if(video) {
		try {
			video.muted = true;
			video.pause();
		}
		catch(_e) {}
	}
	if(gTheaterHls) {
		try {
			gTheaterHls.stopLoad();
			gTheaterHls.detachMedia();
			gTheaterHls.destroy();
		}
		catch(_e) {}
		gTheaterHls = null;
	}
	if(gTheaterIframeObserver) {
		gTheaterIframeObserver.disconnect();
		gTheaterIframeObserver = null;
	}
	if(video) {
		try {
			video.srcObject = null;
			video.removeAttribute('src');
			video.load();
		}
		catch(_e) {}
	}
	const iframe = document.getElementById('cb-enh-theater-iframe');
	if(iframe) {
		iframe.src = 'about:blank';
	}
}

function roomTheaterOpen(username, forceMuted = null) {
	if(!username) {
		return;
	}
	let initialMuted = true;
	if(typeof forceMuted === 'boolean') {
		initialMuted = forceMuted;
	}
	else {
		const prevDisc = typeof gDiscoverPreviews !== 'undefined' ? gDiscoverPreviews.get(username) : null;
		if(prevDisc?.video) {
			initialMuted = Boolean(prevDisc.video.muted);
		}
		else if(typeof gDiscoverSidePreview !== 'undefined' && gDiscoverSidePreview && gDiscoverBigPreview?.room?.username === username) {
			initialMuted = Boolean(gDiscoverBigPreview.sideMuted);
		}
		else if(typeof gStageStreams !== 'undefined' && gStageStreams.get(username)?.video) {
			initialMuted = Boolean(gStageStreams.get(username).video.muted);
		}
	}

	roomTheaterEnsureDOM();
	roomTheaterStopStream();
	if(typeof discoverStopAllPreviews === 'function') {
		discoverStopAllPreviews();
	}
	if(typeof discoverStopBigPreview === 'function') {
		discoverStopBigPreview();
	}
	if(gStageOpen && typeof stagePauseAllVideos === 'function') {
		stagePauseAllVideos();
	}
	document.querySelectorAll('video').forEach(v => {
		if(v.id !== 'cb-enh-theater-video' && !v.paused) {
			try {
				v.pause();
			}
			catch(_e) {}
		}
	});

	gTheaterOpen = true;
	gTheaterRoom = username;
	try {
		localStorage.setItem(THEATER_STATE_KEY, JSON.stringify({ open: true, room: username }));
	}
	catch(_e) {}

	const overlay = document.getElementById('cb-enh-theater-overlay');
	const titleEl = document.getElementById('cb-enh-theater-title');
	const locationEl = document.getElementById('cb-enh-theater-location');
	const openLink = document.getElementById('cb-enh-theater-open-link');
	const statusHeader = document.getElementById('cb-enh-theater-status');
	const videoStatus = document.getElementById('cb-enh-theater-video-status');
	const qualSel = document.getElementById('cb-enh-theater-quality');
	const chatLoading = document.getElementById('cb-enh-theater-chat-loading');
	const chatFallback = document.getElementById('cb-enh-theater-chat-fallback');
	const fbOpenTab = document.getElementById('cb-enh-theater-fb-open-tab');
	const fbSubject = document.getElementById('cb-enh-theater-fb-subject');
	const fbMeta = document.getElementById('cb-enh-theater-fb-meta');
	const fbRules = document.getElementById('cb-enh-theater-fb-rules');
	const iframe = document.getElementById('cb-enh-theater-iframe');
	const video = document.getElementById('cb-enh-theater-video');

	overlay.classList.add('open');
	overlay.classList.toggle('chat-hidden', !gTheaterChatVisible);
	const chatToggleBtn = document.getElementById('cb-enh-theater-chat-toggle');
	if(chatToggleBtn) {
		chatToggleBtn.classList.toggle('active', gTheaterChatVisible);
		chatToggleBtn.textContent = gTheaterChatVisible ? 'Chat: On' : 'Chat: Off';
	}
	titleEl.textContent = username;
	titleEl.href = '/' + username + '/';
	if(locationEl) {
		const initLoc = roomLookupLocation(username);
		locationEl.textContent = initLoc.text;
		locationEl.style.display = initLoc.text ? 'inline-block' : 'none';
	}
	openLink.href = '/' + username + '/';
	if(fbOpenTab) {
		fbOpenTab.href = '/' + username + '/';
	}
	if(fbSubject) {
		fbSubject.textContent = 'Connecting to ' + username + '...';
	}
	if(fbMeta) {
		fbMeta.textContent = '';
	}
	if(fbRules) {
		fbRules.style.display = 'none';
		fbRules.textContent = '';
	}
	statusHeader.textContent = 'Connecting...';
	videoStatus.style.display = 'block';
	videoStatus.textContent = 'Connecting...';
	qualSel.innerHTML = '<option value="-1">Quality: Auto (Max)</option>';
	roomTheaterSyncStageBtn();
	roomTheaterSyncStageNav();

	if(chatFallback) {
		chatFallback.classList.remove('show');
	}
	if(chatLoading) {
		chatLoading.style.display = 'flex';
	}
	if(iframe) {
		if(gTheaterIframeFallbackTimer) {
			clearTimeout(gTheaterIframeFallbackTimer);
			gTheaterIframeFallbackTimer = null;
		}
		iframe.style.display = 'block';
		iframe.onload = () => {
			if(gTheaterOpen && gTheaterRoom === username) {
				roomTheaterIsolateIframeChat(iframe);
			}
		};
		iframe.src = '/embed/' + encodeURIComponent(username) + '/?embed_video_only=0&disable_sound=1';
		gTheaterIframeFallbackTimer = setTimeout(() => {
			gTheaterIframeFallbackTimer = null;
			if(gTheaterOpen && gTheaterRoom === username && chatLoading && chatLoading.style.display !== 'none') {
				roomTheaterIsolateIframeChat(iframe);
			}
		}, 1500);
	}

	if(video) {
		video.muted = initialMuted;
		video.volume = 1;
	}
	roomTheaterSyncMuteBtn();

	gTheaterReq = xmlhttpRequest_tryNative({
		method: 'GET',
		url: '/api/chatvideocontext/' + username + '/',
		timeout: 30000,
		onload: function(res) {
			gTheaterReq = null;
			if(!gTheaterOpen || gTheaterRoom !== username) {
				return;
			}
			let data;
			try {
				data = JSON.parse(res.responseText);
			}
			catch(_err) {
				statusHeader.textContent = 'Parse error';
				videoStatus.textContent = 'Parse error';
				return;
			}
			if(fbSubject) {
				fbSubject.textContent = data.room_title || (username + "'s room");
			}
			const locInfo = roomLookupLocation(username, data);
			if(locationEl && locInfo.text) {
				locationEl.textContent = locInfo.text;
				locationEl.style.display = 'inline-block';
			}
			if(fbMeta) {
				const parts = [
					data.num_viewers != null ? (data.num_viewers + ' viewers') : '',
					data.age ? (data.age + 'y') : '',
					data.broadcaster_gender || '',
					locInfo.text || '',
					data.room_status || ''
				].filter(Boolean);
				fbMeta.textContent = parts.join(' · ');
			}
			if(fbRules && data.chat_rules) {
				fbRules.textContent = 'Rules: ' + data.chat_rules;
				fbRules.style.display = 'block';
			}
			if(data.room_status !== 'public' || !data.hls_source) {
				const st = data.room_status || 'Offline';
				statusHeader.textContent = st;
				videoStatus.textContent = 'Room is ' + st;
				return;
			}
			const hlsUrl = cutPlaylistUrl(data.hls_source);
			const hls = createHLS({
				lowLatencyMode: false,
				maxBufferLength: 30,
				backBufferLength: 10
			});
			gTheaterHls = hls;
			hls.on(Hls.Events.MANIFEST_PARSED, function() {
				if(!gTheaterOpen || gTheaterRoom !== username) {
					hls.destroy();
					return;
				}
				hls.autoLevelCapping = -1;
				const bestIdx = stageGetBestLevelIndex(hls.levels);
				hls.currentLevel = bestIdx;

				qualSel.innerHTML = '<option value="-1">Quality: Auto (Max)</option>';
				hls.levels.forEach((lv, idx) => {
					const opt = document.createElement('option');
					opt.value = String(idx);
					const fps = lv.frameRate ? (' @ ' + Math.round(lv.frameRate) + 'fps') : '';
					opt.textContent = (lv.height ? (lv.height + 'p') : ('Level ' + idx)) + fps;
					qualSel.appendChild(opt);
				});
				const bestLv = hls.levels[bestIdx];
				statusHeader.textContent = 'Live' + (bestLv?.height ? (' · ' + bestLv.height + 'p') : '');
				hls.startLoad();
				video.play().catch(() => {});
				videoStatus.style.display = 'none';
			});
			hls.on(Hls.Events.ERROR, function(_ev, errData) {
				if(errData && errData.fatal) {
					videoStatus.style.display = 'block';
					videoStatus.textContent = 'Stream error';
				}
			});
			hls.loadSource(hlsUrl);
			hls.attachMedia(video);
		},
		onerror: function() {
			gTheaterReq = null;
			statusHeader.textContent = 'Network error';
			videoStatus.textContent = 'Network error';
		}
	});
}

function roomTheaterClose(resumeUnderlying = true) {
	if(!gTheaterOpen) {
		return;
	}
	const closingRoom = gTheaterRoom;
	const theaterVideo = document.getElementById('cb-enh-theater-video');
	if(closingRoom && theaterVideo && typeof gStageStreams !== 'undefined' && gStageStreams.has(closingRoom)) {
		const stageEntry = gStageStreams.get(closingRoom);
		if(stageEntry?.video) {
			const theaterMuted = Boolean(theaterVideo.muted);
			if(!theaterMuted) {
				gStageStreams.forEach((other, uname) => {
					if(uname !== closingRoom && other.video && !other.video.muted) {
						other.video.muted = true;
						stageSyncAudioUI(other);
					}
				});
			}
			stageEntry.video.muted = theaterMuted;
			if(!theaterMuted && theaterVideo.volume > 0) {
				stageEntry.video.volume = theaterVideo.volume;
			}
			stageSyncAudioUI(stageEntry);
		}
	}
	gTheaterOpen = false;
	gTheaterRoom = null;
	try {
		localStorage.removeItem(THEATER_STATE_KEY);
	}
	catch(_e) {}
	const overlay = document.getElementById('cb-enh-theater-overlay');
	if(document.fullscreenElement && overlay && overlay.contains(document.fullscreenElement)) {
		document.exitFullscreen().catch(() => {});
	}
	overlay?.classList.remove('open');
	roomTheaterPickerClose();
	roomTheaterStopStream();
	if(resumeUnderlying) {
		if(gDiscoverOpen && gDiscoverLiveMode === 'auto' && typeof discoverSyncAutoPreviews === 'function') {
			requestAnimationFrame(discoverSyncAutoPreviews);
		}
		else if(gStageOpen && typeof stageResumeVisibleVideos === 'function') {
			stageResumeVisibleVideos();
		}
	}
}

function roomTheaterSyncMuteBtn() {
	const btn = document.getElementById('cb-enh-theater-mute-btn');
	const video = document.getElementById('cb-enh-theater-video');
	if(!btn || !video) {
		return;
	}
	const isMuted = Boolean(video.muted);
	btn.classList.toggle('unmuted', !isMuted);
	btn.textContent = isMuted ? '🔇 Muted' : '🔊 Audio';
}

let gTheaterInitialized = false;
function initRoomTheater() {
	if(gTheaterInitialized || isMultiViewPage()) {
		return;
	}
	gTheaterInitialized = true;
	gTheaterPickerSource = localStorage.getItem(THEATER_PICKER_SOURCE_KEY) === 'discover' ? 'discover' : 'stage';
	roomTheaterEnsureDOM();

	document.getElementById('cb-enh-theater-close')?.addEventListener('click', () => {
		roomTheaterClose();
	});

	document.getElementById('cb-enh-theater-prev-btn')?.addEventListener('click', () => {
		roomTheaterCycleStage(-1);
	});

	document.getElementById('cb-enh-theater-browse-btn')?.addEventListener('click', () => {
		roomTheaterPickerToggle();
	});

	document.getElementById('cb-enh-theater-picker-close')?.addEventListener('click', () => {
		roomTheaterPickerClose();
	});

	document.getElementById('cb-enh-theater-pick-stage')?.addEventListener('click', () => {
		gTheaterPickerSource = 'stage';
		localStorage.setItem(THEATER_PICKER_SOURCE_KEY, 'stage');
		roomTheaterPickerRender();
		roomTheaterSyncStageNav();
	});

	document.getElementById('cb-enh-theater-pick-disc')?.addEventListener('click', () => {
		gTheaterPickerSource = 'discover';
		localStorage.setItem(THEATER_PICKER_SOURCE_KEY, 'discover');
		roomTheaterPickerRender();
		roomTheaterSyncStageNav();
		if((!Array.isArray(gDiscoverRooms) || gDiscoverRooms.length === 0) && typeof discoverFetchRooms === 'function') {
			discoverFetchRooms().then(() => {
				if(gTheaterPickerOpen) {
					roomTheaterPickerRender();
					roomTheaterSyncStageNav();
				}
			});
		}
	});

	document.getElementById('cb-enh-theater-picker-grid')?.addEventListener('click', (e) => {
		const card = e.target.closest('.cb-theater-pick-card[data-user]');
		if(!card) return;
		const uname = card.dataset.user;
		roomTheaterPickerClose();
		if(uname && uname !== gTheaterRoom) {
			const video = document.getElementById('cb-enh-theater-video');
			const keepMuted = video ? Boolean(video.muted) : true;
			roomTheaterOpen(uname, keepMuted);
		}
	});

	document.getElementById('cb-enh-theater-picker-grid')?.addEventListener('mouseover', (e) => {
		const card = e.target.closest('.cb-theater-pick-card[data-user]');
		if(card && card.dataset.user) {
			roomTheaterPickerStartPreview(card, card.dataset.user);
		}
	});

	document.getElementById('cb-enh-theater-next-btn')?.addEventListener('click', () => {
		roomTheaterCycleStage(1);
	});

	document.getElementById('cb-enh-theater-popout-chat')?.addEventListener('click', () => {
		if(gTheaterRoom) {
			window.open('/' + encodeURIComponent(gTheaterRoom) + '/', 'cb_enh_chat_' + gTheaterRoom, 'width=440,height=860,resizable=yes,scrollbars=yes');
		}
	});

	document.getElementById('cb-enh-theater-mute-btn')?.addEventListener('click', () => {
		const video = document.getElementById('cb-enh-theater-video');
		if(video) {
			video.muted = !video.muted;
			if(!video.muted && video.volume === 0) {
				video.volume = 1;
			}
			roomTheaterSyncMuteBtn();
		}
	});

	document.getElementById('cb-enh-theater-video-wrap')?.addEventListener('click', (e) => {
		e.preventDefault();
		e.stopPropagation();
		const video = document.getElementById('cb-enh-theater-video');
		if(video) {
			video.muted = !video.muted;
			if(!video.muted && video.volume === 0) {
				video.volume = 1;
			}
			if(video.paused) {
				video.play().catch(() => {});
			}
			roomTheaterSyncMuteBtn();
			const flash = document.getElementById('cb-enh-theater-audio-flash');
			if(flash) {
				flash.textContent = video.muted ? '🔇 Muted' : '🔊 Audio On';
				flash.classList.add('show');
				clearTimeout(flash._hideTimer);
				flash._hideTimer = setTimeout(() => flash.classList.remove('show'), 900);
			}
		}
	});

	document.getElementById('cb-enh-theater-fullscreen')?.addEventListener('click', () => {
		const overlay = document.getElementById('cb-enh-theater-overlay');
		if(!overlay) {
			return;
		}
		if(document.fullscreenElement === overlay) {
			document.exitFullscreen().catch(() => {});
		}
		else {
			overlay.requestFullscreen?.().catch(() => {});
		}
	});

	document.getElementById('cb-enh-theater-chat-toggle')?.addEventListener('click', (e) => {
		gTheaterChatVisible = !gTheaterChatVisible;
		localStorage.setItem(THEATER_CHAT_KEY, gTheaterChatVisible ? '1' : '0');
		document.getElementById('cb-enh-theater-overlay')?.classList.toggle('chat-hidden', !gTheaterChatVisible);
		e.currentTarget.classList.toggle('active', gTheaterChatVisible);
		e.currentTarget.textContent = gTheaterChatVisible ? 'Chat: On' : 'Chat: Off';
	});

	document.getElementById('cb-enh-theater-stage-btn')?.addEventListener('click', () => {
		if(!gTheaterRoom) {
			return;
		}
		if(gStageOrder.includes(gTheaterRoom)) {
			stageRemoveRoom(gTheaterRoom);
		}
		else {
			stageAddRoom(gTheaterRoom, false);
		}
		roomTheaterSyncStageBtn();
		roomTheaterSyncStageNav();
		if(gDiscoverOpen && typeof discoverSyncStageButtons === 'function') {
			discoverSyncStageButtons();
		}
	});

	document.getElementById('cb-enh-theater-open-discover-btn')?.addEventListener('click', () => {
		roomTheaterClose(false);
		if(typeof discoverOpen === 'function') {
			discoverOpen();
		}
	});

	document.getElementById('cb-enh-theater-open-stage-btn')?.addEventListener('click', () => {
		roomTheaterClose(false);
		if(gDiscoverOpen && typeof discoverClose === 'function') {
			discoverClose(true);
		}
		if(typeof stageOpen === 'function') {
			stageOpen();
		}
	});

	document.getElementById('cb-enh-theater-quality')?.addEventListener('change', (e) => {
		if(!gTheaterHls) {
			return;
		}
		const val = parseInt(e.target.value, 10);
		if(val < 0) {
			gTheaterHls.autoLevelCapping = -1;
			gTheaterHls.currentLevel = stageGetBestLevelIndex(gTheaterHls.levels);
		}
		else {
			gTheaterHls.autoLevelCapping = -1;
			gTheaterHls.currentLevel = val;
		}
	});

	document.addEventListener('keydown', (e) => {
		if(!gTheaterOpen) {
			return;
		}
		if(e.key === 'Escape') {
			e.preventDefault();
			if(gTheaterPickerOpen) {
				roomTheaterPickerClose();
				return;
			}
			roomTheaterClose();
			return;
		}
		if((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey) {
			const tag = document.activeElement?.tagName;
			if(tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !document.activeElement?.isContentEditable) {
				e.preventDefault();
				document.getElementById('cb-enh-theater-mute-btn')?.click();
			}
		}
		else if((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.ctrlKey && !e.metaKey && !e.altKey) {
			const tag = document.activeElement?.tagName;
			if(tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !document.activeElement?.isContentEditable) {
				e.preventDefault();
				roomTheaterCycleStage(e.key === 'ArrowRight' ? 1 : -1);
			}
		}
	});
}

// =========================================================================
// WATCH HISTORY DATABASE, TRACKER & PERSONALIZED "FOR YOU" RECOMMENDER
// =========================================================================
const WATCH_DB_KEY = 'cb-enh-watch-db';
const WATCH_TICK_MS = 5000;
const WATCH_SESSION_GAP_MS = 10 * 60 * 1000;

let gWatchDB = null;
let gWatchSaveTimer = null;
let gWatchSessionVisits = Object.create(null);
let gWatchStatsOpen = false;
let gWatchStatsTab = 'rooms';
let gWatchStatsQuery = '';
let gWatchStatsInclude = '';
let gWatchStatsExclude = '';
let gWatchStatsChartsOpen = true;
let gWatchStatsSort = 'time_desc';

function watchCreateEmptyDB() {
	return {
		version: 1,
		totalSeconds: 0,
		rooms: {},
		tags: {},
		genders: {},
		daily: {}
	};
}

function watchNormalizeDB(raw) {
	const db = watchCreateEmptyDB();
	if(!raw || typeof raw !== 'object') {
		return db;
	}
	db.totalSeconds = Math.max(0, Number(raw.totalSeconds) || 0);
	if(raw.rooms && typeof raw.rooms === 'object') {
		Object.entries(raw.rooms).forEach(([user, r]) => {
			if(!user || !r || typeof r !== 'object') {
				return;
			}
			const key = String(user).trim().toLowerCase();
			if(!key) {
				return;
			}
			db.rooms[key] = {
				seconds: Math.max(0, Number(r.seconds) || 0),
				visits: Math.max(0, Number(r.visits) || 0),
				lastSeen: Number(r.lastSeen) || 0,
				firstSeen: Number(r.firstSeen) || Number(r.lastSeen) || 0,
				gender: typeof r.gender === 'string' ? r.gender.toLowerCase() : '',
				country: typeof r.country === 'string' ? r.country.toUpperCase() : '',
				tags: (r.tags && typeof r.tags === 'object') ? Object.assign({}, r.tags) : {},
				sources: (r.sources && typeof r.sources === 'object') ? Object.assign({}, r.sources) : {}
			};
		});
	}
	if(raw.tags && typeof raw.tags === 'object') {
		Object.entries(raw.tags).forEach(([t, sec]) => {
			const k = String(t).trim().toLowerCase().replace(/^#/, '');
			if(k && (Number(sec) || 0) > 0) {
				db.tags[k] = Number(sec);
			}
		});
	}
	if(raw.genders && typeof raw.genders === 'object') {
		Object.entries(raw.genders).forEach(([g, sec]) => {
			const k = String(g).trim().toLowerCase();
			if(k && (Number(sec) || 0) > 0) {
				db.genders[k] = Number(sec);
			}
		});
	}
	if(raw.daily && typeof raw.daily === 'object') {
		Object.entries(raw.daily).forEach(([d, sec]) => {
			if(/^\d{4}-\d{2}-\d{2}$/.test(d) && (Number(sec) || 0) > 0) {
				db.daily[d] = Number(sec);
			}
		});
	}
	return db;
}

function watchMergeDB(base, incoming, mode = 'merge') {
	const inc = watchNormalizeDB(incoming);
	if(mode === 'replace') {
		return inc;
	}
	const out = watchNormalizeDB(base);
	out.totalSeconds += inc.totalSeconds;
	Object.entries(inc.rooms).forEach(([user, r]) => {
		const cur = out.rooms[user];
		if(!cur) {
			out.rooms[user] = r;
			return;
		}
		cur.seconds += r.seconds;
		cur.visits += r.visits;
		cur.lastSeen = Math.max(cur.lastSeen, r.lastSeen);
		cur.firstSeen = cur.firstSeen && r.firstSeen ? Math.min(cur.firstSeen, r.firstSeen) : (cur.firstSeen || r.firstSeen);
		if(!cur.gender && r.gender) cur.gender = r.gender;
		if(!cur.country && r.country) cur.country = r.country;
		Object.entries(r.tags || {}).forEach(([t, s]) => {
			cur.tags[t] = (cur.tags[t] || 0) + (Number(s) || 0);
		});
		Object.entries(r.sources || {}).forEach(([src, s]) => {
			cur.sources[src] = (cur.sources[src] || 0) + (Number(s) || 0);
		});
	});
	Object.entries(inc.tags).forEach(([t, s]) => {
		out.tags[t] = (out.tags[t] || 0) + s;
	});
	Object.entries(inc.genders).forEach(([g, s]) => {
		out.genders[g] = (out.genders[g] || 0) + s;
	});
	Object.entries(inc.daily).forEach(([d, s]) => {
		out.daily[d] = (out.daily[d] || 0) + s;
	});
	return out;
}

function watchLoadSync() {
	if(gWatchDB) {
		return gWatchDB;
	}
	try {
		const raw = localStorage.getItem(WATCH_DB_KEY);
		gWatchDB = raw ? watchNormalizeDB(JSON.parse(raw)) : watchCreateEmptyDB();
	}
	catch(_) {
		gWatchDB = watchCreateEmptyDB();
	}
	return gWatchDB;
}

async function watchHydrateGM() {
	if(typeof GM === 'undefined' || typeof GM.getValue !== 'function') {
		return;
	}
	try {
		const gmRaw = await GM.getValue(WATCH_DB_KEY, '');
		if(!gmRaw) {
			return;
		}
		const gmDb = watchNormalizeDB(typeof gmRaw === 'string' ? JSON.parse(gmRaw) : gmRaw);
		const localDb = watchLoadSync();
		if(gmDb.totalSeconds > localDb.totalSeconds) {
			gWatchDB = gmDb;
			try { localStorage.setItem(WATCH_DB_KEY, JSON.stringify(gWatchDB)); } catch(_) {}
		}
		else if(localDb.totalSeconds > gmDb.totalSeconds) {
			await watchFlushGM();
		}
	}
	catch(_) {}
}

async function watchFlushGM() {
	if(!gWatchDB || typeof GM === 'undefined' || typeof GM.setValue !== 'function') {
		return;
	}
	try {
		await GM.setValue(WATCH_DB_KEY, JSON.stringify(gWatchDB));
	}
	catch(_) {}
}

function watchSaveDB(immediateGM = false) {
	if(!gWatchDB) {
		return;
	}
	try {
		localStorage.setItem(WATCH_DB_KEY, JSON.stringify(gWatchDB));
	}
	catch(_) {}
	if(immediateGM) {
		clearTimeout(gWatchSaveTimer);
		gWatchSaveTimer = null;
		watchFlushGM();
		return;
	}
	if(!gWatchSaveTimer) {
		gWatchSaveTimer = setTimeout(() => {
			gWatchSaveTimer = null;
			watchFlushGM();
		}, 15000);
	}
}

function watchGetRoomStats(username) {
	if(!username) {
		return null;
	}
	const db = watchLoadSync();
	return db.rooms[String(username).trim().toLowerCase()] || null;
}

function watchFormatDuration(seconds) {
	const s = Math.max(0, Math.round(Number(seconds) || 0));
	if(s < 60) {
		return s + 's';
	}
	const mins = Math.floor(s / 60);
	if(mins < 60) {
		return mins + 'm';
	}
	const hrs = Math.floor(mins / 60);
	const remMins = mins % 60;
	if(hrs < 24) {
		return remMins ? (hrs + 'h ' + remMins + 'm') : (hrs + 'h');
	}
	const days = Math.floor(hrs / 24);
	const remHrs = hrs % 24;
	return remHrs ? (days + 'd ' + remHrs + 'h') : (days + 'd');
}

function watchFormatAgo(ts) {
	if(!ts) {
		return 'Never';
	}
	const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
	if(diffSec < 60) return 'Just now';
	if(diffSec < 3600) return Math.floor(diffSec / 60) + 'm ago';
	if(diffSec < 86400) return Math.floor(diffSec / 3600) + 'h ago';
	const days = Math.floor(diffSec / 86400);
	if(days < 30) return days + 'd ago';
	return new Date(ts).toLocaleDateString();
}

function watchTodayKey() {
	const d = new Date();
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

function watchLookupRoomMeta(username) {
	const u = String(username || '').trim().toLowerCase();
	if(!u) {
		return null;
	}
	if(Array.isArray(gDiscoverRooms) && gDiscoverRooms.length > 0) {
		const found = gDiscoverRooms.find(r => r.username.toLowerCase() === u);
		if(found) {
			return {
				gender: found.gender || '',
				country: found.country || '',
				tags: Array.isArray(found.tags) ? found.tags : []
			};
		}
	}
	return null;
}

function watchCollectActiveEntries() {
	if(document.hidden) {
		return [];
	}
	const entries = [];
	const seen = new Set();
	const addEntry = (username, source, extraMeta = null) => {
		const u = String(username || '').trim().toLowerCase();
		if(!u || seen.has(u)) {
			return;
		}
		seen.add(u);
		const meta = watchLookupRoomMeta(u) || extraMeta || {};
		entries.push({
			username: u,
			source,
			gender: meta.gender || '',
			country: meta.country || '',
			tags: Array.isArray(meta.tags) ? meta.tags : []
		});
	};

	if(gTheaterOpen && gTheaterRoom) {
		addEntry(gTheaterRoom, 'theater');
		return entries;
	}

	if(gDiscoverOpen) {
		if(gDiscoverSidePreview && gDiscoverBigPreview.room) {
			addEntry(gDiscoverBigPreview.room.username, 'discover', gDiscoverBigPreview.room);
		}
		document.querySelectorAll('#cb-enh-disc-grid .cb-enh-disc-card.is-live').forEach(card => {
			const vid = card.querySelector('video');
			if(vid && !vid.muted && !vid.paused && card.dataset.username) {
				addEntry(card.dataset.username, 'discover');
			}
		});
		return entries;
	}

	if(gStageOpen && gStageOrder.length > 0) {
		let unmutedFound = false;
		gStageOrder.forEach(u => {
			const entry = gStageStreams.get(u);
			if(entry?.video && !entry.video.muted && !entry.video.paused) {
				addEntry(u, 'stage');
				unmutedFound = true;
			}
		});
		if(!unmutedFound && gStageOrder[0]) {
			addEntry(gStageOrder[0], 'stage');
		}
		return entries;
	}

	if(isRoomPage() && gCurrentBroadcaster) {
		const video = document.querySelector('video');
		if(!video || !video.paused || !document.hidden) {
			const domTags = Array.from(document.querySelectorAll('a[href*="/tag/"]'))
				.map(a => a.textContent.trim().toLowerCase().replace(/^#/, ''))
				.filter(Boolean)
				.slice(0, 12);
			addEntry(gCurrentBroadcaster, 'room', {
				gender: gCurrentBroadcasterGender || '',
				tags: domTags
			});
		}
	}

	return entries;
}

function watchRecordTick(entries, deltaSec) {
	if(!entries || entries.length === 0) {
		return;
	}
	const db = watchLoadSync();
	const now = Date.now();
	const today = watchTodayKey();
	db.totalSeconds += deltaSec;
	db.daily[today] = (db.daily[today] || 0) + deltaSec;

	entries.forEach(item => {
		const u = item.username;
		let r = db.rooms[u];
		if(!r) {
			r = {
				seconds: 0,
				visits: 0,
				lastSeen: 0,
				firstSeen: now,
				gender: '',
				country: '',
				tags: {},
				sources: {}
			};
			db.rooms[u] = r;
		}
		const prevSeen = gWatchSessionVisits[u] || r.lastSeen || 0;
		if(!gWatchSessionVisits[u] || (now - prevSeen) > WATCH_SESSION_GAP_MS) {
			r.visits += 1;
		}
		gWatchSessionVisits[u] = now;
		r.seconds += deltaSec;
		r.lastSeen = now;
		if(!r.firstSeen) {
			r.firstSeen = now;
		}
		if(item.gender) {
			r.gender = item.gender.toLowerCase();
			db.genders[r.gender] = (db.genders[r.gender] || 0) + deltaSec;
		}
		if(item.country) {
			r.country = item.country.toUpperCase();
		}
		if(item.source) {
			r.sources[item.source] = (r.sources[item.source] || 0) + deltaSec;
		}
		if(Array.isArray(item.tags)) {
			item.tags.slice(0, 12).forEach(t => {
				const tag = String(t).trim().toLowerCase().replace(/^#/, '');
				if(!tag) {
					return;
				}
				r.tags[tag] = (r.tags[tag] || 0) + deltaSec;
				db.tags[tag] = (db.tags[tag] || 0) + deltaSec;
			});
		}
	});

	watchSaveDB(false);
}

function watchScoreRoom(room) {
	const db = watchLoadSync();
	const u = String(room.username || '').toLowerCase();
	const rStats = db.rooms[u];
	let score = 0;
	const reasons = [];

	// 1. Direct room affinity (watch time + visits + recency)
	if(rStats && rStats.seconds > 0) {
		const minWatched = rStats.seconds / 60;
		score += Math.log1p(minWatched) * 18 + Math.min(rStats.visits || 0, 20) * 2.5;
		if(rStats.lastSeen) {
			const daysAgo = Math.max(0, (Date.now() - rStats.lastSeen) / 86400000);
			if(daysAgo <= 14) {
				score += 8 * Math.exp(-daysAgo / 7);
			}
		}
		if(rStats.seconds >= 60) {
			reasons.push('Watched ' + watchFormatDuration(rStats.seconds));
		}
		else if(rStats.visits > 1) {
			reasons.push('Visited ' + rStats.visits + '×');
		}
	}

	// 2. Tag affinity (weighted by watch time, top 6 matching tags with diminishing returns)
	const tagValues = Object.values(db.tags);
	const maxTagSec = tagValues.length > 0 ? Math.max(...tagValues) : 0;
	if(maxTagSec > 0 && Array.isArray(room.tags) && room.tags.length > 0) {
		const matched = room.tags
			.map(t => ({ tag: t, sec: db.tags[t] || 0 }))
			.filter(x => x.sec > 0)
			.sort((a, b) => b.sec - a.sec)
			.slice(0, 6);
		if(matched.length > 0) {
			let tagScore = 0;
			matched.forEach((m, idx) => {
				tagScore += Math.sqrt(m.sec / maxTagSec) * (20 / (1 + idx * 0.45));
			});
			score += tagScore;
			if(reasons.length === 0) {
				reasons.push('Matches ' + matched.slice(0, 2).map(m => '#' + m.tag).join(', '));
			}
		}
	}

	// 3. Gender affinity
	const totalGenderSec = Object.values(db.genders).reduce((a, b) => a + b, 0);
	if(totalGenderSec >= 300 && room.gender && db.genders[room.gender]) {
		score += (db.genders[room.gender] / totalGenderSec) * 15;
	}

	// 4. Discovery quality & audience baseline
	score += Math.log10(Math.max(10, room.numUsers || 10)) * 2.5 + (room.isHd ? 2 : 0);

	return {
		score,
		reason: reasons[0] || '',
		watchedSeconds: rStats?.seconds || 0,
		visits: rStats?.visits || 0
	};
}

function watchEscapeHTML(str) {
	return String(str ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function watchStatsEnsureDOM() {
	if(document.getElementById('cb-enh-watch-overlay')) {
		return;
	}
	addStyle(`
		#cb-enh-watch-overlay {
			position: fixed; inset: 0; z-index: 2147483647; display: none;
			align-items: center; justify-content: center; padding: 20px;
			background: rgba(2, 6, 23, 0.84); backdrop-filter: blur(8px);
			color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif;
		}
		#cb-enh-watch-overlay.open { display: flex; }
		.cb-enh-watch-modal {
			width: min(980px, 96vw); max-height: 88vh; display: flex; flex-direction: column;
			background: #0f172a; border: 1px solid #334155; border-radius: 12px;
			box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65); overflow: hidden;
		}
		.cb-enh-watch-head {
			display: flex; align-items: center; justify-content: space-between; gap: 12px;
			padding: 14px 18px; border-bottom: 1px solid #1e293b; background: #020617;
		}
		.cb-enh-watch-title { font-size: 16px; font-weight: 700; color: #f8fafc; }
		.cb-enh-watch-kpis {
			display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
			gap: 10px; padding: 12px 18px; border-bottom: 1px solid #1e293b; background: #0b1120;
		}
		.cb-enh-watch-kpi {
			background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 8px 12px;
		}
		.cb-enh-watch-kpi-lbl { font-size: 11px; color: #94a3b8; font-weight: 600; }
		.cb-enh-watch-kpi-val { font-size: 18px; font-weight: 800; color: #f8fafc; margin-top: 2px; }
		.cb-enh-watch-toolbar {
			display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
			padding: 10px 18px; border-bottom: 1px solid #1e293b;
		}
		.cb-enh-watch-tab {
			background: #1e293b; color: #cbd5e1; border: 1px solid #334155; border-radius: 6px;
			padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer;
		}
		.cb-enh-watch-tab.active { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-enh-watch-body {
			flex: 1 1 auto; min-height: 220px; overflow-y: auto; padding: 14px 18px;
		}
		.cb-enh-watch-row {
			display: grid; grid-template-columns: 36px minmax(140px, 1.3fr) 70px 80px 90px minmax(140px, 1.5fr) auto;
			align-items: center; gap: 10px; padding: 8px 10px; border-bottom: 1px solid #1e293b;
			font-size: 12px;
		}
		.cb-enh-watch-row:hover { background: rgba(30, 41, 59, 0.55); }
		.cb-enh-watch-row.hdr {
			font-weight: 700; color: #94a3b8; font-size: 11px; text-transform: uppercase;
			border-bottom: 1px solid #334155; background: #0b1120; position: sticky; top: 0;
		}
		.cb-enh-watch-user { color: #93c5fd; font-weight: 700; text-decoration: none; cursor: pointer; }
		.cb-enh-watch-user:hover { text-decoration: underline; }
		.cb-enh-watch-bar-wrap {
			height: 8px; background: #1e293b; border-radius: 999px; overflow: hidden; flex: 1;
		}
		.cb-enh-watch-bar { height: 100%; background: linear-gradient(90deg, #6366f1, #38bdf8); border-radius: 999px; }
		.cb-enh-watch-tag-row {
			display: flex; align-items: center; gap: 12px; padding: 8px 10px;
			border-bottom: 1px solid #1e293b; font-size: 12px;
		}
		.cb-enh-watch-db-box {
			display: flex; flex-direction: column; gap: 12px; max-width: 720px; font-size: 13px;
		}
		.cb-enh-watch-db-box textarea {
			width: 100%; min-height: 120px; background: #020617; color: #e2e8f0;
			border: 1px solid #334155; border-radius: 8px; padding: 10px; font-family: monospace; font-size: 11px;
		}
		.cb-enh-watch-filterbar {
			display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
			padding: 8px 18px; border-bottom: 1px solid #1e293b; background: #0b1120;
		}
		#cb-enh-watch-charts {
			display: none; grid-template-columns: repeat(4, minmax(180px, 1fr)); gap: 10px;
			padding: 12px 18px; border-bottom: 1px solid #1e293b; background: #090f1d;
		}
		#cb-enh-watch-charts.open { display: grid; }
		@media (max-width: 960px) {
			#cb-enh-watch-charts { grid-template-columns: repeat(2, minmax(180px, 1fr)); }
		}
	`);

	document.body.insertAdjacentHTML('beforeend', `
		<div id="cb-enh-watch-overlay">
			<div class="cb-enh-watch-modal">
				<div class="cb-enh-watch-head">
					<div class="cb-enh-watch-title">📊 Watch History, Time Tracker & Personalized Stats</div>
					<button type="button" class="cb-enh-disc-btn exit-btn" id="cb-enh-watch-close">✕ Close</button>
				</div>
				<div class="cb-enh-watch-kpis" id="cb-enh-watch-kpis"></div>
				<div class="cb-enh-watch-toolbar">
					<button type="button" class="cb-enh-watch-tab active" data-tab="rooms">Top Rooms (Users)</button>
					<button type="button" class="cb-enh-watch-tab" data-tab="tags">Top Tags</button>
					<button type="button" class="cb-enh-watch-tab" data-tab="db">Database & Backup</button>
					<button type="button" class="cb-enh-disc-btn active" id="cb-enh-watch-charts-btn" title="Toggle Watch History Pie & XY Charts">📈 Charts</button>
					<input type="text" id="cb-enh-watch-search" class="cb-enh-disc-input" style="margin-left:auto;min-width:170px;" placeholder="Search user or tag...">
					<select id="cb-enh-watch-sort" class="cb-enh-disc-input">
						<option value="time_desc">Most Time Spent</option>
						<option value="recent_desc">Recently Watched</option>
						<option value="visits_desc">Most Visits</option>
						<option value="name_asc">Name A–Z</option>
					</select>
				</div>
				<div class="cb-enh-watch-filterbar">
					<input type="text" id="cb-enh-watch-inc" class="cb-enh-disc-input" style="flex:1 1 200px;" placeholder="Include (tags, country, gender: e.g. f, US, lovense)">
					<input type="text" id="cb-enh-watch-exc" class="cb-enh-disc-input" style="flex:1 1 200px;" placeholder="Exclude (tags, country, gender: e.g. m, CO, anal)">
					<button type="button" class="cb-enh-disc-btn" id="cb-enh-watch-filter-clear" style="display:none;color:#fca5a5;border-color:#7f1d1d;">✕ Clear Filters</button>
				</div>
				<div id="cb-enh-watch-charts" class="open"></div>
				<div class="cb-enh-watch-body" id="cb-enh-watch-body"></div>
			</div>
		</div>
	`);
}

function watchStatsRender() {
	const kpisEl = document.getElementById('cb-enh-watch-kpis');
	const bodyEl = document.getElementById('cb-enh-watch-body');
	if(!kpisEl || !bodyEl) {
		return;
	}
	const db = watchLoadSync();
	const roomEntries = Object.entries(db.rooms);
	const totalVisits = roomEntries.reduce((sum, [, r]) => sum + (r.visits || 0), 0);
	const todaySec = db.daily[watchTodayKey()] || 0;
	const tagCount = Object.keys(db.tags).length;

	kpisEl.innerHTML = `
		<div class="cb-enh-watch-kpi"><div class="cb-enh-watch-kpi-lbl">Total Watch Time</div><div class="cb-enh-watch-kpi-val">${watchFormatDuration(db.totalSeconds)}</div></div>
		<div class="cb-enh-watch-kpi"><div class="cb-enh-watch-kpi-lbl">Today</div><div class="cb-enh-watch-kpi-val">${watchFormatDuration(todaySec)}</div></div>
		<div class="cb-enh-watch-kpi"><div class="cb-enh-watch-kpi-lbl">Rooms Tracked</div><div class="cb-enh-watch-kpi-val">${roomEntries.length}</div></div>
		<div class="cb-enh-watch-kpi"><div class="cb-enh-watch-kpi-lbl">Total Visits</div><div class="cb-enh-watch-kpi-val">${totalVisits}</div></div>
		<div class="cb-enh-watch-kpi"><div class="cb-enh-watch-kpi-lbl">Tracked Tags</div><div class="cb-enh-watch-kpi-val">${tagCount}</div></div>
	`;

	const q = gWatchStatsQuery.trim().toLowerCase();
	const parseTokens = (s) => String(s || '').split(',').map(x => x.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
	const incTokens = parseTokens(gWatchStatsInclude);
	const excTokens = parseTokens(gWatchStatsExclude);
	const clearBtn = document.getElementById('cb-enh-watch-filter-clear');
	if(clearBtn) {
		clearBtn.style.display = (q || incTokens.length || excTokens.length) ? 'inline-block' : 'none';
	}
	const incInputEl = document.getElementById('cb-enh-watch-inc');
	if(incInputEl && incInputEl.value !== gWatchStatsInclude) incInputEl.value = gWatchStatsInclude;
	const excInputEl = document.getElementById('cb-enh-watch-exc');
	if(excInputEl && excInputEl.value !== gWatchStatsExclude) excInputEl.value = gWatchStatsExclude;

	const roomMatchesFilters = (r) => {
		const tags = Object.keys(r.tags || {});
		const hay = [r.user, r.gender || '', r.country || '', ...tags].join(' ').toLowerCase();
		if(q && !hay.includes(q)) return false;
		if(incTokens.length > 0 && !incTokens.every(tok => {
			if(tok === 'f' || tok === 'm' || tok === 'c' || tok === 't') {
				return (r.gender || '').toLowerCase() === tok || tags.includes(tok);
			}
			return hay.includes(tok);
		})) return false;
		if(excTokens.length > 0 && excTokens.some(tok => {
			if(tok === 'f' || tok === 'm' || tok === 'c' || tok === 't') {
				return (r.gender || '').toLowerCase() === tok || tags.includes(tok);
			}
			return hay.includes(tok);
		})) return false;
		return true;
	};

	const filteredRooms = roomEntries.map(([user, r]) => ({ user, ...r })).filter(roomMatchesFilters);

	const chartsEl = document.getElementById('cb-enh-watch-charts');
	if(chartsEl) {
		chartsEl.classList.toggle('open', gWatchStatsChartsOpen);
		document.getElementById('cb-enh-watch-charts-btn')?.classList.toggle('active', gWatchStatsChartsOpen);
		if(gWatchStatsChartsOpen) {
			chartsEl.replaceChildren();
			// 1. Gender Mix Pie (watch minutes)
			const gMins = { f: 0, c: 0, m: 0, t: 0 };
			filteredRooms.forEach(r => {
				const g = (r.gender || '').toLowerCase();
				if(gMins[g] !== undefined) gMins[g] += Math.max(1, Math.round((r.seconds || 0) / 60));
			});
			const gItems = [
				{ label: 'Women', count: gMins.f, value: 'f', color: '#ec4899' },
				{ label: 'Couples', count: gMins.c, value: 'c', color: '#3b82f6' },
				{ label: 'Men', count: gMins.m, value: 'm', color: '#10b981' },
				{ label: 'Trans', count: gMins.t, value: 't', color: '#8b5cf6' }
			].filter(it => it.count > 0);
			chartsEl.appendChild(discoverBuildPieChartCard('Gender Mins (Pie)', gItems, 'watch-chart-inc'));

			// 2. Top Countries Pie (rooms/time)
			const cMap = new Map();
			filteredRooms.forEach(r => {
				const c = (r.country || 'Unknown').toUpperCase();
				cMap.set(c, (cMap.get(c) || 0) + 1);
			});
			const cSorted = Array.from(cMap.entries()).sort((a, b) => b[1] - a[1]);
			const cItems = cSorted.slice(0, 6).map(([c, count]) => ({ label: c, count, value: c === 'UNKNOWN' ? '' : c }));
			const cOther = cSorted.slice(6).reduce((s, x) => s + x[1], 0);
			if(cOther > 0) cItems.push({ label: 'Other', count: cOther, value: '' });
			chartsEl.appendChild(discoverBuildPieChartCard('Countries (Pie)', cItems, 'watch-chart-inc'));

			// 3. Daily Watch Mins XY (last 7 days)
			const dailyEntries = Object.entries(db.daily || {}).sort((a, b) => a[0].localeCompare(b[0])).slice(-7);
			const dItems = dailyEntries.map(([d, sec]) => ({
				label: d.slice(5),
				count: Math.max(1, Math.round(sec / 60)),
				color: '#38bdf8'
			}));
			if(dItems.length === 0) dItems.push({ label: 'Today', count: 0, color: '#38bdf8' });
			chartsEl.appendChild(discoverBuildBarChartCard('Daily Mins (XY)', dItems, 'watch-chart-day'));

			// 4. Top Tags XY (filtered rooms)
			const tMap = new Map();
			filteredRooms.forEach(r => {
				Object.entries(r.tags || {}).forEach(([t, sec]) => {
					tMap.set(t, (tMap.get(t) || 0) + Math.max(1, Math.round((sec || 0) / 60)));
				});
			});
			const tItems = Array.from(tMap.entries())
				.sort((a, b) => b[1] - a[1])
				.slice(0, 6)
				.map(([t, count]) => ({ label: t.slice(0, 8), count, value: t, color: '#a855f7' }));
			chartsEl.appendChild(discoverBuildBarChartCard('Top Tags Mins (XY)', tItems, 'watch-chart-inc'));
		}
	}

	if(gWatchStatsTab === 'rooms') {
		const rows = filteredRooms;
		rows.sort((a, b) => {
			switch(gWatchStatsSort) {
				case 'recent_desc': return (b.lastSeen || 0) - (a.lastSeen || 0);
				case 'visits_desc': return (b.visits || 0) - (a.visits || 0);
				case 'name_asc': return a.user.localeCompare(b.user);
				default: return (b.seconds || 0) - (a.seconds || 0);
			}
		});
		if(rows.length === 0) {
			bodyEl.innerHTML = '<div style="padding:28px;text-align:center;color:#94a3b8;">No tracked rooms yet. Watch any room, Room Theater, Live Stage, or unmuted Discover preview and your stats will appear here automatically.</div>';
			return;
		}
		const html = ['<div class="cb-enh-watch-row hdr"><span>#</span><span>User</span><span>Time</span><span>Visits</span><span>Last Seen</span><span>Top Tags</span><span>Actions</span></div>'];
		rows.slice(0, 200).forEach((r, idx) => {
			const topTags = Object.entries(r.tags || {})
				.sort((a, b) => b[1] - a[1])
				.slice(0, 4)
				.map(([t]) => '#' + watchEscapeHTML(t))
				.join(' ');
			const uEsc = watchEscapeHTML(r.user);
			html.push(`
				<div class="cb-enh-watch-row" data-user="${uEsc}">
					<span style="color:#64748b;">${idx + 1}</span>
					<span><a class="cb-enh-watch-user" href="/${encodeURIComponent(r.user)}/" target="_blank">${uEsc}</a> ${r.gender ? '<span style="color:#64748b;">(' + watchEscapeHTML(r.gender.toUpperCase()) + ')</span>' : ''}</span>
					<span style="font-weight:700;color:#c4b5fd;">${watchFormatDuration(r.seconds)}</span>
					<span>${r.visits || 0}</span>
					<span style="color:#94a3b8;">${watchFormatAgo(r.lastSeen)}</span>
					<span style="color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${topTags}">${topTags || '—'}</span>
					<span style="display:flex;gap:4px;">
						<button type="button" class="cb-enh-disc-btn cb-enh-watch-theater" data-user="${uEsc}" title="Open in Room Theater">⛶</button>
						<button type="button" class="cb-enh-disc-btn cb-enh-watch-stage" data-user="${uEsc}" title="Add to Live Stage">+Stage</button>
						<button type="button" class="cb-enh-disc-btn cb-enh-watch-del" data-user="${uEsc}" title="Remove from history">✕</button>
					</span>
				</div>
			`);
		});
		bodyEl.innerHTML = html.join('');
		return;
	}

	if(gWatchStatsTab === 'tags') {
		let tags = Object.entries(db.tags).map(([tag, sec]) => ({ tag, sec }));
		if(q) {
			tags = tags.filter(x => x.tag.includes(q.replace(/^#/, '')));
		}
		if(incTokens.length > 0) {
			tags = tags.filter(x => incTokens.some(tok => x.tag.includes(tok)));
		}
		if(excTokens.length > 0) {
			tags = tags.filter(x => !excTokens.some(tok => x.tag.includes(tok)));
		}
		tags.sort((a, b) => b.sec - a.sec);
		if(tags.length === 0) {
			bodyEl.innerHTML = '<div style="padding:28px;text-align:center;color:#94a3b8;">No tracked tags yet.</div>';
			return;
		}
		const maxSec = tags[0].sec || 1;
		bodyEl.innerHTML = tags.slice(0, 120).map((item, idx) => {
			const pct = Math.max(2, Math.round((item.sec / maxSec) * 100));
			const tEsc = watchEscapeHTML(item.tag);
			return `
				<div class="cb-enh-watch-tag-row">
					<span style="width:28px;color:#64748b;">${idx + 1}</span>
					<span style="min-width:150px;font-weight:700;color:#93c5fd;">#${tEsc}</span>
					<div class="cb-enh-watch-bar-wrap"><div class="cb-enh-watch-bar" style="width:${pct}%"></div></div>
					<span style="min-width:65px;text-align:right;font-weight:700;">${watchFormatDuration(item.sec)}</span>
					<button type="button" class="cb-enh-disc-btn cb-enh-watch-filter-tag" data-tag="${tEsc}">Discover</button>
				</div>
			`;
		}).join('');
		return;
	}

	const hasGM = typeof GM !== 'undefined' && typeof GM.setValue === 'function';
	bodyEl.innerHTML = `
		<div class="cb-enh-watch-db-box">
			<div>Persistent storage backend: <strong>${hasGM ? 'Tampermonkey GM Storage + localStorage cache' : 'localStorage'}</strong> (key: <code>${WATCH_DB_KEY}</code>)</div>
			<div style="display:flex;flex-wrap:wrap;gap:8px;">
				<button type="button" class="cb-enh-disc-btn active" id="cb-enh-watch-export">⬇ Export JSON Backup</button>
				<button type="button" class="cb-enh-disc-btn emerald" id="cb-enh-watch-import-btn">⬆ Import / Merge JSON</button>
				<button type="button" class="cb-enh-disc-btn exit-btn" style="margin-left:0;" id="cb-enh-watch-clear">🗑 Reset All Watch Data</button>
			</div>
			<div>
				<label style="display:block;margin-bottom:6px;color:#94a3b8;font-weight:600;">Paste JSON backup here to import &amp; merge:</label>
				<textarea id="cb-enh-watch-import-text" placeholder='{"version":1,"totalSeconds":...,"rooms":{...}}'></textarea>
			</div>
		</div>
	`;
}

function watchStatsOpen() {
	watchStatsEnsureDOM();
	gWatchStatsOpen = true;
	document.getElementById('cb-enh-watch-overlay')?.classList.add('open');
	watchStatsRender();
}

function watchStatsClose() {
	gWatchStatsOpen = false;
	document.getElementById('cb-enh-watch-overlay')?.classList.remove('open');
}

function initWatchTracker() {
	if(isMultiViewPage()) {
		return;
	}
	watchLoadSync();
	watchHydrateGM();
	watchStatsEnsureDOM();

	if(typeof GM !== 'undefined' && typeof GM.registerMenuCommand === 'function') {
		try {
			GM.registerMenuCommand('📊 Watch History & Stats', () => watchStatsOpen());
		}
		catch(_) {}
	}

	setInterval(() => {
		const active = watchCollectActiveEntries();
		if(active.length > 0) {
			watchRecordTick(active, Math.round(WATCH_TICK_MS / 1000));
		}
	}, WATCH_TICK_MS);

	window.addEventListener('pagehide', () => watchSaveDB(true));
	document.addEventListener('visibilitychange', () => {
		if(document.hidden) {
			watchSaveDB(true);
		}
	});

	document.addEventListener('input', (e) => {
		if(e.target.id === 'cb-enh-watch-search') {
			gWatchStatsQuery = e.target.value;
			watchStatsRender();
		}
		else if(e.target.id === 'cb-enh-watch-inc') {
			gWatchStatsInclude = e.target.value;
			watchStatsRender();
		}
		else if(e.target.id === 'cb-enh-watch-exc') {
			gWatchStatsExclude = e.target.value;
			watchStatsRender();
		}
	});
	document.addEventListener('change', (e) => {
		if(e.target.id === 'cb-enh-watch-sort') {
			gWatchStatsSort = e.target.value;
			watchStatsRender();
		}
	});
	document.addEventListener('click', (e) => {
		if(!gWatchStatsOpen) {
			return;
		}
		if(e.target.closest('#cb-enh-watch-close') || e.target.id === 'cb-enh-watch-overlay') {
			watchStatsClose();
			return;
		}
		if(e.target.closest('#cb-enh-watch-charts-btn')) {
			gWatchStatsChartsOpen = !gWatchStatsChartsOpen;
			watchStatsRender();
			return;
		}
		if(e.target.closest('#cb-enh-watch-filter-clear')) {
			gWatchStatsQuery = '';
			gWatchStatsInclude = '';
			gWatchStatsExclude = '';
			const sEl = document.getElementById('cb-enh-watch-search');
			if(sEl) sEl.value = '';
			watchStatsRender();
			return;
		}
		const watchChartInc = e.target.closest('[data-watch-chart-inc]');
		if(watchChartInc && watchChartInc.dataset.watchChartInc) {
			const tok = watchChartInc.dataset.watchChartInc;
			const cur = gWatchStatsInclude.split(',').map(s => s.trim()).filter(Boolean);
			const idx = cur.findIndex(x => x.toLowerCase() === tok.toLowerCase());
			if(idx >= 0) cur.splice(idx, 1);
			else cur.push(tok);
			gWatchStatsInclude = cur.join(', ');
			watchStatsRender();
			return;
		}
		const tabBtn = e.target.closest('.cb-enh-watch-tab');
		if(tabBtn) {
			gWatchStatsTab = tabBtn.dataset.tab || 'rooms';
			document.querySelectorAll('.cb-enh-watch-tab').forEach(b => b.classList.toggle('active', b === tabBtn));
			watchStatsRender();
			return;
		}
		const theaterBtn = e.target.closest('.cb-enh-watch-theater');
		if(theaterBtn) {
			watchStatsClose();
			roomTheaterOpen(theaterBtn.dataset.user);
			return;
		}
		const stageBtn = e.target.closest('.cb-enh-watch-stage');
		if(stageBtn) {
			stageAddRoom(stageBtn.dataset.user, false);
			stageBtn.textContent = '✓Added';
			return;
		}
		const delBtn = e.target.closest('.cb-enh-watch-del');
		if(delBtn) {
			const u = delBtn.dataset.user;
			const db = watchLoadSync();
			delete db.rooms[u];
			watchSaveDB(true);
			watchStatsRender();
			return;
		}
		const tagBtn = e.target.closest('.cb-enh-watch-filter-tag');
		if(tagBtn) {
			gDiscoverFilters.includeTags = tagBtn.dataset.tag || '';
			watchStatsClose();
			discoverOpen();
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
			return;
		}
		if(e.target.closest('#cb-enh-watch-export')) {
			const dataStr = JSON.stringify(watchLoadSync(), null, 2);
			const blob = new Blob([dataStr], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `cb-enh-watch-history-${watchTodayKey()}.json`;
			a.click();
			setTimeout(() => URL.revokeObjectURL(url), 5000);
			return;
		}
		if(e.target.closest('#cb-enh-watch-import-btn')) {
			const ta = document.getElementById('cb-enh-watch-import-text');
			if(!ta || !ta.value.trim()) {
				return;
			}
			try {
				const parsed = JSON.parse(ta.value);
				gWatchDB = watchMergeDB(watchLoadSync(), parsed, 'merge');
				watchSaveDB(true);
				ta.value = '';
				watchStatsRender();
			}
			catch(err) {
				alert('Invalid JSON backup: ' + (err?.message || err));
			}
			return;
		}
		if(e.target.closest('#cb-enh-watch-clear')) {
			if(confirm('Clear all tracked watch history, room times, and tag stats?')) {
				gWatchDB = watchCreateEmptyDB();
				gWatchSessionVisits = Object.create(null);
				watchSaveDB(true);
				watchStatsRender();
			}
		}
	});
	document.addEventListener('keydown', (e) => {
		if(gWatchStatsOpen && e.key === 'Escape') {
			e.preventDefault();
			watchStatsClose();
		}
	});
}

let gRadarSettingsOpen = false;
let gRadarSettingsTab = 'settings';

function radarSettingsEnsureDOM() {
	if(document.getElementById('cb-radar-settings-overlay')) {
		return;
	}
	addStyle(`
		#cb-radar-settings-overlay {
			position: fixed; inset: 0; z-index: 2147483647;
			background: rgba(2, 6, 23, 0.82); backdrop-filter: blur(5px);
			display: none; align-items: center; justify-content: center; padding: 18px;
			font-family: system-ui, -apple-system, sans-serif; color: #e2e8f0;
		}
		#cb-radar-settings-overlay.open { display: flex; }
		#cb-radar-settings-modal {
			width: min(860px, 96vw); height: min(720px, 88vh); max-height: 88vh; display: flex; flex-direction: column;
			background: #0f172a; border: 1px solid #334155; border-radius: 12px;
			box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72); overflow: hidden;
		}
		.cb-rs-head {
			flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px;
			padding: 12px 16px; background: #1e293b; border-bottom: 1px solid #334155;
		}
		.cb-rs-title { font-size: 15px; font-weight: 800; color: #f8fafc; display: flex; align-items: center; gap: 8px; }
		.cb-rs-ver { font-size: 11px; font-weight: 700; background: #1d4ed8; color: #dbeafe; padding: 2px 7px; border-radius: 999px; }
		.cb-rs-tabs { flex: 0 0 auto; display: flex; gap: 6px; padding: 10px 16px; background: #0b1120; border-bottom: 1px solid #1e293b; flex-wrap: wrap; }
		.cb-rs-tab {
			background: #1e293b; color: #94a3b8; border: 1px solid #334155; border-radius: 6px;
			padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer;
		}
		.cb-rs-tab.active { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-rs-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
		.cb-rs-pane { display: none; flex-direction: column; gap: 12px; }
		.cb-rs-pane.active { display: flex; }
		.cb-rs-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 12px; }
		.cb-rs-card {
			background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 12px;
			display: flex; flex-direction: column; gap: 8px;
		}
		.cb-rs-card h4 { margin: 0; font-size: 13px; font-weight: 700; color: #f8fafc; }
		.cb-rs-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; color: #cbd5e1; }
		.cb-rs-row select, .cb-rs-row input[type="checkbox"] { cursor: pointer; }
		.cb-rs-select {
			background: #0f172a; color: #e2e8f0; border: 1px solid #475569; border-radius: 5px;
			padding: 4px 8px; font-size: 12px;
		}
		.cb-rs-btn {
			background: #1e293b; color: #e2e8f0; border: 1px solid #475569; border-radius: 6px;
			padding: 6px 11px; font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: none;
			display: inline-flex; align-items: center; justify-content: center; gap: 5px;
		}
		.cb-rs-btn:hover { background: #334155; }
		.cb-rs-btn.primary { background: #2563eb; border-color: #60a5fa; color: #fff; }
		.cb-rs-btn.danger { background: #7f1d1d; border-color: #ef4444; color: #fee2e2; }
		.cb-rs-guide-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #cbd5e1; line-height: 1.5; }
		.cb-rs-kbd {
			display: inline-block; background: #0f172a; border: 1px solid #475569; border-radius: 4px;
			padding: 1px 5px; font-size: 11px; font-family: monospace; color: #93c5fd;
		}
		.cb-rs-addr {
			background: #0f172a; border: 1px solid #334155; border-radius: 6px; padding: 8px 10px;
			font-family: monospace; font-size: 12px; color: #93c5fd; word-break: break-all;
			display: flex; align-items: center; justify-content: space-between; gap: 8px;
		}
		html.cb-radar-privacy-blur .cb-enh-disc-thumb-wrap img,
		html.cb-radar-privacy-blur .cb-enh-disc-thumb-wrap video,
		html.cb-radar-privacy-blur .cb-enh-disc-big-video-wrap video,
		html.cb-radar-privacy-blur #cb-enh-theater-video,
		html.cb-radar-privacy-blur .cb-enh-stage-tile video,
		html.cb-radar-privacy-blur .cb-theater-pick-thumb img,
		html.cb-radar-privacy-blur .cb-theater-pick-thumb video {
			filter: blur(24px) saturate(0.7) !important;
			transform: scale(1.08);
		}
		html.cb-radar-privacy-blur .cb-enh-disc-user,
		html.cb-radar-privacy-blur .cb-enh-disc-subj,
		html.cb-radar-privacy-blur .cb-enh-disc-tag,
		html.cb-radar-privacy-blur .cb-enh-disc-reason,
		html.cb-radar-privacy-blur .cb-enh-disc-tag-pill,
		html.cb-radar-privacy-blur .cb-enh-disc-big-title,
		html.cb-radar-privacy-blur .cb-enh-disc-big-meta,
		html.cb-radar-privacy-blur .cb-enh-stage-tile-name,
		html.cb-radar-privacy-blur #cb-enh-theater-title,
		html.cb-radar-privacy-blur #cb-enh-theater-fb-subject,
		html.cb-radar-privacy-blur #cb-enh-theater-fb-rules,
		html.cb-radar-privacy-blur .cb-theater-pick-name,
		html.cb-radar-privacy-blur .cb-enh-watch-user,
		html.cb-radar-privacy-blur .cb-enh-watch-filter-tag,
		html.cb-radar-privacy-blur #cb-enh-disc-tag-bubbles button,
		html.cb-radar-privacy-blur #cb-enh-disc-tag-bubbles span,
		html.cb-radar-privacy-blur #cb-enh-disc-q,
		html.cb-radar-privacy-blur #cb-enh-disc-f-inctags,
		html.cb-radar-privacy-blur #cb-enh-disc-f-exctags,
		html.cb-radar-privacy-blur #cb-enh-disc-preset-sel,
		html.cb-radar-privacy-blur #cb-enh-watch-filter,
		html.cb-radar-privacy-blur .cb-radar-chart-card[data-chart-filter="watch-chart-inc"] .cb-radar-chart-xlabel {
			filter: blur(6px) !important;
			user-select: none;
		}
	`);

	document.body.insertAdjacentHTML('beforeend', `
		<div id="cb-radar-settings-overlay">
			<div id="cb-radar-settings-modal" role="dialog" aria-modal="true" aria-label="Chaturbate Radar Settings and Guide">
				<div class="cb-rs-head">
					<div class="cb-rs-title">
						<span>📡 Chaturbate Radar</span>
						<span class="cb-rs-ver">v${gVersion}</span>
					</div>
					<button type="button" class="cb-rs-btn danger" id="cb-rs-close">✕ Close</button>
				</div>
				<div class="cb-rs-tabs">
					<button type="button" class="cb-rs-tab active" data-tab="settings">⚙ Global Settings</button>
					<button type="button" class="cb-rs-tab" data-tab="guide">📖 User Guide &amp; Shortcuts</button>
					<button type="button" class="cb-rs-tab" data-tab="support">💜 Support &amp; Donations</button>
				</div>
				<div class="cb-rs-body">
					<div class="cb-rs-pane active" data-pane="settings">
						<div class="cb-rs-grid">
							<div class="cb-rs-card">
								<h4>🔍 Discover Defaults</h4>
								<label class="cb-rs-row">
									<span>Live Preview Mode</span>
									<select id="cb-rs-live-mode" class="cb-rs-select">
										<option value="auto">Auto (Center Rows)</option>
										<option value="hover">Hover Only</option>
										<option value="off">Off (Manual ▶)</option>
									</select>
								</label>
								<label class="cb-rs-row">
									<span>Card Size</span>
									<select id="cb-rs-card-size" class="cb-rs-select">
										<option value="s">Small (S)</option>
										<option value="m">Medium (M)</option>
										<option value="l">Large (L)</option>
										<option value="xl">Extra Large (XL)</option>
										<option value="page">Page Grid</option>
									</select>
								</label>
								<label class="cb-rs-row">
									<span>Open Side Preview Pane</span>
									<input type="checkbox" id="cb-rs-side-preview">
								</label>
								<label class="cb-rs-row">
									<span>Restore Open Views on Refresh</span>
									<input type="checkbox" id="cb-rs-restore-views">
								</label>
								<label class="cb-rs-row" title="Blur stream thumbnails and videos for SFW screenshots/demos">
									<span>🫣 Privacy / Demo Blur</span>
									<input type="checkbox" id="cb-rs-privacy-blur">
								</label>
							</div>
							<div class="cb-rs-card">
								<h4>⛶ Theater &amp; 🎬 Stage Defaults</h4>
								<label class="cb-rs-row">
									<span>Theater Chat Panel</span>
									<input type="checkbox" id="cb-rs-theater-chat">
								</label>
								<label class="cb-rs-row">
									<span>☷ Streams Default Tab</span>
									<select id="cb-rs-picker-source" class="cb-rs-select">
										<option value="stage">Stage</option>
										<option value="discover">Discover</option>
									</select>
								</label>
								<label class="cb-rs-row">
									<span>Stage Layout</span>
									<select id="cb-rs-stage-layout" class="cb-rs-select">
										<option value="stage">Stage (1 + 8)</option>
										<option value="grid-2x2">Grid 2×2 (4)</option>
										<option value="grid-4x2">Grid 4×2 (8)</option>
										<option value="grid-2x4">Grid 2×4 (8)</option>
										<option value="grid-3x3">Grid 3×3 (9)</option>
									</select>
								</label>
								<label class="cb-rs-row">
									<span>Stage Max Active Streams</span>
									<select id="cb-rs-stage-max" class="cb-rs-select">
										<option value="9">9</option>
										<option value="8">8</option>
										<option value="6">6</option>
										<option value="4">4</option>
										<option value="2">2</option>
									</select>
								</label>
							</div>
						</div>
						<div class="cb-rs-card">
							<h4>🧰 Quick Actions</h4>
							<div style="display:flex;flex-wrap:wrap;gap:8px;">
								<button type="button" class="cb-rs-btn" id="cb-rs-open-history">📊 Open Watch History</button>
								<button type="button" class="cb-rs-btn" id="cb-rs-reset-filters">↺ Reset Discover Filters</button>
							</div>
						</div>
					</div>
					<div class="cb-rs-pane" data-pane="guide">
						<div class="cb-rs-grid">
							<div class="cb-rs-card">
								<h4>🔍 Discover &amp; Card Controls</h4>
								<ul class="cb-rs-guide-list">
									<li><strong>Click thumbnail / video</strong>: Opens the stream in full Theater mode.</li>
									<li><strong>Card footer icons</strong>: <span class="cb-rs-kbd">🔍</span> Hover/Side Zoom, <span class="cb-rs-kbd">🔇</span> Audio (<span class="cb-rs-kbd">Shift+Click</span> for solo), <span class="cb-rs-kbd">▶</span> Manual live preview, <span class="cb-rs-kbd">✕</span> Hide card temporarily.</li>
									<li><strong>Filters &amp; Bubbles</strong>: Click country, quality, age preset, or tag bubbles to include or exclude.</li>
									<li><strong>📈 Interactive Charts</strong>: Click any Pie slice or XY bar to filter live rooms (or filter Watch History).</li>
								</ul>
							</div>
							<div class="cb-rs-card">
								<h4>⛶ Theater &amp; 🎬 Live Stage</h4>
								<ul class="cb-rs-guide-list">
									<li><strong>Theater Navigation</strong>: Use <span class="cb-rs-kbd">◀ Prev</span> / <span class="cb-rs-kbd">Next ▶</span> (or <span class="cb-rs-kbd">←</span> / <span class="cb-rs-kbd">→</span> keys) to cycle Stage or Discover rooms depending on your <span class="cb-rs-kbd">☷ Streams</span> tab.</li>
									<li><strong>Shortcuts</strong>: <span class="cb-rs-kbd">M</span> toggles audio, <span class="cb-rs-kbd">Esc</span> closes Theater / Discover / Settings.</li>
									<li><strong>Live Stage</strong>: Drag tiles to reorder or swap Main Stage, group streams with <span class="cb-rs-kbd">+ Group</span>, and switch layouts anytime.</li>
									<li><strong>Zero Cross-Origin Permissions</strong>: Uses native browser <span class="cb-rs-kbd">fetch()</span> and CORS — no <span class="cb-rs-kbd">@connect</span> or third-party data requests.</li>
								</ul>
							</div>
						</div>
					</div>
					<div class="cb-rs-pane" data-pane="support">
						<div class="cb-rs-card">
							<h4>💜 Support Chaturbate Radar</h4>
							<p style="margin:0;font-size:12px;color:#cbd5e1;line-height:1.5;">
								Chaturbate Radar is 100% free, open-source, and has zero ads, miners, or hidden affiliate redirects.
								If you enjoy using it and want to support ongoing development, optional crypto donations are appreciated.
							</p>
							<div id="cb-rs-donate-body" style="display:flex;flex-direction:column;gap:8px;"></div>
						</div>
					</div>
				</div>
			</div>
		</div>
	`);
}

function radarSettingsRenderDonate() {
	const box = document.getElementById('cb-rs-donate-body');
	if(!box) {
		return;
	}
	const parts = [];
	if(RADAR_DONATE_CONFIG.kofiShopUrl) {
		parts.push(`<a class="cb-rs-btn primary" href="${RADAR_DONATE_CONFIG.kofiShopUrl}" target="_blank" rel="noopener">🚀 Get Chaturbate Radar Pro</a>`);
	}
	if(RADAR_DONATE_CONFIG.kofiUrl) {
		parts.push(`<a class="cb-rs-btn" href="${RADAR_DONATE_CONFIG.kofiUrl}" target="_blank" rel="noopener">☕ Support on Ko-fi</a>`);
	}
	if(RADAR_DONATE_CONFIG.btcpayUrl) {
		parts.push(`<a class="cb-rs-btn primary" href="${RADAR_DONATE_CONFIG.btcpayUrl}" target="_blank" rel="noopener">⚡ Donate via BTCPay Server</a>`);
	}
	if(RADAR_DONATE_CONFIG.btcAddress) {
		const btcUri = 'bitcoin:' + RADAR_DONATE_CONFIG.btcAddress;
		let qrHtml = '';
		try {
			if(typeof qrcode === 'function') {
				const qr = qrcode(0, 'M');
				qr.addData(btcUri);
				qr.make();
				qrHtml = `<div style="background:#fff;padding:10px;border-radius:8px;display:inline-flex;align-self:center;">${qr.createSvgTag({ cellSize: 4, margin: 2 })}</div>`;
			}
		}
		catch(_e) {}
		parts.push(`
			<div style="display:flex;flex-direction:column;gap:8px;align-items:stretch;">
				${qrHtml}
				<div style="display:flex;gap:8px;flex-wrap:wrap;">
					<a class="cb-rs-btn primary" href="${btcUri}" style="flex:1 1 180px;">₿ Open Bitcoin Wallet</a>
					<button type="button" class="cb-rs-btn cb-rs-copy" data-copy="${RADAR_DONATE_CONFIG.btcAddress}" style="flex:1 1 140px;">📋 Copy BTC Address</button>
				</div>
				<div class="cb-rs-addr"><span><strong>BTC:</strong> ${RADAR_DONATE_CONFIG.btcAddress}</span></div>
			</div>
		`);
	}
	if(RADAR_DONATE_CONFIG.xmrAddress) {
		parts.push(`<div class="cb-rs-addr"><span><strong>XMR:</strong> ${RADAR_DONATE_CONFIG.xmrAddress}</span><button type="button" class="cb-rs-btn cb-rs-copy" data-copy="${RADAR_DONATE_CONFIG.xmrAddress}">Copy</button></div>`);
	}
	if(parts.length === 0) {
		parts.push(`<div style="font-size:12px;color:#94a3b8;">No donation addresses configured yet. Add your BTC/XMR address or BTCPay Server URL to <code>RADAR_DONATE_CONFIG</code> in the script header.</div>`);
	}
	box.innerHTML = parts.join('');
}

function radarApplyPrivacyBlur(enabled) {
	document.documentElement?.classList.toggle('cb-radar-privacy-blur', Boolean(enabled));
}

function radarSettingsSync() {
	const liveSel = document.getElementById('cb-rs-live-mode');
	if(liveSel) liveSel.value = gDiscoverLiveMode;
	const sizeSel = document.getElementById('cb-rs-card-size');
	if(sizeSel) sizeSel.value = gDiscoverCardSize;
	const sideChk = document.getElementById('cb-rs-side-preview');
	if(sideChk) sideChk.checked = Boolean(gDiscoverSidePreview);
	const restoreChk = document.getElementById('cb-rs-restore-views');
	if(restoreChk) restoreChk.checked = getSetting('restoreViews') !== false;
	const blurChk = document.getElementById('cb-rs-privacy-blur');
	if(blurChk) blurChk.checked = getSetting('privacyBlur') === true;
	const chatChk = document.getElementById('cb-rs-theater-chat');
	if(chatChk) chatChk.checked = Boolean(gTheaterChatVisible);
	const pickSel = document.getElementById('cb-rs-picker-source');
	if(pickSel) pickSel.value = gTheaterPickerSource;
	const laySel = document.getElementById('cb-rs-stage-layout');
	if(laySel) laySel.value = gStageMode;
	const maxSel = document.getElementById('cb-rs-stage-max');
	if(maxSel) maxSel.value = String(stageGetMaxSlots());
	radarSettingsRenderDonate();
}

function radarSettingsSetTab(tab) {
	gRadarSettingsTab = tab || 'settings';
	document.querySelectorAll('#cb-radar-settings-modal .cb-rs-tab').forEach(btn => {
		btn.classList.toggle('active', btn.dataset.tab === gRadarSettingsTab);
	});
	document.querySelectorAll('#cb-radar-settings-modal .cb-rs-pane').forEach(pane => {
		pane.classList.toggle('active', pane.dataset.pane === gRadarSettingsTab);
	});
}

function radarSettingsOpen(tab = 'settings') {
	radarSettingsEnsureDOM();
	radarSettingsSync();
	radarSettingsSetTab(tab);
	gRadarSettingsOpen = true;
	document.getElementById('cb-radar-settings-overlay')?.classList.add('open');
}

function radarSettingsClose() {
	gRadarSettingsOpen = false;
	document.getElementById('cb-radar-settings-overlay')?.classList.remove('open');
}

function initRadarSettingsModal() {
	if(isMultiViewPage()) {
		return;
	}
	radarSettingsEnsureDOM();
	radarApplyPrivacyBlur(getSetting('privacyBlur') === true);
	registerMenuCommand('⚙ Settings & Guide', () => radarSettingsOpen('settings'));

	document.getElementById('cb-enh-stage-settings')?.addEventListener('click', () => radarSettingsOpen('settings'));
	document.getElementById('cb-enh-disc-settings')?.addEventListener('click', () => radarSettingsOpen('settings'));
	document.getElementById('cb-enh-theater-settings')?.addEventListener('click', () => radarSettingsOpen('settings'));

	const overlay = document.getElementById('cb-radar-settings-overlay');
	overlay?.addEventListener('click', (e) => {
		if(e.target === overlay || e.target.closest('#cb-rs-close')) {
			radarSettingsClose();
			return;
		}
		const tabBtn = e.target.closest('.cb-rs-tab[data-tab]');
		if(tabBtn) {
			radarSettingsSetTab(tabBtn.dataset.tab);
			return;
		}
		const copyBtn = e.target.closest('.cb-rs-copy[data-copy]');
		if(copyBtn) {
			navigator.clipboard?.writeText(copyBtn.dataset.copy).catch(() => {});
			const old = copyBtn.textContent;
			copyBtn.textContent = '✓ Copied';
			setTimeout(() => { copyBtn.textContent = old; }, 1400);
			return;
		}
		if(e.target.closest('#cb-rs-open-history')) {
			radarSettingsClose();
			watchStatsOpen();
			return;
		}
		if(e.target.closest('#cb-rs-reset-filters')) {
			gDiscoverFilters = discoverDefaultFilters();
			discoverSaveFilters();
			discoverSyncInputsFromFilters();
			discoverApplyFilters();
		}
	});

	document.getElementById('cb-rs-live-mode')?.addEventListener('change', (e) => {
		gDiscoverLiveMode = e.target.value;
		localStorage.setItem(DISCOVER_LIVE_MODE_KEY, gDiscoverLiveMode);
		discoverUpdateLiveButton();
		if(gDiscoverLiveMode === 'off') discoverStopAllPreviews();
		else if(gDiscoverLiveMode === 'auto' && gDiscoverOpen) discoverSyncAutoPreviews();
	});
	document.getElementById('cb-rs-card-size')?.addEventListener('change', (e) => {
		gDiscoverCardSize = e.target.value;
		localStorage.setItem(DISCOVER_SIZE_KEY, gDiscoverCardSize);
		discoverUpdateSizeButton();
		if(gDiscoverOpen) discoverRenderGrid();
	});
	document.getElementById('cb-rs-side-preview')?.addEventListener('change', (e) => {
		gDiscoverSidePreview = Boolean(e.target.checked);
		localStorage.setItem(DISCOVER_SIDE_PREVIEW_KEY, gDiscoverSidePreview ? '1' : '0');
		document.getElementById('cb-enh-disc-overlay')?.classList.toggle('side-preview-open', gDiscoverSidePreview);
		document.getElementById('cb-enh-disc-preview-toggle')?.classList.toggle('active', gDiscoverSidePreview);
		if(!gDiscoverSidePreview) discoverStopBigPreview('side');
	});
	document.getElementById('cb-rs-restore-views')?.addEventListener('change', (e) => {
		setSetting('restoreViews', Boolean(e.target.checked));
	});
	document.getElementById('cb-rs-privacy-blur')?.addEventListener('change', (e) => {
		const enabled = Boolean(e.target.checked);
		setSetting('privacyBlur', enabled);
		radarApplyPrivacyBlur(enabled);
	});
	document.getElementById('cb-rs-theater-chat')?.addEventListener('change', (e) => {
		gTheaterChatVisible = Boolean(e.target.checked);
		localStorage.setItem(THEATER_CHAT_KEY, gTheaterChatVisible ? '1' : '0');
		document.getElementById('cb-enh-theater-overlay')?.classList.toggle('chat-hidden', !gTheaterChatVisible);
		const chatBtn = document.getElementById('cb-enh-theater-chat-toggle');
		if(chatBtn) {
			chatBtn.classList.toggle('active', gTheaterChatVisible);
			chatBtn.textContent = gTheaterChatVisible ? 'Chat: On' : 'Chat: Off';
		}
	});
	document.getElementById('cb-rs-picker-source')?.addEventListener('change', (e) => {
		gTheaterPickerSource = e.target.value === 'discover' ? 'discover' : 'stage';
		localStorage.setItem(THEATER_PICKER_SOURCE_KEY, gTheaterPickerSource);
		if(gTheaterPickerOpen) roomTheaterPickerRender();
		roomTheaterSyncStageNav();
	});
	document.getElementById('cb-rs-stage-layout')?.addEventListener('change', (e) => {
		stageSetMode(e.target.value, true);
	});
	document.getElementById('cb-rs-stage-max')?.addEventListener('change', (e) => {
		stageSetMaxSlots(e.target.value, true, true);
	});

	document.addEventListener('keydown', (e) => {
		if(gRadarSettingsOpen && e.key === 'Escape') {
			e.preventDefault();
			e.stopImmediatePropagation();
			radarSettingsClose();
		}
	}, true);
}

function initRadar() {
	try {
		initLiveStage();
		initDiscover();
		initRoomTheater();
		initWatchTracker();
		initRadarSettingsModal();
		if(!isMultiViewPage() && getSetting('restoreViews') !== false) {
			gTheaterPickerSource = localStorage.getItem(THEATER_PICKER_SOURCE_KEY) === 'discover' ? 'discover' : 'stage';
			const shouldOpenStage = localStorage.getItem(STAGE_OPEN_KEY) === '1';
			const shouldOpenDiscover = localStorage.getItem(DISCOVER_OPEN_KEY) === '1';
			const shouldOpenPicker = localStorage.getItem(THEATER_PICKER_OPEN_KEY) === '1';
			let savedTheater = null;
			try {
				savedTheater = JSON.parse(localStorage.getItem(THEATER_STATE_KEY) || 'null');
			}
			catch(_e) {}
			if(shouldOpenStage) {
				stageOpen();
			}
			if(shouldOpenDiscover) {
				discoverOpen();
			}
			if(savedTheater?.open && savedTheater?.room) {
				roomTheaterOpen(savedTheater.room);
				if(shouldOpenPicker) {
					roomTheaterPickerToggle();
				}
			}
		}
	}
	catch(err) {
		console.error('[Chaturbate Radar] init error:', err);
	}
}

if(document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', initRadar, { once: true });
}
else {
	initRadar();
}
})();
