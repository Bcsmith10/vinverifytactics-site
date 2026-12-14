/* Copyright (c) 2026 VinVerifyTactics. All rights reserved. Proprietary; no copying or redistribution without written permission. */
/* REG 31 Assistant — private tool. Everything runs in this browser; photos and job data are never uploaded.
   The only thing sent out is the 17-character VIN, to NHTSA's free public VIN decoder, to suggest vehicle details.
   Verifier info, job log and the unfinished draft live in this phone's localStorage. Photos are never saved. */
(function () {
'use strict';

const $ = (id) => document.getElementById(id);
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};

/* ---------------- Practice mode ----------------
   Opened with ?practice=1. Uses sample photos and a made-up vehicle; nothing is saved to the real draft, job log or settings,
   the lookup is canned, and every form made is stamped PRACTICE so it can never pass for a real verification. */
const PRACTICE = /[?&]practice=1\b/.test(location.search);
const PVIN = '4T1B11HKXJU123456';
const PRACTICE_VPIC = { ModelYear: '2018', Make: 'TOYOTA', Model: 'Camry', BodyClass: 'Sedan/Saloon', Doors: '4', FuelTypePrimary: 'Gasoline', VehicleType: 'PASSENGER CAR', GVWR: 'Class 1: 6,000 lb or less (2,722 kg or less)', ErrorCode: '0' };
const PRACTICE_SETTINGS = { name: 'PRACTICE VERIFIER', lic: 'PRACTICE', addr: '1 Practice Way', city: 'Practiceville', state: 'CA', phone: '(555) 555-0100', email: 'practice@example.com', useloc: true, z1a: '125', z1b: '70', z2a: '140', z2b: '75', z3a: '175', z3b: '95' };

/* ---------------- VIN helpers ---------------- */
const TR = {A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,J:1,K:2,L:3,M:4,N:5,P:7,R:9,S:2,T:3,U:4,V:5,W:6,X:7,Y:8,Z:9};
const WT = [8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];
function vinChars(v) { return /^[A-HJ-NPR-Z0-9]{17}$/.test(v); }
function checkDigit(v) {
  let s = 0;
  for (let i = 0; i < 17; i++) {
    const c = v[i];
    const val = /\d/.test(c) ? +c : TR[c];
    if (val === undefined) return null;
    s += val * WT[i];
  }
  const r = s % 11;
  return r === 10 ? 'X' : String(r);
}
function vinValid(v) { return vinChars(v) && checkDigit(v) === v[8]; }
const YEARSEQ = 'ABCDEFGHJKLMNPRSTVWXY123456789';
function yearsFromVin(v) {
  if (v.length < 10) return [];
  const i = YEARSEQ.indexOf(v[9]);
  if (i < 0) return [];
  return [1980 + i, 2010 + i];
}

/* ---------------- State collection ---------------- */
const IDS = ['vin','cat','year','make','model','btm','wheels','motive','gvwr','engno','ohv_type','estwt','camplen','campwid','axles',
  'plate_type','plate_no','plate_state','plate_exp','s1','s1_other','s2','s2_other','s3','s3_other','s4_vin','s4_eng','s5','s5_page',
  's6_status','s6_ind','odo','odo_unit','odo_digits','docvin','s8_type','s8_cond','s9','s9_family','btmva','remarks',
  'loc_mode','loc_street','loc_city','loc_state','exec_at','exec_date','req_name','req_addr','fee','lastreg'];
const CHECKS = ['odo_none','f_door','f_air','cf_vin','cf_odo','cf_vpic','cf_label'];

function collect() {
  const S = {};
  IDS.forEach((id) => { S[id] = ($(id).value || '').trim(); });
  CHECKS.forEach((id) => { S[id] = $(id).checked; });
  S.vin = S.vin.toUpperCase().replace(/[^A-Z0-9]/g, '');
  S.docvin = S.docvin.toUpperCase().replace(/[^A-Z0-9]/g, '');
  S.gate = Array.from(document.querySelectorAll('.gate')).map((c) => c.checked);
  S.vpicN = document.querySelectorAll('.vpic').length;
  S.st = settings();
  if (S.st.useloc) { // DMV: the address block is where the vehicle is being verified
    S.loc_mode = 'other';
    S.st = Object.assign({}, S.st, { addr: S.loc_street, city: S.loc_city, state: S.loc_state, _loc: true });
  }
  return S;
}
function settings() { if (PRACTICE) return Object.assign({}, PRACTICE_SETTINGS); return Object.assign({ name:'', lic:'', addr:'', city:'', state:'CA', phone:'', email:'', useloc:true, z1a:'125', z1b:'70', z2a:'140', z2b:'75', z3a:'175', z3b:'95' }, LS.get('vvt_reg31_settings', {})); }
const FEE_KEYS = ['z1a', 'z1b', 'z2a', 'z2b', 'z3a', 'z3b'];
function renderFeeChips() {
  const box = $('feeChips'); if (!box) return;
  const st = settings(); box.innerHTML = '';
  FEE_KEYS.forEach((k) => {
    const v = String(st[k] || '').replace(/[^0-9.]/g, ''); if (!v) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + ($('fee').value === v ? ' on' : '');
    b.textContent = 'Zone ' + k[1] + (k[2] === 'b' ? ' add\u2019l' : '') + ' $' + v;
    b.onclick = () => { $('fee').value = v; $('fee').dispatchEvent(new Event('input', { bubbles: true })); renderFeeChips(); };
    box.appendChild(b);
  });
}

const MAKE_WMI = {"NISSAN": "1N4 1N6 JN1 JN8 3N1 5N1", "TOYOTA": "JT2 JT3 JT4 JTD JTE JTK JTM JTN 4T1 4T3 4T4 2T1 2T3 5TD 5TE 5TF 5TB 3TM 3TY", "LEXUS": "JTH JTJ 2T2", "HONDA": "1HG 2HG JHM 19X 3HG 5J6 5FN 2HK JHL 5FR JH2", "ACURA": "19U JH4", "FORD": "1FA 1FB 1FC 1FD 1FM 1FT 2FA 2FM 2FT 3FA 3FT 1ZV WF0", "CHEVROLET": "1G1 1GC 2G1 3G1 KL1 3GN 1GN 3GC", "GMC": "1GT 3GT 2GT 1GK", "BUICK": "1G4", "CADILLAC": "1G6", "HYUNDAI": "KMH 5NP 5NM KM8", "KIA": "KNA KND KNM 5XY 5XX 3KP", "SUBARU": "JF1 JF2 4S3 4S4", "MAZDA": "JM1 JM3 3MZ 3MD 4F2", "MITSUBISHI": "JA3 JA4 4A3 4A4", "VOLKSWAGEN": "1VW 3VW WVW WVG", "AUDI": "WAU WA1 TRU", "BMW": "WBA WBS WBY 5UX 5YM 4US WB1", "MERCEDES-BENZ": "WDB WDC WDD WDF 4JG 55S W1K W1N", "TESLA": "5YJ 7SA LRW", "VOLVO": "YV1 YV4 7JR", "INFINITI": "JNK JNR 5N3", "JAGUAR": "SAJ", "LAND ROVER": "SAL", "PORSCHE": "WP0 WP1", "MINI": "WMW", "FIAT": "ZFA", "KAWASAKI": "JKA", "YAMAHA": "JYA", "SUZUKI": "JS1 JS2 JS3 JS4", "HARLEY-DAVIDSON": "1HD", "DUCATI": "ZDM", "KTM": "VBK", "TRIUMPH": "SMT"};
const MAKE_EXTRA = ["CHRYSLER", "DODGE", "JEEP", "RAM", "LINCOLN", "MERCURY", "PONTIAC", "SATURN", "SCION", "GENESIS", "POLESTAR", "RIVIAN", "LUCID"];
/* ---------------- Validation ---------------- */
function evaluate(S) {
  const stops = [], miss = [], warns = [];
  const yr = parseInt(S.year, 10) || 0;
  const needStar = (code, what) => { if (['illegible','cannot','altered','missing','none'].includes(code)) stops.push(what + ' is marked "' + code + '" — the form says refer to CHP.' + (code === 'altered' ? ' If you see signs of tampering, alteration or obliteration, notify the nearest DMV Investigations Section immediately.' : '')); };

  if (S.gate.some(Boolean)) stops.push('A pre-check item applies. Per the REG 31 notes, this vehicle goes to the DMV or CHP, not a private verifier.');

  // VIN
  if (!S.vin) miss.push('VIN');
  else if (S.vin.length < 17) {
    if (yr >= 1981 || !yr) stops.push('VIN is shorter than 17 characters on a 1981-or-newer vehicle — refer to CHP.');
  } else if (!vinChars(S.vin)) miss.push('VIN has an invalid character (I, O and Q are never used)');
  else if (checkDigit(S.vin) !== S.vin[8]) {
    if (yr >= 1981 || !yr) stops.push('VIN check digit does not pass (position 9 should be ' + checkDigit(S.vin) + '). Re-read the VIN on the car; if it truly reads this way, it is a VIN problem — refer to CHP.');
  }

  if (!S.cat) miss.push('Category');
  if (!S.year) miss.push('Model year');
  if (!S.make) miss.push('Make');
  if (!S.model) miss.push('Model or series');
  if (!S.btm) miss.push('Body type model (BTM)');
  if (!S.wheels) miss.push('Number of wheels');
  if (!S.motive) miss.push('Motive power (fuel)');
  if ((S.cat === 'moto' || S.cat === 'ohv') && !S.engno) miss.push('Engine number (required for motorcycles and OHVs)');
  if (S.cat === 'ohv' && !S.ohv_type) miss.push('OHV complying / non-complying');
  if (S.plate_type === 'plate' && !S.plate_no) miss.push('Plate number');
  if (S.cat === 'moto') warns.push('Motorcycle: used motorcycles with no California record, and motorcycles with engine changes, must go to CHP. A motorcycle currently registered OHV, or title-only (C2), being registered for the street can only be verified by a DMV employee (see the form notes).');
  if (S.cat === 'ohv') warns.push('OHV: a vehicle originally manufactured and registered for off-highway use cannot be converted for on-highway use unless it is a dual-purpose vehicle (see the form notes).');
  // OHV complying / non-complying hint from the VIN (form notes)
  if (S.cat === 'ohv' && yr >= 2003 && S.vin.length === 17 && /[3C]/.test(S.vin[7]) && S.ohv_type !== 'noncomp') warns.push('A 2003-or-newer OHV with "' + S.vin[7] + '" in the 8th position of the VIN is a non-complying OHV (red sticker) per the form notes. Check the OHV type.');
  // Pickups: GVWR (not GVAR) decides the BTM
  { const pk = ['PK', '3C', '4C', 'SP'].includes(S.btm.toUpperCase()); const gv = parseInt(String(S.gvwr).replace(/[^0-9]/g, ''), 10) || 0;
    if (pk && gv > 11499) warns.push('GVWR ' + gv + ' is over 11,499 lb: a pickup that heavy takes BTM "VA" per the form notes.');
    else if (pk && !gv) warns.push('Pickup: read the GVWR from the federal label (not the GVAR). Under 11,499 lb the BTM is 3C, 4C, PK or SP; over that it is "VA".'); }

  ['s1','s2','s3'].forEach((k, i) => {
    if (!S[k]) miss.push('Section ' + (i + 1));
    else if (S[k] === 'other' && !S[k + '_other']) miss.push('Section ' + (i + 1) + ' "other" text');
  });

  if (!S.s4_vin) miss.push('Section 4 (VIN condition)'); else needStar(S.s4_vin, 'Section 4 VIN condition');
  if (S.cat === 'moto' || S.cat === 'ohv') { if (!S.s4_eng) miss.push('Section 4 (engine condition)'); else needStar(S.s4_eng, 'Section 4 engine condition'); }
  if (S.s4_vin && S.s4_vin !== 'ok' && !['illegible','cannot','altered','missing','none'].includes(S.s4_vin) && !S.remarks) miss.push('Remarks (explain the Section 4 choice)');

  if (!S.s6_status) miss.push('Section 6 (label status)');
  else if (['disagrees','illegible','altered','missing'].includes(S.s6_status)) stops.push('Section 6: the federal certification label is "' + S.s6_status + '" — the form says refer to CHP.');
  if (S.s6_status && S.s6_status !== 'pre1970' && !S.s6_ind) miss.push('Section 6 (what the label indicates)');
  if (S.s6_ind === 'importer' || S.s6_ind === 'other') stops.push('Section 6: a label showing an importer or another country\'s standards points to a grey-market import, which the form lists as a prohibited verification.');
  if (S.s6_ind === 'importer' && !S.remarks) miss.push('Remarks (importer name)');

  if (S.odo_none) { /* ok */ }
  else if (!/^\d{1,6}$/.test(S.odo)) miss.push('Odometer reading (digits only) or tick "No odometer"');

  if (!S.s8_type) miss.push('Section 8 (document type)');
  else if (S.s8_type === 'none') stops.push('No supporting ownership document — the form says this goes to DMV or CHP.');
  else if (S.s8_type === 'salvage') stops.push('A salvage certificate is not one of the permitted documents (title, MCO/MSO, SF 97-1, registration card).');
  if (S.s8_type && S.s8_type !== 'none' && !S.s8_cond) miss.push('Section 8 (document condition)');
  if (S.s8_cond === 'disagrees') warns.push('VIN on the vehicle disagrees with the document. The form has an owner Statement of Facts for this, but ask the DMV before proceeding.');
  if (S.s8_cond === 'remarks' && !S.remarks) miss.push('Remarks (explain the Section 8 choice)');

  if (!S.s9) miss.push('Section 9 (emission label)');
  else if (S.s9 === 'remarks' && !S.remarks) miss.push('Remarks (explain the Section 9 choice)');
  else if (S.s9 === 'none' && yr >= 1968 && S.cat !== 'ohv') warns.push('No emission label on a 1968-or-newer vehicle: double-check under the hood and on the radiator support, then explain in Remarks.');
  if (S.btm.toUpperCase() === 'VA' && !S.btmva) miss.push('BTM "VA" description');
  if (S.s5 === 'other' && !S.remarks) miss.push('Remarks (explain Section 5)');

  if (S.loc_mode === 'other' && (!S.loc_street || !S.loc_city || !S.loc_state)) miss.push('Where you verified (street, city, state)');
  if (!S.exec_date) miss.push('Date signed');
  { const jm = []; if (!S.req_name) jm.push('requester name'); if (!S.req_addr) jm.push('requester address'); if (!S.fee) jm.push('fee'); if (!S.lastreg) jm.push('state last registered');
    if (jm.length) miss.push('Job record (for your log): ' + jm.join(', ')); }
  if (!S.cf_vin) miss.push('Final check: confirm the VIN against the vehicle');
  if (!S.cf_odo && !S.odo_none) miss.push('Final check: confirm the odometer and unit');
  if (S.vpicN && !S.cf_vpic) miss.push('Final check: confirm the blue (auto-filled) vehicle details against the vehicle and the document');
  if (((S.s6_status && S.s6_status !== 'pre1970') || (S.s9 && S.s9 !== 'none')) && !S.cf_label) miss.push('Final check: confirm the door-jamb and emission label entries against the labels on the vehicle');
  const st = S.st;
  const stMiss = [];
  if (!st.name) stMiss.push('name'); if (!st.lic) stMiss.push('license #'); if (!st.addr && !st._loc) stMiss.push('address');
  if (!st.city && !st._loc) stMiss.push('city'); if (!st.state && !st._loc) stMiss.push('state'); if (!/\d{10}/.test((st.phone || '').replace(/\D/g, ''))) stMiss.push('10-digit phone'); if (!st.email) stMiss.push('email');
  if (stMiss.length) miss.push('Your verifier info (Settings): ' + stMiss.join(', '));

  return { stops, miss, warns };
}

function setStatus(el, cls, txt) { el.className = 'status ' + cls; el.textContent = txt; }

function refresh() {
  const S = collect();

  // visibility
  const mo = S.cat === 'moto' || S.cat === 'ohv';
  $('motoBox').classList.toggle('hidden', !mo);
  $('s4engWrap').classList.toggle('hidden', !mo);
  $('ohvBox').classList.toggle('hidden', S.cat !== 'ohv');
  $('trailerBox').classList.toggle('hidden', !['pti', 'cch', 'comm'].includes(S.cat));
  $('btmvaWrap').classList.toggle('hidden', S.btm.toUpperCase() !== 'VA');
  const plateOn = S.plate_type === 'plate';
  ['plate_no', 'plate_state', 'plate_exp'].forEach((id) => { $(id).disabled = !plateOn && S.plate_type !== 'dealer' && S.plate_type !== 'temp'; });
  const lockLoc = S.loc_mode === 'above' && !S.st._loc; $('loc_street').disabled = lockLoc; $('loc_city').disabled = lockLoc; $('loc_state').disabled = lockLoc; $('loc_mode').disabled = !!S.st._loc;

  // VIN status + year choices
  const vs = $('vinStatus');
  if (!S.vin) setStatus(vs, '', '');
  else if (S.vin.length < 17) setStatus(vs, 'warnx', S.vin.length + ' of 17 characters');
  else if (!vinChars(S.vin)) setStatus(vs, 'bad', 'Invalid character — VINs never contain I, O or Q.');
  else if (checkDigit(S.vin) === S.vin[8]) setStatus(vs, 'ok', '✓ 17 characters, check digit passes.');
  else setStatus(vs, 'bad', '✗ Check digit fails (9th character should be ' + checkDigit(S.vin) + '). A typo is likely — compare to the car.');
  syncYears(S.vin);

  // doc vin compare
  const ds = $('docStatus');
  if (S.docvin && S.vin) {
    if (S.docvin === S.vin) { setStatus(ds, 'ok', '✓ Document VIN matches the vehicle VIN.'); if (!S.s8_cond && !$('s8_cond').dataset.touched) $('s8_cond').value = 'agrees'; }
    else { setStatus(ds, 'bad', '✗ Document VIN differs from the vehicle VIN.'); if (!$('s8_cond').dataset.touched) $('s8_cond').value = 'disagrees'; }
  } else setStatus(ds, '', '');

  renderDocCompare();
  renderFeeChips();
  renderFinal(collect());
  const E = evaluate(collect());
  showList($('stopBox'), 'Do not sign this as a private verifier:', E.stops, true);
  showList($('missBox'), 'Still needed before the form can be created:', E.miss, false);
  showList($('warnBox'), 'Heads-up:', E.warns, false);
  const g = $('gateMsg');
  g.classList.toggle('hidden', !S.gate.some(Boolean));
  g.textContent = 'Refer this customer to the CHP (or DMV). Do not complete a verification.';
  $('make_pdf').disabled = E.stops.length > 0 || E.miss.length > 0;
  $('make_dnp').classList.toggle('hidden', E.stops.length === 0);
  saveDraft();
}
let lastFinal = '';
let lastVpic = null, lastLabel = null;
function renderFinal(S) {
  const key = S.vin + '|' + S.odo + '|' + S.odo_unit + '|' + S.odo_none;
  if (lastFinal && key !== lastFinal) { $('cf_vin').checked = false; $('cf_odo').checked = false; }
  lastFinal = key;
  // blue (auto-filled) details must be re-confirmed whenever they change; labels whenever their entries change
  const vp = Array.from(document.querySelectorAll('.vpic'));
  const vkey = vp.map((e) => e.id + '=' + e.value).join('|');
  if (lastVpic !== null && vkey !== lastVpic) $('cf_vpic').checked = false;
  lastVpic = vkey;
  const lkey = [S.s6_status, S.s6_ind, S.s9, S.s9_family].join('|');
  if (lastLabel !== null && lkey !== lastLabel) $('cf_label').checked = false;
  lastLabel = lkey;
  const NAMES = { make: 'Make', model: 'Model', cat: 'Category', btm: 'Body type', motive: 'Fuel', req_name: 'Owner', req_addr: 'Owner address', plate_type: 'Plates', plate_no: 'Plate', plate_state: 'Plate state', plate_exp: 'Plate expires', lastreg: 'Last registered' };
  $('vpicFinal').classList.toggle('hidden', !vp.length);
  $('cfVpicRow').classList.toggle('hidden', !vp.length);
  $('vpicFinal').textContent = vp.length ? 'Auto-filled, check against the vehicle and the document: ' + vp.map((e) => (NAMES[e.id] || e.id) + ' ' + (e.tagName === 'SELECT' ? (e.options[e.selectedIndex] || {}).text : e.value)).join(' · ') : '';
  const box = $('vinBig'); box.innerHTML = '';
  (S.vin || '').split('').forEach((ch, i) => { const s = document.createElement('span'); s.textContent = ch; const n = document.createElement('i'); n.textContent = i + 1; s.appendChild(n); box.appendChild(s); });
  const th = document.querySelector('.photoRow[data-photo="vin"] .thumb');
  $('finalThumb').classList.toggle('hidden', !(th && th.src && !th.classList.contains('hidden')));
  if (th && th.src) $('finalThumb').src = th.src;
  $('odoBig').textContent = S.odo_none ? 'Odometer: none / not applicable' : 'Odometer: ' + (S.odo || '—') + ' ' + (S.odo_unit || '');
}
function showList(el, title, arr, isStop) {
  el.classList.toggle('hidden', !arr.length);
  el.innerHTML = '';
  if (!arr.length) return;
  const b = document.createElement('b'); b.textContent = title; el.appendChild(b);
  const ul = document.createElement('ul');
  const jump = el.id === 'missBox';
  arr.forEach((t) => {
    const li = document.createElement('li'); li.textContent = t;
    const tgt = jump && missTarget(t);
    if (tgt) { li.className = 'jump'; li.onclick = () => jumpTo(tgt); }
    ul.appendChild(li);
  });
  el.appendChild(ul);
  if (jump) { const n = document.createElement('div'); n.className = 'note'; n.textContent = 'Tap an item to go to it.'; el.appendChild(n); }
}
// "What's left": each missing item jumps to its field; a floating button brings you back to the list.
function missTarget(t) {
  const S = collect();
  const MAP = [[/^VIN/, 'vin'], [/^Category/, 'cat'], [/^Model year/, 'year'], [/^Make/, 'make'], [/^Model or series/, 'model'], [/^Body type/, 'btm'],
    [/wheels/, 'wheels'], [/^Motive/, 'motive'], [/^Engine number/, 'engno'], [/^OHV/, 'ohv_type'], [/^Plate number/, 'plate_no'], [/^BTM "VA"/, 'btmva'],
    [/^Section 1/, 's1'], [/^Section 2/, 's2'], [/^Section 3/, 's3'], [/^Section 4 \(engine/, 's4_eng'], [/^Section 4/, 's4_vin'], [/^Section 6/, 's6_status'],
    [/^Odometer/, 'odo'], [/^Section 8 \(document cond/, 's8_cond'], [/^Section 8/, 's8_type'], [/^Section 9/, 's9'], [/^Remarks/, 'remarks'],
    [/^Where you verified/, 'loc_street'], [/^Date signed/, 'exec_date'], [/^Final check: confirm the VIN/, 'cf_vin'], [/^Final check: confirm the odo/, 'cf_odo'],
    [/^Final check: confirm the blue/, 'cf_vpic'], [/^Final check/, 'cf_label'], [/verifier info/, '#settings']];
  if (/^Job record/.test(t)) return !S.req_name ? 'req_name' : !S.req_addr ? 'req_addr' : !S.fee ? 'fee' : 'lastreg';
  const hit = MAP.find((m) => m[0].test(t));
  return hit ? hit[1] : '';
}
function jumpTo(id) {
  if (id === '#settings') { loadSettingsUI(); $('settingsCard').classList.remove('hidden'); $('settingsCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); showBackToList(); return; }
  const el = $(id); if (!el) return;
  const vis = el.offsetParent ? el : (el.closest('label') || el.closest('section'));
  vis.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const ring = el.offsetParent ? el : vis; ring.classList.add('flash'); setTimeout(() => ring.classList.remove('flash'), 1800);
  if (el.offsetParent && el.focus) setTimeout(() => { try { el.focus({ preventScroll: true }); } catch (e) {} }, 350);
  showBackToList();
}
function showBackToList() {
  let b = $('backToList');
  if (!b) {
    b = document.createElement('button'); b.type = 'button'; b.id = 'backToList'; b.className = 'primary backToList';
    b.onclick = () => { const t = $('missBox').classList.contains('hidden') ? $('make_pdf') : $('missBox'); t.scrollIntoView({ behavior: 'smooth', block: 'center' }); b.classList.add('hidden'); };
    document.body.appendChild(b);
  }
  const n = evaluate(collect()).miss.length;
  b.textContent = n ? '↓ What\u2019s left (' + n + ')' : '↓ Create the form';
  b.classList.remove('hidden');
}

let lastVinForYears = null;
function syncYears(vin) {
  const sel = $('year');
  if (vin === lastVinForYears) return;
  lastVinForYears = vin;
  const keep = sel.value;
  const ys = vin.length >= 10 ? yearsFromVin(vin) : [];
  sel.innerHTML = '';
  if (!ys.length) {
    const o = document.createElement('option'); o.value = ''; o.textContent = vin.length >= 10 ? '10th digit not a model-year code' : 'Enter VIN first'; sel.appendChild(o);
    const manual = document.createElement('option'); manual.value = 'manual'; sel.appendChild(manual); sel.removeChild(manual);
    return;
  }
  const now = new Date().getFullYear();
  let pick = ys[0];
  // 7th character alphabetic => 2010 or newer (passenger cars/MPVs); numeric => 1980–2009. Confirm against the title.
  if (vin.length >= 7 && /[A-Z]/.test(vin[6])) pick = ys[1];
  if (pick > now + 1) pick = ys[0];
  ys.forEach((y) => { const o = document.createElement('option'); o.value = String(y); o.textContent = y + (y === pick ? ' (suggested)' : ''); sel.appendChild(o); });
  sel.value = (keep && ys.map(String).includes(keep)) ? keep : String(pick);
}

/* ---------------- Draft / settings / log ---------------- */
function saveDraft() {
  if (PRACTICE) return;
  const S = {};
  IDS.forEach((id) => { if (id !== 'year') S[id] = $(id).value; });
  S.year = $('year').value;
  CHECKS.forEach((id) => { S[id] = $(id).checked; });
  S.gate = Array.from(document.querySelectorAll('.gate')).map((c) => c.checked);
  S._vpic = Array.from(document.querySelectorAll('.vpic')).map((e) => e.id);
  S._vdoc = Array.from(document.querySelectorAll('.vpic[data-src="doc"]')).map((e) => e.id);
  LS.set('vvt_reg31_draft', S);
}
function loadDraft() {
  if (PRACTICE) return;
  const S = LS.get('vvt_reg31_draft', null);
  if (!S) return;
  IDS.forEach((id) => { if (S[id] !== undefined && id !== 'year') $(id).value = S[id]; });
  CHECKS.forEach((id) => { if (S[id] !== undefined) $(id).checked = !!S[id]; });
  (S._vpic || []).forEach((id) => { const el = $(id); if (el) { el.classList.add('vpic'); el.dataset.vpic = '1'; if ((S._vdoc || []).includes(id)) el.dataset.src = 'doc'; } });
  (S.gate || []).forEach((v, i) => { const c = document.querySelectorAll('.gate')[i]; if (c) c.checked = !!v; });
  const v = ($('vin').value || '').toUpperCase();
  syncYears(v);
  if (S.year) { const o = Array.from($('year').options).find((x) => x.value === S.year); if (o) $('year').value = S.year; }
}
function today() { const d = new Date(); return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') + '/' + d.getFullYear(); }

function loadSettingsUI() {
  const s = settings();
  $('st_name').value = s.name; $('st_lic').value = s.lic; $('st_addr').value = s.addr; $('st_city').value = s.city;
  $('st_useloc').checked = !!s.useloc; $('st_state').value = s.state; $('st_phone').value = s.phone; $('st_email').value = s.email;
  FEE_KEYS.forEach((k) => { $('st_' + k).value = s[k] || ''; });
}
function saveSettingsUI() {
  if (PRACTICE) return;
  LS.set('vvt_reg31_settings', {
    name: $('st_name').value.trim(), lic: $('st_lic').value.trim(), addr: $('st_addr').value.trim(), city: $('st_city').value.trim(),
    useloc: $('st_useloc').checked, state: $('st_state').value.trim().toUpperCase(), phone: $('st_phone').value.trim(), email: $('st_email').value.trim(),
    z1a: $('st_z1a').value.trim(), z1b: $('st_z1b').value.trim(), z2a: $('st_z2a').value.trim(), z2b: $('st_z2b').value.trim(), z3a: $('st_z3a').value.trim(), z3b: $('st_z3b').value.trim()
  });
  renderFeeChips();
  $('settingsCard').classList.add('hidden');
  refresh();
}
function renderLog() {
  const log = LS.get('vvt_reg31_log', []);
  const box = $('logList'); box.innerHTML = '';
  if (!log.length) { box.textContent = 'No jobs yet.'; return; }
  log.slice().reverse().forEach((j) => {
    const d = document.createElement('div'); d.className = 'logitem';
    const b = document.createElement('b'); b.textContent = j.vin || '(no VIN)';
    d.appendChild(b); d.appendChild(document.createTextNode('  ' + (j.vehicle || '') + ' · ' + (j.requester || '') + (j.fee ? ' · $' + j.fee : '') + ' · ' + (j.city || '') + ' · ' + (j.date || '') + (j.dnp ? ' · REFERRED' : '')));
    box.appendChild(d);
  });
}
function logJob(S, dnp) {
  if (PRACTICE) return;
  const log = LS.get('vvt_reg31_log', []);
  log.push({ date: today(), vin: S.vin, vehicle: [S.year, S.make, S.model].filter(Boolean).join(' '), year: S.year, make: S.make, model: S.model,
    plate: S.plate_type === 'plate' ? S.plate_no : '', plateState: S.plate_type === 'plate' ? S.plate_state : '', lastReg: S.lastreg,
    requester: S.req_name, requesterAddr: S.req_addr, fee: S.fee, odo: S.odo_none ? 'none' : (S.odo + ' ' + S.odo_unit),
    where: [S.loc_street, S.loc_city, S.loc_state].filter(Boolean).join(', '), city: S.loc_mode === 'above' ? S.st.city : S.loc_city,
    form: 'REG 31 Rev. 5/2025', tool: TOOL_VER, dnp: !!dnp });
  LS.set('vvt_reg31_log', log);
  renderBackupMsg();
}
const TOOL_VER = '2026-10-26';
function renderBackupMsg() {
  const n = LS.get('vvt_reg31_log', []).length, last = LS.get('vvt_reg31_backup', { n: 0, at: '' });
  const el = $('backupMsg'); if (!el) return;
  const behind = n - (last.n || 0);
  el.textContent = n ? (last.at ? 'Last backup: ' + last.at + ' (' + last.n + ' jobs). ' : 'No backup yet. ') + (behind > 0 ? behind + ' job' + (behind > 1 ? 's' : '') + ' not backed up. Save a backup file and keep it somewhere other than this phone (email it to yourself or put it in cloud storage).' : 'Everything is backed up.') : '';
  $('btnLog').textContent = behind >= 3 ? 'Job log ⚠' : 'Job log';
}
function logBackup() {
  const log = LS.get('vvt_reg31_log', []);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'reg31-assistant', exported: new Date().toISOString(), jobs: log }, null, 1)], { type: 'application/json' }));
  a.download = 'reg31-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  LS.set('vvt_reg31_backup', { n: log.length, at: today() }); renderBackupMsg();
}
function logCsv() {
  const log = LS.get('vvt_reg31_log', []);
  const q = (v) => '"' + String(v || '').replace(/"/g, '""') + '"';
  const csv = ['date,vin,year,make,model,plate,plate state,last registered,requester,requester address,fee,odometer,verified at,form,referred'].concat(log.map((j) => [j.date, j.vin, j.year, j.make, j.model, j.plate, j.plateState, j.lastReg, j.requester, j.requesterAddr, j.fee, j.odo, j.where || j.city, j.form, j.dnp ? 'yes' : ''].map(q).join(','))).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'reg31-job-log.csv'; a.click();
}

/* ---------------- PDF ---------------- */
// Coordinates are PDF points measured from the TOP-LEFT of Letter page 1 (Rev. 5/2025). [x, top, boxSize]
const BOX = {
  plate: { none: [24.2,125.2,7.4], dealer: [66.4,125.2,7.4], temp: [113.5,125.2,7.4] },
  ohv: { comp: [521.7,120.9,5.9], noncomp: [521.7,127.9,5.9] },
  cat: { auto: [401.3,146.2,5.9], comm: [401.3,154.0,5.9], pti: [449.7,146.2,5.9], cch: [449.7,154.0,5.9], moto: [528.5,146.2,5.9], ohv: [528.5,154.0,5.9] },
  s1: { windshield: [24.2,222.6,7.4], bodyL: [24.2,233.4,7.4], bodyR: [24.2,244.1,7.4], engine: [24.2,254.9,7.4], door: [150.3,222.6,7.4], steering: [150.3,233.4,7.4], firewall: [150.3,244.1,7.4], other: [150.3,254.9,7.4] },
  s2: { notvisible: [260.2,222.6,7.4], rosette: [260.2,233.4,7.4], round: [260.2,244.1,7.4], other: [260.2,254.9,7.4], adhesive: [358.7,222.6,7.4], na: [358.7,233.4,7.4], screws: [358.7,244.1,7.4], stamped: [358.7,254.9,7.4] },
  s3: { plate: [433.2,222.6,7.4], body: [433.2,233.4,7.4], frame: [433.2,244.1,7.4], other: [433.2,254.9,7.4], label: [506.2,222.6,7.4] },
  s4: { // [vinBox, engBox]
    ok: [[24.2,292.9],[40.9,292.9]], altered: [[24.2,304.7],[40.9,304.7]],
    illegible: [[132.7,291.5],[149.2,291.5]], missing: [[132.7,303.3],[149.3,303.3]],
    cannot: [[238.3,291.5],[255.0,291.5]], none: [[238.3,303.3],[255.0,303.3]],
    fo: [[344.0,291.5],[360.7,291.5]], remarks: [[344.0,303.3],[360.7,303.3]]
  },
  s5: { digit10: [449.7,282.6,7.4], natb: [449.7,293.4,7.4], other: [449.7,304.2,7.4] },
  s6s: { agrees: [24.2,330.7,7.4], disagrees: [24.2,341.5,7.4], illegible: [24.2,352.3,7.4], altered: [24.2,363.1,7.4], missing: [119.2,330.7,7.4], pre1970: [119.2,341.5,7.4], remarks: [119.2,352.3,7.4] },
  s6i: { fmvss: [201.0,330.7,7.4], importer: [201.0,341.5,7.4], other: [201.0,353.3,7.4], lsv: [201.0,364.1,7.4] },
  odoUnit: { miles: [423.2,379.7,7.4], km: [423.2,390.5,7.4] },
  odoDig: { 5: [495.7,379.7,7.4], 6: [495.7,390.5,7.4], digital: [495.7,401.3,7.4] },
  odoNone: [88.7,405.0,4.6],
  s8none: [277.2,419.3,4.6],
  s8t: { title: [48.3,428.3,7.4], msomco: [142.5,428.3,7.4], salvage: [213.0,428.3,7.4], sf97: [311.6,428.3,7.4], reg: [436.5,428.3,7.4] },
  s8c: { agrees: [66.4,440.0,7.4], disagrees: [167.9,440.0,7.4], remarks: [281.6,440.0,7.4] },
  s9: { epa: [24.2,471.8,7.4], both: [24.2,482.6,7.4], ca: [24.2,493.3,7.4], exempt: [24.2,505.1,7.4], caohv: [283.8,471.8,7.4], dual: [283.8,482.6,7.4], u50: [283.8,493.3,7.4], sore: [283.8,504.1,7.4], remarks: [447.2,504.1,7.4], none: [540.5,504.1,7.4] },
  dnp: [24.2,548.7,9.3], door: [286.4,548.7,9.3], air: [370.2,548.7,9.3],
  at: { above: [24.2,614.7,5.9], other: [24.2,622.5,5.9] },
  agency: [128.1,633.3,5.9]
};
const COMB = [24.2,46.0,68.0,90.0,112.5,134.9,156.7,178.6,200.9,222.9,244.9,267.0,289.0,311.0,333.0,356.5,378.5,399.1]; // 17 cells
const ODO = [[206.4,232.0],[232.0,258.0],[258.0,283.6],[292.0,315.6],[315.6,338.8],[338.8,363.0]];

/* The DMV's PDF is locked against editing (printing is allowed). So we do not edit it: we render (print) the official
   pages and draw your entries on top, then save that result as a new PDF. Coordinates are points from the top-left of page 1. */
async function buildPdf(S, opts) {
  opts = opts || {};
  const pdfjs = window.pdfjsLib;
  pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const data = await (await fetch('reg31.pdf')).arrayBuffer();
  const src = await pdfjs.getDocument({ data }).promise;
  const SC = 3.5; // ~250 dpi
  const jpgs = [];
  for (let n = 1; n <= src.numPages; n++) {
    const pg = await src.getPage(n);
    const vp = pg.getViewport({ scale: SC });
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    await pg.render({ canvasContext: ctx, viewport: vp, annotationMode: pdfjs.AnnotationMode.DISABLE }).promise;
    if (n === 1) { ctx.save(); ctx.scale(SC, SC); drawEntries(ctx, S, opts); ctx.restore(); }
    if (PRACTICE) { ctx.save(); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(-0.6); ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(200,30,20,0.28)'; ctx.font = '700 ' + Math.round(cv.width / 9) + 'px Helvetica, Arial, sans-serif'; ctx.fillText('PRACTICE', 0, -cv.width / 20); ctx.font = '700 ' + Math.round(cv.width / 20) + 'px Helvetica, Arial, sans-serif'; ctx.fillText('NOT A VALID VERIFICATION', 0, cv.width / 14); ctx.restore(); }
    const b64 = cv.toDataURL('image/jpeg', 0.93).split(',')[1];
    const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    jpgs.push(u8);
  }
  const out = await PDFLib.PDFDocument.create();
  for (const j of jpgs) {
    const img = await out.embedJpg(j);
    const p = out.addPage([612, 792]);
    p.drawImage(img, { x: 0, y: 0, width: 612, height: 792 });
  }
  out.setTitle('REG 31 Verification of Vehicle'); out.setSubject('Printed with entries; sign by hand');
  return await out.save();
}

function drawEntries(ctx, S, opts) {
  ctx.fillStyle = '#000'; ctx.strokeStyle = '#000'; ctx.lineCap = 'round'; ctx.textBaseline = 'alphabetic';
  const FONT = (s) => '700 ' + s + 'px Helvetica, Arial, "Liberation Sans", sans-serif';
  const text = (str, x, baseTop, size, maxW) => {
    str = String(str == null ? '' : str); if (!str) return;
    let s = size; ctx.font = FONT(s);
    if (maxW) while (s > 6 && ctx.measureText(str).width > maxW) { s -= 0.5; ctx.font = FONT(s); }
    ctx.fillText(str, x, baseTop);
  };
  const na = (v, x, baseTop, size, maxW) => text(v || 'N/A', x, baseTop, size, maxW);
  const check = (b) => {
    if (!b) return;
    const x = b[0], t = b[1], sz = b[2] || 7.4, p = Math.max(1, sz * 0.16);
    ctx.lineWidth = 1.3; ctx.beginPath();
    ctx.moveTo(x + p, t + p); ctx.lineTo(x + sz - p, t + sz - p); ctx.moveTo(x + sz - p, t + p); ctx.lineTo(x + p, t + sz - p); ctx.stroke();
  };
  const hline = (x1, x2, top) => { ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x1, top); ctx.lineTo(x2, top); ctx.stroke(); };
  const comb = (str, baseTop, size) => {
    ctx.font = FONT(size);
    for (let i = 0; i < Math.min(str.length, 17); i++) {
      const ch = str[i], cx = (COMB[i] + COMB[i + 1]) / 2;
      ctx.fillText(ch, cx - ctx.measureText(ch).width / 2, baseTop);
    }
  };

  // header
  if (S.plate_type === 'none') { check(BOX.plate.none); text('N/A', 206, 134, 11); text('N/A', 288, 134, 11); text('N/A', 329, 134, 11); }
  else {
    if (S.plate_type === 'dealer') check(BOX.plate.dealer);
    if (S.plate_type === 'temp') check(BOX.plate.temp);
    na(S.plate_no, 206, 134, 11, 76); na(S.plate_state, 288, 134, 11, 34); na(S.plate_exp, 329, 134, 11, 58);
  }
  na(S.axles, 395, 134, 11, 54);
  if (S.motive) text(S.motive === 'NA' ? 'N/A' : S.motive, 457, 134, 11, 58);
  if (S.cat === 'ohv' && S.ohv_type) check(BOX.ohv[S.ohv_type]);
  comb(S.vin, 158.2, 12.5);
  check(BOX.cat[S.cat]);
  if (S.cat === 'moto' || S.cat === 'ohv') comb(S.engno.toUpperCase(), 183.2, 12); else text('N/A', 27, 183.2, 10);
  text(S.btm.toUpperCase(), 404, 183, 12, 112);
  text(S.year, 524, 183, 12, 62);
  text(S.make, 26, 207, 11, 106);
  text(S.model, 139, 207, 11, 104);
  na(S.gvwr, 248, 207, 10.5, 56);
  text(S.wheels, 326, 207, 11, 34);
  na(S.estwt, 367, 207, 10.5, 60);
  na(S.camplen, 478, 205.8, 9.5, 36);
  na(S.campwid, 553, 205.8, 9.5, 34);

  // sections 1-3
  check(BOX.s1[S.s1]); if (S.s1 === 'other') text(S.s1_other, 191, 260.6, 8.5, 58);
  check(BOX.s2[S.s2]); if (S.s2 === 'other') text(S.s2_other, 298.5, 260.6, 8.5, 53);
  check(BOX.s3[S.s3]); if (S.s3 === 'other') text(S.s3_other, 474, 260.6, 8.5, 103);
  // 4
  if (S.s4_vin) check(BOX.s4[S.s4_vin][0]);
  if ((S.cat === 'moto' || S.cat === 'ohv') && S.s4_eng) check(BOX.s4[S.s4_eng][1]);
  // 5
  check(BOX.s5[S.s5]); if (S.s5 === 'natb' && S.s5_page) text(S.s5_page, 566, 299.5, 8.5, 22);
  // 6
  if (S.s6_status) check(BOX.s6s[S.s6_status]);
  if (S.s6_ind && S.s6_ind !== 'na') check(BOX.s6i[S.s6_ind]);
  // 7
  check(BOX.odoUnit[S.odo_unit === 'km' ? 'km' : 'miles']);
  check(BOX.odoDig[S.odo_digits]);
  if (S.odo_none) { check(BOX.odoNone); hline(207, 363, 394); }
  else {
    const d = S.odo.replace(/\D/g, '').slice(-6), pad = 6 - d.length;
    ctx.font = FONT(20);
    for (let i = 0; i < 6; i++) {
      const a = ODO[i][0], b = ODO[i][1];
      // Leading boxes get a zero (DMV: blank is accepted, a zero is good practice).
      const ch = i < pad ? '0' : d[i - pad];
      ctx.fillText(ch, (a + b) / 2 - ctx.measureText(ch).width / 2, 404);
    }
  }
  // 8
  if (S.s8_type === 'none') check(BOX.s8none); else if (S.s8_type) { check(BOX.s8t[S.s8_type]); check(BOX.s8c[S.s8_cond]); }
  // 9
  check(BOX.s9[S.s9]);
  na(S.s9_family.toUpperCase(), 391, 535, 11, 196);
  if (S.btm.toUpperCase() === 'VA') text(S.btmva, 391, 558, 9.5, 196); else text('N/A', 391, 558, 9.5);
  // remarks
  const rem = S.remarks || 'N/A';
  ctx.font = FONT(9);
  const words = rem.split(/\s+/); const lines = []; let cur = '';
  words.forEach((w) => { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width <= 352) cur = t; else { lines.push(cur); cur = w; } });
  if (cur) lines.push(cur);
  lines.slice(0, 2).forEach((ln, i) => text(ln, 26, 536.5 + i * 9.6, 9));
  if (opts.dnp) check(BOX.dnp);
  if (S.f_door) check(BOX.door);
  if (S.f_air) check(BOX.air);

  // verifier block
  const st = S.st;
  text(st.name, 26, 581, 11.5, 410);
  text(st.lic, 451, 581, 11.5, 136);
  text(st.addr, 26, 604, 11, 205);
  text(st.city, 238, 604, 11, 148);
  text(st.state, 392, 604, 11, 52);
  const ph = (st.phone || '').replace(/\D/g, '');
  if (ph.length >= 10) { text(ph.slice(0, 3), 456.2, 604, 10.5); text(ph.slice(3, 6) + '-' + ph.slice(6, 10), 485, 604, 11); }
  if (S.loc_mode === 'above' || S.st._loc) { check(BOX.at.above); text('N/A', 366, 628, 10); text('N/A', 509, 628, 10); }
  else {
    check(BOX.at.other);
    text(S.loc_street, 77, 629.2, 9.5, 280);
    text(S.loc_city, 366, 628, 10.5, 138);
    text(S.loc_state, 509, 628, 10.5, 70);
  }
  check(BOX.agency); // CA Licensed Vehicle Verifier (VV)

  // owner statement (N/A), verifier email, executed at, date — signature stays blank for your hand signature
  text('N/A', 30, 688, 11); text('N/A', 310, 688, 11); text('N/A', 511, 688, 11);
  text(st.email, 27, 752, 11, 555);
  const execAt = S.exec_at || (S.loc_mode === 'above' ? st.city + ', ' + st.state : (S.loc_city + ', ' + S.loc_state));
  text(execAt, 310, 731, 11, 192);
  text(S.exec_date, 511, 731, 11, 76);
}

window.__fullText = fullText; window.__ocrCanvas = ocrCanvas; window.__fileToCanvas = fileToCanvas; window.__ocr = (f,p)=>ocr(f,p); window.__vinCand = vinCandidates; window.__buildPdf = buildPdf; window.__parseDoc = parseDocText; window.__parseDocFields = (t) => parseDocFields(t); window.__pageWords = pageWords; window.__columnText = columnText; window.__compareDoc = compareDoc; window.__collect = collect; window.__guide = () => ({ step: guideStep, done: guideDone }); window.__mapVpic = mapVpic; window.__evaluate = evaluate;

/* ---------------- OCR (optional suggestions; you confirm everything) ---------------- */
let workerPromise = null;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function getWorker() {
  if (!workerPromise) workerPromise = (async () => {
    if (!window.Tesseract) await loadScript('vendor/tesseract/tesseract.min.js');
    const base = new URL('vendor/tesseract/', location.href).href;
    return await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', gzip: true, workerBlobURL: false });
  })();
  return workerPromise;
}
async function prepCanvas(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  let lo = 255, hi = 0; const gray = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) | 0; gray[j] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  const rng = Math.max(1, hi - lo);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = Math.max(0, Math.min(255, ((gray[j] - lo) * 255 / rng) | 0)); d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(im, 0, 0);
  return c;
}
async function ocr(file, params) {
  const w = await getWorker();
  await w.setParameters(Object.assign({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '11' }, params || {}));
  const c = await prepCanvas(file);
  const r = await w.recognize(c);
  return r.data.text || '';
}
const CONF = { '8':'B','B':'8','5':'S','S':'5','2':'Z','Z':'2','6':'G','G':'6','0':'D','D':'0','1':'L','L':'1','7':'T','T':'7','4':'A','A':'4','3':'E','E':'3' };
function vinCandidates(raw) {
  // Only whole 17-character readings are considered (no sliding windows), so a shifted or partial read can't sneak through.
  const text = raw.toUpperCase().replace(/[^A-Z0-9\n ]/g, ' ');
  const toks = text.split(/\s+/).filter(Boolean).map((t) => t.replace(/O/g, '0').replace(/I/g, '1').replace(/Q/g, '0'));
  const pool = new Set();
  toks.forEach((t) => { if (t.length === 17) pool.add(t); });
  for (let i = 0; i < toks.length - 1; i++) {
    if (toks[i].length + toks[i + 1].length === 17) pool.add(toks[i] + toks[i + 1]);
    if (i < toks.length - 2 && toks[i].length + toks[i + 1].length + toks[i + 2].length === 17) pool.add(toks[i] + toks[i + 1] + toks[i + 2]);
  }
  const good = [], repaired = [];
  pool.forEach((w) => {
    if (vinValid(w)) { good.push(w); return; }
    if (!vinChars(w)) return;
    const fixes = [];
    for (let p = 0; p < 17; p++) {
      const alt = CONF[w[p]]; if (!alt) continue;
      const t = w.slice(0, p) + alt + w.slice(p + 1);
      if (vinValid(t)) fixes.push(t);
    }
    if (fixes.length === 1) repaired.push(fixes[0]);
  });
  // a label line such as "VIN 1N4..." can arrive glued together: accept a 17-character end or start only if it passes the check digit
  toks.forEach((t) => { if (t.length > 17 && t.length <= 21) [t.slice(-17), t.slice(0, 17)].forEach((w) => { if (vinValid(w) && !good.includes(w)) good.push(w); }); });
  const odd = toks.filter((t) => t.length >= 14 && t.length <= 20 && t.length !== 17).slice(0, 2);
  return { good: Array.from(new Set(good)).slice(0, 3), repaired: Array.from(new Set(repaired)).slice(0, 3), odd };
}
function chips(boxId, arr, onPick, cls) {
  const box = $(boxId); box.innerHTML = '';
  arr.forEach((v) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = v; b.onclick = () => onPick(v); box.appendChild(b); });
}


/* ---- Line-finding reader (reader.js) ---- */
async function fileToCanvas(file) {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d').drawImage(bmp, 0, 0);
  return c;
}
async function ocrCanvas(cv, params) {
  const w = await getWorker();
  await w.setParameters(Object.assign({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '7' }, params || {}));
  const r = await w.recognize(cv);
  return (r.data.text || '').trim();
}
const VIN_WL = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
async function readVinFromLines(img, extraLines) {
  let lines = extraLines || [];
  if (!lines.length) lines = Reader.findLines(img, 1).concat(Reader.findLines(img, -1)).filter((L) => L.n >= 15 && L.n <= 24);
  lines.sort((a, b) => Math.abs(a.n - 17) - Math.abs(b.n - 17) || b.mh - a.mh);
  const res = { good: [], repaired: [], odd: [], raw: [] };
  const norm = (s) => s.toUpperCase().replace(/[^A-Z0-9 \n]/g, ' ').split(/\s+/).filter(Boolean).map((t) => t.replace(/O/g, '0').replace(/I/g, '1').replace(/Q/g, '0'));
  for (const L of lines.slice(0, 6)) {
    for (const [trim, oh, fx] of (L.n > 17 ? [[true, 64, 1], [true, 32, 1], [false, 64, 1], [true, 64, 1.5], [false, 64, 1.5]] : [[false, 64, 1], [false, 32, 1], [false, 64, 1.5], [false, 64, 1.25]])) {
    let cv = Reader.cleanCrop(img, L, L.sign, L.mh, trim, oh); if (!cv) continue;
    if (fx !== 1) { const s = document.createElement('canvas'); s.width = Math.round(cv.width * fx); s.height = cv.height; const g = s.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, s.width, s.height); g.drawImage(cv, 0, 0, s.width, s.height); cv = s; }
    for (const psm of ['8', '7']) {
      const t = await ocrCanvas(cv, { tessedit_char_whitelist: VIN_WL, tessedit_pageseg_mode: psm });
      const r = vinCandidates(t); res.raw.push(...norm(t));
      res.good.push(...r.good); res.repaired.push(...r.repaired); res.odd.push(...r.odd);
      if (r.good.length) break;
    }
    if (res.good.length) break;
    }
    if (res.good.length) break;
  }
  const u = (a) => Array.from(new Set(a));
  res.good = u(res.good); res.repaired = u(res.repaired).filter((x) => !res.good.includes(x)); res.odd = u(res.odd);
  return res;
}
async function readOdoFromLines(img, extraLines) {
  let lines = extraLines || [];
  if (!lines.length) lines = Reader.findLines(img, 1).concat(Reader.findLines(img, -1)).filter((L) => L.n >= 3 && L.n <= 14);
  lines.sort((a, b) => b.n - a.n || b.mh - a.mh);
  const found = [];
  for (const L of lines.slice(0, 10)) {
    const cv = Reader.cleanCrop(img, L, L.sign, L.mh); if (!cv) continue;
    const t = (await ocrCanvas(cv, { tessedit_pageseg_mode: '7' })).replace(/(\d)[,\s](?=\d{3}(?!\d))/g, '$1');
    const m = t.match(/(\d{4,7})\s*(miles?|mi|km|kilometers?)?/i);
    if (m) found.push({ digits: m[1], unit: m[2] ? (/k/i.test(m[2]) ? 'km' : 'miles') : '', mh: L.mh, text: t });
  }
  found.sort((a, b) => (b.unit ? 1 : 0) - (a.unit ? 1 : 0) || (Number(b.digits.length >= 5) - Number(a.digits.length >= 5)) || Number(b.digits) - Number(a.digits));
  return found;
}
const photoCache = {};


function applyVin(kind, c, stat) {
  if (kind === 'vin') {
    chips('vinChips', c.good.concat(c.repaired), (v) => { $('vin').value = v; refresh(); });
    if (c.good.length) { $('vin').value = c.good[0]; stat.textContent = 'Read from photo — check it against the plate, character by character.'; }
    else if (c.repaired.length) stat.textContent = 'Not sure about one character. Tap the suggestion only if it matches the plate, or tap "Box the text" and try again.';
    else if (c.odd.length) stat.textContent = 'Read "' + c.odd[0] + '" (' + c.odd[0].length + ' characters) — not a valid VIN. Type it, or tap "Box the text" and try again.';
    else stat.textContent = 'Could not find the VIN. Tap "Box the text" to point at it, or type it.';
  } else {
    if (c.good.length) { $('docvin').value = c.good[0]; stat.textContent = 'Read from the document — check it against the photo.'; }
    else stat.textContent = 'Could not find a VIN on the document. Tap "Box the text", or type it.';
  }
}
function applyOdo(found, stat) {
  chips('odoChips', found.map((f) => f.digits).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4), (v) => { $('odo').value = v.slice(-6); refresh(); });
  if (!found.length) { stat.textContent = 'Could not find the odometer digits. Tap "Box the text", or type it.'; return; }
  const f = found[0];
  $('odo').value = f.digits.slice(-6);
  if (f.unit) $('odo_unit').value = f.unit;
  if (f.digits.length === 6 || f.digits.length === 5) $('odo_digits').value = String(f.digits.length);
  stat.textContent = 'Read from photo: ' + f.digits + (f.unit ? ' ' + f.unit : '') + ' — make sure this is the odometer, not a trip meter or range.';
}


// Page read with word positions, so two-column documents (owner | lienholder, label | value) can be read column by column.
async function pageWords(img, psm) {
  const w = await getWorker();
  await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: psm || '12' });
  const r = await w.recognize(Reader.flatCanvas(img));
  const words = (r.data.words || []).filter((x) => x.text && x.text.trim() && x.confidence > 20)
    .map((x) => ({ t: x.text.toUpperCase(), x0: x.bbox.x0, y0: x.bbox.y0, x1: x.bbox.x1, y1: x.bbox.y1 }));
  return { text: (r.data.text || '').toUpperCase(), words };
}
function columnText(words) {
  if (!words.length) return '';
  const hs = words.map((w) => w.y1 - w.y0).sort((a, b) => a - b); const h = Math.max(6, hs[hs.length >> 1] || 10);
  const rows = [];
  words.slice().sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1)).forEach((w) => {
    const cy = (w.y0 + w.y1) / 2; const r = rows.find((q) => Math.abs(q.cy - cy) < h * 0.6);
    if (r) { r.w.push(w); r.cy = (r.cy * (r.w.length - 1) + cy) / r.w.length; } else rows.push({ cy, w: [w] });
  });
  const segs = [];
  rows.forEach((r) => { r.w.sort((a, b) => a.x0 - b.x0); let cur = null;
    r.w.forEach((w) => { if (cur && w.x0 - cur.x1 < h * 1.8) { cur.t += ' ' + w.t; cur.x1 = w.x1; } else { cur = { t: w.t, x0: w.x0, x1: w.x1, cy: r.cy }; segs.push(cur); } }); });
  const cols = [];
  segs.sort((a, b) => a.x0 - b.x0).forEach((sg) => { const c = cols.find((q) => Math.abs(q.x - sg.x0) < h * 2.5); if (c) c.s.push(sg); else cols.push({ x: sg.x0, s: [sg] }); });
  return cols.sort((a, b) => a.x - b.x).map((c) => c.s.sort((a, b) => a.cy - b.cy).map((sg) => sg.t).join('\n')).join('\n\n');
}
function mergeDocFields(list) {
  const F = {};
  list.forEach((x) => { if (!x) return;
    if (!F.owner && x.owner) { F.owner = x.owner; F.ownerAddr = x.ownerAddr; }
    ['state', 'plate', 'exp'].forEach((k) => { if (!F[k] && x[k]) F[k] = x[k]; }); });
  return F;
}
async function fullText(img, psm) {
  const fc = Reader.flatCanvas(img);
  return (await ocrCanvas(fc, { tessedit_char_whitelist: '', tessedit_pageseg_mode: psm || '12' })).toUpperCase();
}

/* ---- orientation / skew helpers for label photos ---- */
function rotCanvas(c, deg, fill) {
  const sw = Math.abs(deg) % 180 === 90; const r = document.createElement('canvas');
  r.width = sw ? c.height : c.width; r.height = sw ? c.width : c.height;
  const g = r.getContext('2d'); if (fill) { g.fillStyle = fill; g.fillRect(0, 0, r.width, r.height); }
  g.translate(r.width / 2, r.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2); return r;
}
function invCanvas(c) {
  const r = document.createElement('canvas'); r.width = c.width; r.height = c.height;
  const g = r.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0);
  const id = g.getImageData(0, 0, r.width, r.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
  g.putImageData(id, 0, 0); return r;
}
const LABEL_KW = /FEDERAL|SAFETY|STANDARDS|MANUFACTURE|PASSENGER|MULTIPURPOSE|TRUCK|GVWR|GAWR|CONFORMS|APPLICABLE|BUMPER|THEFT|PREVENTION|VEHICLE|MODEL|COLOR|DATE|MFD|MOTOR|EMISSION|CONTROL|INFORMATION|REGULATIONS|CALIFORNIA|ENGINE|FAMILY|GROUP|FUEL|GASOLINE|OBD|EPA/g;
async function orientCanvas(cv) {
  // Phones often save label photos sideways. Read at a small size in each orientation and keep the one with the most label words.
  const small = (c) => Reader.toGray(c, 1100);
  let best = { deg: 0, score: -1 };
  for (const deg of [0, 90, 270, 180]) {
    const c = deg ? rotCanvas(cv, deg) : cv;
    const t = (await fullText(small(c))) + ' ' + (await fullText(small(invCanvas(c)), '6'));
    const score = (t.match(LABEL_KW) || []).length;
    if (score > best.score) best = { deg, score };
    if (score >= 8) break;
  }
  return best.deg ? rotCanvas(cv, best.deg) : cv;
}
const PICKUP_BTM = ['PK', 'PC', '3C', '4C', 'SP'];
async function readLabelPhoto(img, stat) {
  const [vinRes, text] = [await readVinFromLines(img), await fullText(img)];
  const notes = [];
  const typed = ($('vin').value || '').toUpperCase();
  let read = vinRes.good[0];
  const subseq = (a, b) => { let i = 0; for (const ch of b) if (ch === a[i]) i++; return i === a.length; };
  if (!read && typed.length === 17 && vinRes.raw.some((t) => t.length >= 17 && t.length <= 20 && subseq(typed, t))) read = typed;
  // Narrow label fonts make OCR swap look-alike characters (G/6, A/4, S/5, B/8 ...). If the vehicle VIN passes its check digit and a 17-character reading differs from it only in such pairs, treat it as the same VIN and say so.
  let ambiguous = '';
  if (!read && typed.length === 17 && vinValid(typed)) {
    const PAIRS = ['G6', 'A4', 'S5', 'B8', 'Z2', 'T7', 'D0', 'U0', 'C0', 'E3', 'H4', 'Y4', 'R8', 'P9', 'Q9', 'N1', 'F7', 'V7', 'L1', 'J1', 'K4', 'M4', 'W4'];
    const like = (x, y) => PAIRS.some((p) => (p[0] === x && p[1] === y) || (p[0] === y && p[1] === x));
    for (const t of vinRes.raw) {
      if (t.length !== 17) continue;
      const diffs = []; for (let i = 0; i < 17; i++) if (t[i] !== typed[i]) diffs.push(i);
      if (diffs.length && diffs.length <= 3 && diffs.every((i) => like(t[i], typed[i]))) { read = typed; ambiguous = diffs.map((i) => (i + 1) + ': ' + t[i] + '→' + typed[i]).join(', '); break; }
    }
  }
  if (read && typed) {
    if (read === typed) { $('s6_status').value = 'agrees'; notes.push(ambiguous ? 'VIN on the label matches the vehicle (the photo read some characters as look-alikes, positions ' + ambiguous + ' — compare by eye)' : 'VIN on the label matches the vehicle'); }
    else { $('s6_status').value = 'disagrees'; notes.push('VIN on the label (' + read + ') does NOT match the vehicle VIN'); }
  } else if (read) notes.push('label VIN read as ' + read + ' — enter the vehicle VIN to compare');
  else {
    const lcs = (x, y) => { let best = ''; const dp = Array(y.length + 1).fill(0); for (let i = 1; i <= x.length; i++) { let prev = 0; for (let j = 1; j <= y.length; j++) { const tmp = dp[j]; dp[j] = x[i - 1] === y[j - 1] ? prev + 1 : 0; if (dp[j] > best.length) best = x.slice(i - dp[j], i); prev = tmp; } } return best; };
    const part = typed.length === 17 ? vinRes.raw.map((t) => lcs(typed, t)).sort((p, q) => q.length - p.length)[0] || '' : '';
    notes.push(part.length >= 8 ? 'could only partly read the label VIN (it matches the vehicle VIN in “' + part + '”). Compare the whole VIN by eye and set the status yourself' : 'could not read the VIN on the label — compare it by eye and set the status yourself');
  }
  if (/FEDERAL|FMVSS|MOTOR VEHICLE SAFETY/.test(text)) { $('s6_ind').value = 'fmvss'; notes.push('says it meets US FMVSS'); }
  else if (/CMVSS|CANADA|CANADIAN/.test(text)) { $('s6_ind').value = 'other'; notes.push('shows another country\'s standards'); }
  const g = text.match(/GVWR[^0-9]{0,14}(\d[\d,.]{2,6})\s*(KG|LBS?)?[^0-9]{0,8}\(?(\d[\d,.]{2,6})?\s*(KG|LBS?)?/);
  if (g) {
    const nums = [[g[1], g[2]], [g[3], g[4]]].filter((x) => x[0]).map((x) => ({ n: Number(x[0].replace(/[,.]/g, '')), u: x[1] || '' }));
    let lbs = (nums.find((x) => /LB/.test(x.u)) || {}).n; const kg = (nums.find((x) => /KG/.test(x.u)) || {}).n;
    let check = '';
    if (kg && lbs && Math.abs(kg * 2.2046 - lbs) > 6) { lbs = Math.round(kg * 2.2046); check = ' (kg and lb disagreed, so worked out from kg; check it)'; }
    else if (!lbs && kg) lbs = Math.round(kg * 2.2046);
    if (lbs && PICKUP_BTM.includes(($('btm').value || '').toUpperCase())) { $('gvwr').value = String(lbs); notes.push('GVWR ' + lbs + ' lb' + check); }
  }
  const d = text.match(/DATE[:\s]*([01]?\d\s*[\/-]\s*\d{2,4})/);
  if (d) notes.push('built ' + d[1].replace(/\s/g, ''));
  stat.textContent = 'From the label: ' + notes.join(' · ') + '. Confirm against the car.';
}

// ---- Ownership document vs vehicle comparison (extra cross-check; only the VIN is asked for on the form) ----
const MAKE_ABBR = {NISS:'NISSAN',TOYT:'TOYOTA',HOND:'HONDA',CHEV:'CHEVROLET',CHEVY:'CHEVROLET',MERZ:'MERCEDES-BENZ',MBNZ:'MERCEDES-BENZ',VOLK:'VOLKSWAGEN',VW:'VOLKSWAGEN',HYUN:'HYUNDAI',MAZD:'MAZDA',SUBA:'SUBARU',MITS:'MITSUBISHI',LEXS:'LEXUS',ACUR:'ACURA',INFI:'INFINITI',CADI:'CADILLAC',LNDR:'LAND ROVER',JAGU:'JAGUAR',HARL:'HARLEY-DAVIDSON',KAWK:'KAWASAKI',YAMA:'YAMAHA',SUZI:'SUZUKI',TESL:'TESLA',PORS:'PORSCHE',DODG:'DODGE',CHRY:'CHRYSLER',LINC:'LINCOLN',MERC:'MERCURY',PONT:'PONTIAC',SATN:'SATURN',SCIO:'SCION',BUIC:'BUICK',VOLV:'VOLVO'};
function canonMake(m) {
  m = (m || '').toUpperCase().replace(/[^A-Z\- ]/g, '').trim();
  if (!m) return '';
  if (MAKE_ABBR[m]) return MAKE_ABBR[m];
  const all = Object.keys(MAKE_WMI).concat(MAKE_EXTRA);
  if (all.includes(m)) return m;
  const hit = all.find((n) => m.length >= 4 && n.startsWith(m));
  return hit || m;
}
function parseDocText(text) {
  const t = (text || '').toUpperCase();
  const years = Array.from(new Set((t.match(/\b(19[5-9]\d|20[0-3]\d)\b/g) || []).map(Number)));
  const names = Object.keys(MAKE_WMI).concat(MAKE_EXTRA);
  const makes = new Set();
  names.forEach((n) => { const re = new RegExp('(^|[^A-Z])' + n.replace(/[-\s]/g, '[-\\s]?') + '([^A-Z]|$)'); if (re.test(t)) makes.add(n); });
  Object.keys(MAKE_ABBR).forEach((a) => { if (new RegExp('(^|[^A-Z0-9])' + a + '([^A-Z0-9]|$)').test(t)) makes.add(MAKE_ABBR[a]); });
  return { text: t, squashed: t.replace(/[^A-Z0-9]/g, ''), years, makes: Array.from(makes) };
}
function compareDoc(D, v) {
  // returns [{k:'ok'|'bad'|'unsure', label, msg}] — never blocks the form; a mismatch is for you to look at
  const rows = [];
  if (!D) return rows;
  if (v.year) {
    if (D.years.includes(Number(v.year))) rows.push({ k: 'ok', label: 'Year', msg: v.year + ' appears on the document.' });
    else rows.push({ k: 'unsure', label: 'Year', msg: v.year + ' not found in the text' + (D.years.length ? ' (document shows ' + D.years.slice(0, 5).join(', ') + ')' : '') + ' — check by eye.' });
  }
  const vm = canonMake(v.make);
  if (vm) {
    if (D.makes.includes(vm)) rows.push({ k: 'ok', label: 'Make', msg: vm + ' appears on the document.' });
    else if (D.makes.length) rows.push({ k: 'bad', label: 'Make', msg: 'Vehicle is ' + vm + ' but the document shows ' + D.makes.join(' / ') + '.' });
    else rows.push({ k: 'unsure', label: 'Make', msg: 'Could not find a make on the document — check by eye.' });
  }
  const mt = (v.model || '').toUpperCase().split(/[^A-Z0-9]+/).filter((x) => x.length >= 3)[0];
  if (mt) {
    if (D.text.includes(mt)) rows.push({ k: 'ok', label: 'Model', msg: mt + ' appears on the document.' });
    else rows.push({ k: 'unsure', label: 'Model', msg: mt + ' not found in the text — check by eye.' });
  }
  const pl = (v.plate || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (pl.length >= 5) {
    if (D.squashed.includes(pl)) rows.push({ k: 'ok', label: 'Plate', msg: pl + ' appears on the document.' });
    else rows.push({ k: 'unsure', label: 'Plate', msg: pl + ' not found in the text — check by eye (titles may not show the plate).' });
  }
  return rows;
}
// ---- Read the job-record details off the ownership document (owner, address, plate, expiration, issuing state) ----
// Every value is a suggestion: it is filled in blue and must be confirmed in the final check. Layouts differ by state,
// so anything not found is simply left for you to type.
const US_STATES = {ALABAMA:'AL',ALASKA:'AK',ARIZONA:'AZ',ARKANSAS:'AR',CALIFORNIA:'CA',COLORADO:'CO',CONNECTICUT:'CT',DELAWARE:'DE','DISTRICT OF COLUMBIA':'DC',FLORIDA:'FL',GEORGIA:'GA',HAWAII:'HI',IDAHO:'ID',ILLINOIS:'IL',INDIANA:'IN',IOWA:'IA',KANSAS:'KS',KENTUCKY:'KY',LOUISIANA:'LA',MAINE:'ME',MARYLAND:'MD',MASSACHUSETTS:'MA',MICHIGAN:'MI',MINNESOTA:'MN',MISSISSIPPI:'MS',MISSOURI:'MO',MONTANA:'MT',NEBRASKA:'NE',NEVADA:'NV','NEW HAMPSHIRE':'NH','NEW JERSEY':'NJ','NEW MEXICO':'NM','NEW YORK':'NY','NORTH CAROLINA':'NC','NORTH DAKOTA':'ND',OHIO:'OH',OKLAHOMA:'OK',OREGON:'OR',PENNSYLVANIA:'PA','RHODE ISLAND':'RI','SOUTH CAROLINA':'SC','SOUTH DAKOTA':'SD',TENNESSEE:'TN',TEXAS:'TX',UTAH:'UT',VERMONT:'VT',VIRGINIA:'VA',WASHINGTON:'WA','WEST VIRGINIA':'WV',WISCONSIN:'WI',WYOMING:'WY'};
const STATE_CODES = new Set(Object.values(US_STATES));
const MONTHS = {JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,SEPT:9,OCT:10,NOV:11,DEC:12};
const NAME_STOP = /\b(TITLE|CERTIFICATE|VEHICLE|DEPARTMENT|DEPT|STATE OF|COMMONWEALTH|MOTOR|OWNER|OWNERS|LIEN|LIENHOLDER|ADDRESS|MAKE|MODEL|YEAR|PLATE|REGISTRATION|ISSUE|ISSUED|DATE|VIN|BODY|COLOR|WEIGHT|ODOMETER|SIGNATURE|COUNTY|DIVISION|BUREAU|REVENUE|TRANSPORTATION|SECRETARY|EXPIRES|EXPIRATION|FEES?|TAX|CLASS|TYPE|NUMBER|MAIL|RETURN|SERVICE|POSTMASTER|BOX|OFFICE|IDENTIFICATION|BRAND|MILES|VALID|RECEIPT|FIRST|SECOND|SECURITY|INTEREST)\b/;
function parseDocFields(text) {
  const T = (text || '').toUpperCase().replace(/[|]/g, 'I').replace(/[ \t]+/g, ' ');
  const lines = T.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const F = {};
  // Issuing state: a full state name in the heading ("STATE OF TEXAS", "NEVADA DEPARTMENT OF MOTOR VEHICLES") scores highest.
  const names = Object.keys(US_STATES).sort((a, b) => b.length - a.length);
  const score = {};
  lines.forEach((l, i) => {
    let rest = l;
    names.forEach((n) => {
      const re = new RegExp('(^|[^A-Z])' + n.replace(/ /g, '\\s?') + '(?=[^A-Z]|$)', 'g');
      if (!re.test(rest)) return;
      rest = rest.replace(re, ' ');
      const c = US_STATES[n];
      let s = 1;
      if (new RegExp('(STATE|COMMONWEALTH) OF\\s?' + n.replace(/ /g, '\\s?')).test(l)) s += 4;
      if (new RegExp(n.replace(/ /g, '\\s?') + '\\s?(DEPARTMENT|DEPT|DMV|DIVISION|BUREAU|MOTOR|CERTIFICATE|VEHICLE|REGISTRATION|TITLE)').test(l)) s += 4;
      if (i < 4) s += 2;
      score[c] = (score[c] || 0) + s;
    });
  });
  const best = Object.keys(score).sort((a, b) => score[b] - score[a])[0];
  if (best) F.state = best;

  // Plate number: after a plate label on the same line, or the next line when the label is a column heading.
  const PLATE_LBL = /(LICENSE\s?PLATE|LIC\.?\s?PLATE|PLATE\s?(?:NO\.?|NUMBER|#)?|TAG\s?(?:NO\.?|NUMBER|#)?|LICENSE\s?(?:NO\.?|NUMBER|#)|LIC\.?\s?(?:NO\.?|NUMBER|#))\s?[:#.]?\s?/;
  const plateLike = (w) => w && /^[A-Z0-9]{2,8}$/.test(w) && /\d/.test(w) && /[A-Z]/.test(w) && !/^\d{5}$/.test(w) && !STATE_CODES.has(w);
  for (let i = 0; i < lines.length && !F.plate; i++) {
    const m = lines[i].match(PLATE_LBL); if (!m) continue;
    const after = lines[i].slice(m.index + m[0].length).replace(/^(TYPE|CLASS)\b.*/, '');
    // a plate may be printed with one space or dash in it ("832 TRW", "ABC-1234")
    const firstPlate = (str, anywhere) => {
      const w = str.split(/[\s:\-]+/).filter(Boolean);
      for (let k = 0; k < (anywhere ? w.length : 1); k++) {
        if (plateLike(w[k])) return w[k];
        if (w[k + 1] && (w[k] + w[k + 1]).length <= 8 && /^[A-Z0-9]+$/.test(w[k] + w[k + 1]) && !/^\d+$/.test(w[k + 1]) && plateLike(w[k] + w[k + 1])) return w[k] + w[k + 1];
      }
      return '';
    };
    F.plate = firstPlate(after, false) || (lines[i + 1] ? firstPlate(lines[i + 1], true) : '');
    if (!F.plate) delete F.plate;
  }

  // Expiration (registration cards): MM/DD/YYYY, MM/YYYY, MM/YY or "MAR 2027" after an expiration label → MM/YYYY.
  const EXP_LBL = /(EXPIRATION\s?DATE|EXPIRATION|EXPIRES|EXP\.?\s?DATE|REG\.?\s?EXP\w*|VALID\s?(?:THRU|THROUGH|UNTIL|TO)|EXP\b\.?)/;
  const toMY = (s) => {
    let m = s.match(/\b(0?[1-9]|1[0-2])\s?[\/\-.]\s?(?:[0-3]?\d\s?[\/\-.]\s?)?((?:19|20)?\d{2})\b/);
    if (m) { let y = +m[2]; if (y < 100) y += 2000; return String(+m[1]).padStart(2, '0') + '/' + y; }
    m = s.match(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)[A-Z]*\.?\s?(?:[0-3]?\d,?\s?)?((?:19|20)\d{2})\b/);
    if (m) return String(MONTHS[m[1]]).padStart(2, '0') + '/' + m[2];
    return '';
  };
  for (let i = 0; i < lines.length && !F.exp; i++) {
    const m = lines[i].match(EXP_LBL); if (!m) continue;
    F.exp = toMY(lines[i].slice(m.index + m[0].length)) || (lines[i + 1] ? toMY(lines[i + 1]) : '');
  }
  if (F.exp) { const [mm, yy] = F.exp.split('/').map(Number); if (yy < 1990 || yy > new Date().getFullYear() + 3 || mm < 1) delete F.exp; }

  // Owner name and address: a "CITY ST 12345" line, a street line above it, and a name line above that.
  const CSZ = /^(.*?[A-Z][A-Z .'\-]*?),?\s([A-Z]{2})\.?\s(\d{5})(?:\s?-\s?\d{4})?\b/;
  const looksName = (l) => l && /^[A-Z][A-Z ,.'&\-]{3,}$/.test(l) && l.trim().split(/\s+/).length >= 2 && !NAME_STOP.test(l);
  const looksStreet = (l) => l && (/^\d{1,6}[A-Z]?\s[A-Z0-9]/.test(l) || /\bP\.?\s?O\.?\s?BOX\b/.test(l));
  const blocks = [];
  lines.forEach((l, i) => {
    const m = l.match(CSZ); if (!m || !STATE_CODES.has(m[2])) return;
    let city = m[1].trim(), street = '', nameLn = '', si = -1;
    // street may share the line with the city ("123 MAIN ST AUSTIN TX 78701") — keep it as one address line then
    if (looksStreet(city)) { street = city; city = ''; si = i; }
    else if (looksStreet(lines[i - 1])) { street = lines[i - 1]; si = i - 1; }
    else if (looksStreet(lines[i - 2]) && !looksName(lines[i - 1])) { street = lines[i - 2] + ' ' + lines[i - 1]; si = i - 2; }
    if (si < 0) return;
    let nm = lines[si - 1] || '';
    const lbl = nm.match(/^(?:REGISTERED\s)?OWNERS?(?:\(S\))?(?:\sNAME)?\s?[:.]?\s?(.*)$/);
    if (lbl) nm = lbl[1];
    if (!looksName(nm) && looksName(lines[si - 2]) && !looksName(lines[si - 1])) nm = lines[si - 2];
    if (!looksName(nm)) return;
    // second owner on the next line up ("AND"/"OR" lines) is kept with the first
    const up = lines[si - 2];
    if (looksName(up) && (/^(AND|OR|&)\b/.test(nm) || /\b(AND|OR|&)$/.test(up)) && !/OWNER/.test(up)) nm = up + ' ' + nm;
    const ctx = lines.slice(Math.max(0, si - 4), si).join(' ');
    blocks.push({ name: nm.replace(/\s{2,}/g, ' ').trim(), addr: (street + (city ? ', ' + city + ',' : '') + ' ' + m[2] + ' ' + m[3]).replace(/\s{2,}/g, ' ').trim(),
      owner: /OWNER/.test(ctx) && !/LIEN|SECURED|MAIL\s?TO/.test(ctx), lien: /LIEN|SECURED PARTY|SECURITY INTEREST/.test(ctx) });
  });
  const pick = blocks.find((b) => b.owner) || blocks.find((b) => !b.lien);
  if (pick) { F.owner = pick.name; F.ownerAddr = pick.addr; }
  // no state named on the page: fall back to the owner's address state (usually the state that issued it); confirmed like the rest
  if (!F.state && pick) { const sc = pick.addr.match(/\b([A-Z]{2}) \d{5}$/); if (sc) F.state = sc[1]; }
  return F;
}
function applyDocFields(F, docType) {
  const filled = [];
  const put = (id, v, label) => { if (v && setSuggest(id, v, 'doc')) filled.push(label); };
  // an MSO/MCO shows the manufacturer's address, not the owner's
  if (docType !== 'msomco') { put('req_name', F.owner, 'owner name'); put('req_addr', F.ownerAddr, 'owner address'); }
  if (F.plate) {
    const pt = $('plate_type');
    if ((pt.value === 'none' || pt.dataset.vpic === '1') && !$('plate_no').value) { pt.value = 'plate'; pt.dataset.vpic = '1'; pt.dataset.src = 'doc'; pt.classList.add('vpic'); pt.dispatchEvent(new Event('change', { bubbles: true })); }
    put('plate_no', F.plate, 'plate');
    if (F.state) put('plate_state', F.state, 'plate state');
    if (F.exp) put('plate_exp', F.exp, 'expiration');
  }
  // State last registered: the issuing state of a title or registration; an MSO/MCO means the vehicle was never registered.
  if (docType === 'msomco') put('lastreg', 'NONE', 'state last registered (none, new vehicle)');
  else if (F.state && (docType === 'reg' || docType === 'title')) put('lastreg', F.state, 'state last registered');
  return filled;
}

let docRead = null;
function renderDocCompare() {
  const box = $('docCompare'); if (!box) return;
  box.innerHTML = '';
  if (!docRead) return;
  const rows = compareDoc(docRead, { year: $('year').value, make: $('make').value, model: $('model').value, plate: $('plate_no').value });
  if (!rows.length) { box.textContent = 'Fill in the vehicle year, make and model above to compare them with this document.'; box.className = 'docCompare dim'; return; }
  box.className = 'docCompare';
  const h = document.createElement('b'); h.textContent = 'Document vs. vehicle (extra check — only the VIN is asked for on the form)'; box.appendChild(h);
  rows.forEach((r) => {
    const d = document.createElement('div'); d.className = 'dc ' + r.k;
    d.textContent = (r.k === 'ok' ? '✓ ' : r.k === 'bad' ? '✗ ' : '? ') + r.label + ': ' + r.msg;
    box.appendChild(d);
  });
}
async function readDocPhoto(img, kind, stat) {
  const vinRes = await readVinFromLines(img);
  applyVin(kind, vinRes, stat);
  const page = await pageWords(img, '12');
  const text = page.text;
  docRead = parseDocText(text);
  if (!vinRes.good.length) {
    // Page-style documents: the line finder is built for plates, so also look for a valid VIN in the page text.
    // OCR reads 0 as O on many fonts (VINs never use I, O or Q). Positions 14-17 are always digits, which rules out chance hits like dates.
    const fix = (x) => x.replace(/O/g, '0').replace(/I/g, '1').replace(/Q/g, '0');
    const toks = (text.match(/[A-Z0-9]{17}/g) || []).concat((text.replace(/[ \t]+/g, '').match(/[A-Z0-9]{17}/g) || [])).map(fix);
    const hit = toks.find((x) => vinValid(x) && /\d{4}$/.test(x));
    if (hit) { $('docvin').value = hit; stat.textContent = 'Read from the document — check it against the photo.'; refresh(); }
  }
  renderDocCompare();
  let t = '';
  if (/SALVAGE/.test(text)) t = 'salvage';
  else if (/MANUFACTURER.?S (CERTIFICATE|STATEMENT)|\bMSO\b|\bMCO\b/.test(text)) t = 'msomco';
  else if (/CERTIFICATE OF TITLE|\bTITLE\b/.test(text)) t = 'title';
  else if (/REGISTRATION/.test(text)) t = 'reg';
  if (t) { $('s8_type').value = t; stat.textContent += ' Document looks like: ' + $('s8_type').selectedOptions[0].text + '.'; }
  // Job-record details. The sparse page read loses line order on some layouts, so read the page again as a block if needed.
  // Column-by-column first (keeps an owner's address apart from a lienholder's), then the page as read.
  let F = mergeDocFields([parseDocFields(columnText(page.words)), parseDocFields(text)]);
  if (!F.owner || (t === 'reg' && (!F.plate || !F.exp))) F = mergeDocFields([F, parseDocFields(await fullText(img, '4'))]);
  lastDocFields = F;
  const filled = applyDocFields(F, t || $('s8_type').value);
  stat.textContent += filled.length ? ' Filled in blue: ' + filled.join(', ') + '. Confirm them against the document.' : ' Owner and plate not found on this document; type them in the job record.';
  refresh();
}
let lastDocFields = null;

function practicePhoto(kind, row) {
  const th = row.querySelector('.thumb'); th.src = 'practice/' + kind + '.png'; th.classList.remove('hidden');
  const stat = row.querySelector('.ocrstat'); stat.textContent = 'Practice: reading the sample photo…';
  setTimeout(() => {
    const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    if (kind === 'vin') { set('vin', PVIN); stat.textContent = 'Practice: read ' + PVIN + ' from the sample photo. On a real job, compare every character with the car.'; }
    else if (kind === 'doc') {
      set('docvin', PVIN); set('s8_type', 'reg');
      const ptxt = 'SAMPLE STATE VEHICLE REGISTRATION\nPLATE NO PRC4821\nEXPIRES 03/2027\nYEAR / MAKE 2018 TOYOTA\nMODEL CAMRY 4DR SEDAN\nVIN ' + PVIN + '\nREGISTERED OWNER\nPRACTICE CUSTOMER\n123 SAMPLE ST\nANYTOWN, NV 89501';
      docRead = parseDocText(ptxt);
      const pf = applyDocFields(parseDocFields(ptxt), 'reg');
      renderDocCompare();
      stat.textContent = 'Practice: read the VIN and document type from the sample registration, and filled in blue: ' + pf.join(', ') + '. Look at the comparison below it.';
    }
    else if (kind === 'label') { set('s6_status', 'agrees'); set('s6_ind', 'fmvss'); stat.textContent = 'Practice: label VIN matches the vehicle VIN and states FMVSS compliance.'; }
    else if (kind === 'odo') { set('odo', '48217'); set('odo_unit', 'miles'); set('odo_digits', '5'); stat.textContent = 'Practice: read 48217 miles. On a real job, check it is the total and not the trip meter.'; }
    else if (kind === 'emis') { set('s9', 'both'); set('s9_family', 'JTYXV02.5BAA'); stat.textContent = 'Practice: label mentions EPA and California; engine family JTYXV02.5BAA.'; }
    refresh();
  }, 400);
}

async function handlePhoto(kind, file, row) {
  if (PRACTICE) { practicePhoto(kind, row); return; }
  const th = row.querySelector('.thumb'); th.src = URL.createObjectURL(file); th.classList.remove('hidden');
  const stat = row.querySelector('.ocrstat');
  const ocrKind = row.dataset.ocr;
  if (!ocrKind) return;
  stat.textContent = 'Reading photo… (first time can take a few seconds)';
  try {
    if (ocrKind === 'vin' || ocrKind === 'docvin' || ocrKind === 'odo') {
      const cv = await fileToCanvas(file);
      const img = Reader.toGray(cv, Reader.MAXW);
      photoCache[ocrKind] = { img, cv, row };
      row.querySelector('.boxbtn').classList.remove('hidden');
      if (ocrKind === 'odo') applyOdo(await readOdoFromLines(img), stat);
      else if (ocrKind === 'docvin') await readDocPhoto(img, ocrKind, stat);
      else applyVin(ocrKind, await readVinFromLines(img), stat);
    } else if (ocrKind === 'label') {
      const cv = await orientCanvas(await fileToCanvas(file)); const img = Reader.toGray(cv, Reader.MAXW);
      await readLabelPhoto(img, stat);
    } else if (ocrKind === 'emis') {
      const cv = await orientCanvas(await fileToCanvas(file));
      // Emission labels are often white-on-black, glossy and slightly slanted: read a few straightened/inverted passes and vote.
      const passes = [[true, 3], [true, 6], [false, 0], [true, 0], [true, -3]];
      let all = ''; const votes = {};
      for (const [inv, deg] of passes) {
        let c = deg ? rotCanvas(cv, deg, '#777') : cv; if (inv) c = invCanvas(c);
        const t = await fullText(Reader.toGray(c, Reader.MAXW), '6'); all += '\n' + t;
        const m = t.match(/GROUP\s*[:;]?\s*([A-Z0-9][A-Z0-9.]{8,14}[A-Z0-9])/) || t.match(/(?:ENGINE\s*FAMILY|TEST\s*GROUP|FAMILY)\s*(?:NO\.?|NUMBER|#)?\s*[:#]?\s*([A-Z0-9][A-Z0-9.\-]{7,15}[A-Z0-9])/);
        if (m) votes[m[1]] = (votes[m[1]] || 0) + 1;
        if (Object.values(votes).some((n) => n >= 2)) break;
      }
      const up = all;
      const ca = /CALI\w{0,5}NIA|CALITORNIA|LEV\s?\d|ULEV/.test(up), epa = /\bEPA\b|U\.?\s?S\.?\s?EP|ENVIRONMENTAL PROTECTION|\bT\d[A-Z]\d\b/.test(up);
      let hint = '';
      if (ca && epa) { hint = 'Label text mentions both California and EPA/federal.'; $('s9').value = 'both'; }
      else if (ca) { hint = 'Label text mentions California.'; $('s9').value = 'ca'; }
      else if (epa) { hint = 'Label text mentions EPA/federal.'; $('s9').value = 'epa'; }
      else hint = 'Could not tell from the photo.';
      setStatus($('emisHint'), 'warnx', hint + ' Confirm by reading the label.');
      const ranked = Object.keys(votes).sort((x, y) => votes[y] - votes[x]);
      const toks = ranked.concat((up.match(/\b[A-Z0-9][A-Z0-9.\-]{8,15}[A-Z0-9]\b/g) || []).filter((t) => /\d/.test(t) && /[A-Z]/.test(t) && /\./.test(t))).filter((x, i, a2) => a2.indexOf(x) === i).slice(0, 6);
      chips('emisChips', toks, (v) => { $('s9_family').value = v; refresh(); });
      if (ranked.length && votes[ranked[0]] >= 2) { $('s9_family').value = ranked[0]; stat.textContent = 'Read from label: ' + ranked[0] + ' — confirm it against the label.'; }
      else stat.textContent = toks.length ? 'Not sure of the engine family / test group. Tap the closest one below, or type it.' : 'Type the engine family / test group number.';
    }
  } catch (e) {
    stat.textContent = 'Photo reading is not available right now. Type the value instead.';
  }
  refresh();
}


/* ---- "Box the text" fallback ---- */
const crop = { kind: null, rect: null, drag: null, scale: 1 };
function openCrop(kind) {
  const pc = photoCache[kind]; if (!pc) return;
  crop.kind = kind; crop.rect = null;
  const cvs = $('cropCv'); const maxW = Math.min(window.innerWidth - 24, 760);
  crop.scale = maxW / pc.cv.width; cvs.width = maxW; cvs.height = Math.round(pc.cv.height * crop.scale);
  drawCrop(); $('cropModal').classList.remove('hidden'); $('cropMsg').textContent = 'Drag a box tightly around the characters.';
}
function drawCrop() {
  const pc = photoCache[crop.kind], cvs = $('cropCv'), g = cvs.getContext('2d');
  g.drawImage(pc.cv, 0, 0, cvs.width, cvs.height);
  if (crop.rect) { const r = crop.rect; g.strokeStyle = '#F26A0F'; g.lineWidth = 3; g.strokeRect(r.x, r.y, r.w, r.h); }
}
function wireCrop() {
  const cvs = $('cropCv');
  const pos = (e) => { const b = cvs.getBoundingClientRect(); return { x: (e.clientX - b.left) * cvs.width / b.width, y: (e.clientY - b.top) * cvs.height / b.height }; };
  cvs.addEventListener('pointerdown', (e) => { cvs.setPointerCapture(e.pointerId); crop.drag = pos(e); crop.rect = { x: crop.drag.x, y: crop.drag.y, w: 0, h: 0 }; });
  cvs.addEventListener('pointermove', (e) => { if (!crop.drag) return; const p = pos(e); crop.rect = { x: Math.min(crop.drag.x, p.x), y: Math.min(crop.drag.y, p.y), w: Math.abs(p.x - crop.drag.x), h: Math.abs(p.y - crop.drag.y) }; drawCrop(); });
  const up = () => { crop.drag = null; };
  cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up);
  $('cropCancel').onclick = () => $('cropModal').classList.add('hidden');
  $('cropGo').onclick = async () => {
    const r = crop.rect; if (!r || r.w < 20 || r.h < 8) { $('cropMsg').textContent = 'Draw a box around the characters first.'; return; }
    const pc = photoCache[crop.kind]; const k = pc.img.w / $('cropCv').width;
    const box = { x0: Math.round(r.x * k), y0: Math.round(r.y * k), x1: Math.round((r.x + r.w) * k), y1: Math.round((r.y + r.h) * k) };
    const lh = Math.max(14, (box.y1 - box.y0) * 0.7);
    const need = crop.kind === 'odo' ? 3 : 10;
    const mk = (sign) => {
      const found = Reader.findLinesIn(pc.img, box, sign).filter((L) => L.n >= need && L.n <= (crop.kind === 'odo' ? 14 : 19)).sort((a, b) => b.mh * b.n - a.mh * a.n)[0];
      return found ? Object.assign({}, found, { n: crop.kind === 'odo' ? found.n : 17 }) : Object.assign({ n: 17, mh: lh, sign }, box);
    };
    $('cropMsg').textContent = 'Reading…'; $('cropGo').disabled = true;
    const stat = pc.row.querySelector('.ocrstat');
    try {
      if (crop.kind === 'odo') applyOdo(await readOdoFromLines(pc.img, [mk(1), mk(-1)]), stat);
      else applyVin(crop.kind, await readVinFromLines(pc.img, [mk(1), mk(-1)]), stat);
    } catch (e) { stat.textContent = 'Could not read that box. Type the value instead.'; }
    $('cropGo').disabled = false; $('cropModal').classList.add('hidden'); refresh();
  };
}

/* ---------------- VIN lookup (NHTSA vPIC) ----------------
   Only the 17-character VIN is sent to NHTSA's free public decoder. Results are suggestions: they fill EMPTY fields,
   mark them blue, and never touch what the verifier typed or chose. Offline or on any error, nothing changes. */
const VPIC = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/';
const vpicCache = {};
let vpicVin = '';
function vpicBtm(bc, doors) {
  const b = (bc || '').toLowerCase(), d = parseInt(doors, 10) || 0;
  if (/^sedan/.test(b)) return d === 2 ? '2D' : d === 5 ? '5D' : d === 4 ? '4D' : 'SD';
  if (/^coupe/.test(b)) return 'CP';
  if (/^convertible/.test(b)) return 'CV';
  if (/^roadster/.test(b)) return 'RD';
  if (/^hatchback/.test(b)) return d === 2 ? '2H' : (d === 4 || d === 5) ? '4H' : 'HB';
  if (/^wagon/.test(b)) return 'SW';
  if (/sport utility|crossover/.test(b)) return d === 2 ? 'UT' : '4W';
  if (/^pickup/.test(b)) return 'PK';
  if (/^(van|minivan|cargo van)/.test(b)) return 'VN';
  if (/^motorcycle/.test(b)) return /dual/.test(b) ? '' : 'RS';
  return '';
}
function vpicMotive(fuel, elec) {
  const f = (fuel || '').toLowerCase(), e = (elec || '').toLowerCase();
  if (/fcev|fuel cell/.test(e) || /hydrogen/.test(f)) return 'R';
  if (!/mild|mhev/.test(e) && /phev|shev|hev|plug-in|hybrid/.test(e)) return 'Q';
  if (/^electric/.test(f) || /bev|battery electric/.test(e)) return 'E';
  if (/flexible|e85/.test(f)) return 'F';
  if (/diesel/.test(f)) return 'D';
  if (/gasoline/.test(f)) return 'G';
  if (/natural gas|cng|lng/.test(f)) return 'N';
  if (/propane|lpg|liquefied petroleum/.test(f)) return 'P';
  if (/methanol/.test(f)) return 'M';
  if (/butane/.test(f)) return 'B';
  return '';
}
function vpicCat(vt) {
  const t = (vt || '').toUpperCase();
  if (t === 'PASSENGER CAR' || t.indexOf('MULTIPURPOSE') === 0) return 'auto';
  if (t === 'MOTORCYCLE') return 'moto';
  return '';
}
function mapVpic(r) {
  if (!r || !r.Make) return null;
  const m = { year: String(r.ModelYear || ''), make: String(r.Make).toUpperCase(), model: String(r.Model || '').toUpperCase(),
    body: r.BodyClass || '', doors: r.Doors || '', cat: vpicCat(r.VehicleType), btm: vpicBtm(r.BodyClass, r.Doors),
    motive: vpicMotive(r.FuelTypePrimary, r.ElectrificationLevel), gvwr: r.GVWR || '', fuelTxt: r.FuelTypePrimary || '', notes: [] };
  if (m.cat === 'moto') m.wheels = '2';
  if (/ESCALADE EXT|AVALANCHE|SPORT TRAC|H2.*SUT|^FRONTIER/i.test(m.model + ' ' + (r.Series || ''))) { m.btm = 'PK'; m.notes.push('This model is listed as a pickup on the form notes, so the body type is PK.'); }
  const cls = /Class\s+(\d+)/i.exec(m.gvwr);
  if (/^pickup/i.test(m.body)) m.notes.push('Pickup: confirm the cab style for the body type (PK, PC, 3C or 4C).');
  if (cls && Number(cls[1]) >= 3) m.notes.push('Weight class ' + cls[1] + ': GVWR may be over 11,499 lb. Read the door label; the body type may need to be VA.');
  if (!m.cat) m.notes.push('Category not set: pick it yourself (' + (r.VehicleType || 'unknown type') + ').');
  if (r.ErrorCode && !/^0(,|$)/.test(String(r.ErrorCode))) m.notes.push('NHTSA flagged this VIN (' + String(r.ErrorText || r.ErrorCode).slice(0, 90) + '). Compare it to the car.');
  return m;
}
async function vpicLookup(vin) {
  if (PRACTICE) return { m: vin === PVIN ? mapVpic(PRACTICE_VPIC) : null };
  if (vpicCache[vin]) return vpicCache[vin];
  const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
  try {
    const res = await fetch(VPIC + encodeURIComponent(vin) + '?format=json', { signal: ctl ? ctl.signal : undefined });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    const r = j && j.Results && j.Results[0];
    vpicCache[vin] = { m: mapVpic(r) };
    return vpicCache[vin];
  } finally { if (timer) clearTimeout(timer); }
}
function setSuggest(id, val, src) {
  // fill only if empty or still holding an earlier lookup suggestion; mark blue until the verifier edits it
  const el = $(id);
  if (!val) return false;
  const mine = el.dataset.vpic === '1';
  if (el.value && !mine) return false;
  if (el.tagName === 'SELECT' && !Array.from(el.options).some((o) => o.value === val)) return false;
  el.value = val; el.dataset.vpic = '1'; el.classList.add('vpic'); if (src) el.dataset.src = src; else delete el.dataset.src;
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}
// a new VIN lookup clears only its own (NHTSA) suggestions; document suggestions stay until a new document photo
function clearVpicMarks(src) { document.querySelectorAll('.vpic').forEach((el) => { if ((el.dataset.src || '') !== (src || '')) return; el.classList.remove('vpic'); delete el.dataset.vpic; delete el.dataset.src; }); }
function applyVpic(m) {
  const filled = [], warns = [];
  const mk = $('make');
  if (mk.dataset.user !== '1') {
    if (mk.value && mk.dataset.auto === mk.value) { mk.value = ''; delete mk.dataset.auto; }
    if (setSuggest('make', m.make)) filled.push('make');
  }
  if (mk.value && mk.value.toUpperCase() !== m.make && mk.dataset.vpic !== '1') warns.push('NHTSA says the make is ' + m.make + ', you have ' + mk.value.toUpperCase() + '.');
  if (setSuggest('model', m.model)) filled.push('model');
  if (setSuggest('cat', m.cat)) filled.push('category');
  if (setSuggest('btm', m.btm)) filled.push('body type');
  if (setSuggest('motive', m.motive)) filled.push('fuel');
  if (m.wheels && $('wheels').value === '4') { $('wheels').value = m.wheels; $('wheels').dispatchEvent(new Event('input', { bubbles: true })); filled.push('wheels'); }
  const yr = $('year');
  if (m.year && !yr.dataset.touched && Array.from(yr.options).some((o) => o.value === m.year) && yr.value !== m.year) { yr.value = m.year; yr.dispatchEvent(new Event('change', { bubbles: true })); filled.push('year'); }
  else if (m.year && yr.value && yr.value !== m.year && yr.dataset.touched) warns.push('NHTSA says model year ' + m.year + ', you have ' + yr.value + '.');
  return { filled, warns };
}
let vpicTimer = null;
function scheduleVpic() {
  clearTimeout(vpicTimer);
  const el = $('vinLookup'), vin = collect().vin;
  if (!vinValid(vin)) { vpicVin = ''; setStatus(el, '', ''); return; }
  if (vin === vpicVin) return;
  vpicTimer = setTimeout(async () => {
    setStatus(el, 'warnx', 'Looking up this VIN…');
    try {
      const out = await vpicLookup(vin);
      if (collect().vin !== vin) return;
      vpicVin = vin;
      if (!out.m) { setStatus(el, 'warnx', 'NHTSA has no data for this VIN. Fill the vehicle details in by hand.'); return; }
      clearVpicMarks();
      const a = applyVpic(out.m);
      const head = [out.m.year, out.m.make, out.m.model].filter(Boolean).join(' ') + (out.m.body ? ' · ' + out.m.body : '') + (out.m.doors ? ', ' + out.m.doors + ' doors' : '') + (out.m.fuelTxt ? ' · ' + out.m.fuelTxt : '');
      const wt = out.m.gvwr ? ' Weight class: ' + out.m.gvwr.replace(/\s*\(.*$/, '') + '. Read the exact GVWR from the door label.' : '';
      setStatus(el, a.warns.length ? 'warnx' : 'ok', 'NHTSA lookup: ' + head + '.' + (a.filled.length ? ' Filled (blue): ' + a.filled.join(', ') + '. Confirm each against the vehicle and the document.' : ' Nothing new to fill.') + wt + (out.m.notes.length ? ' ' + out.m.notes.join(' ') : '') + (a.warns.length ? ' ' + a.warns.join(' ') : ''));
      refresh();
    } catch (e) {
      setStatus(el, 'warnx', 'VIN lookup unavailable (no signal?). Fill the vehicle details in by hand.');
    }
  }, 500);
}

/* ---------------- Guided photo sequence ----------------
   One fixed order so every job follows the same pattern: VIN, ownership document, door-jamb label, odometer, emission label.
   Each "Take photo" tap opens the camera for that step's normal photo button; nothing else about the tool changes. */
const GUIDE = [
  { key: 'vin',   name: 'VIN',                hint: 'Photograph the VIN plate (dash or windshield). Then read it against the car.' },
  { key: 'doc',   name: 'Ownership document', hint: 'Title, registration card or MSO/MCO. Fill the page; keep glare off it.' },
  { key: 'label', name: 'Door-jamb label',    hint: 'The federal certification label on the driver door jamb. Skip it if the vehicle has none.' },
  { key: 'odo',   name: 'Odometer',           hint: 'The total mileage, not the trip meter. Skip if there is no odometer.' },
  { key: 'emis',  name: 'Emission label',     hint: 'Under the hood. Skip it if the vehicle has none.' }
];
let guideStep = -1, guideDone = {}, guideObs = null;
function guideRow(i) { return document.querySelector('.photoRow[data-photo="' + GUIDE[i].key + '"]'); }
function guideRender() {
  const bar = $('guide'); if (!bar) return;
  document.body.classList.toggle('guiding', guideStep >= 0);
  bar.classList.toggle('hidden', guideStep < 0);
  if (guideStep < 0) return;
  const last = guideStep >= GUIDE.length;
  if (last) {
    const E = evaluate(collect());
    const blue = document.querySelectorAll('.vpic').length;
    $('guideTitle').textContent = 'Photos done';
    $('guideHint').textContent = (blue ? blue + ' details were filled in blue from the photos and the VIN lookup. ' : '') +
      (E.stops.length ? 'Stop: something on this vehicle means it goes to the CHP or DMV. ' : '') +
      (E.miss.length ? E.miss.length + ' item' + (E.miss.length > 1 ? 's' : '') + ' still need you, ending with the final check against the vehicle.' : 'Nothing left to fill. Do the final check against the vehicle.');
    $('guideStat').textContent = '';
    $('guideGo').textContent = E.miss.length ? 'Show what\u2019s left (' + E.miss.length + ')' : 'Go to the final check'; $('guideSkip').classList.add('hidden'); $('guideRetake').classList.add('hidden'); $('guideBack').classList.remove('hidden');
    return;
  }
  const g = GUIDE[guideStep], done = !!guideDone[g.key];
  $('guideTitle').textContent = 'Step ' + (guideStep + 1) + ' of ' + GUIDE.length + ': ' + g.name;
  $('guideHint').textContent = g.hint;
  const stat = guideRow(guideStep).querySelector('.ocrstat');
  $('guideStat').textContent = stat ? stat.textContent : '';
  const nxt = GUIDE[guideStep + 1];
  $('guideGo').textContent = done ? (nxt ? 'Next: ' + nxt.name + ' ▸' : 'Finish') : '📷 Take photo';
  $('guideSkip').classList.toggle('hidden', done);
  $('guideRetake').classList.toggle('hidden', !done);
  $('guideBack').classList.toggle('hidden', guideStep === 0);
}
function guideShow(i) {
  guideStep = i; guideRender();
  if (guideObs) { guideObs.disconnect(); guideObs = null; }
  if (i >= 0 && i < GUIDE.length) {
    const row = guideRow(i); row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const stat = row.querySelector('.ocrstat');
    if (stat && window.MutationObserver) { guideObs = new MutationObserver(guideRender); guideObs.observe(stat, { childList: true, characterData: true, subtree: true }); }
  }
}
function guideCamera() { const row = guideRow(guideStep); if (PRACTICE) { practicePhoto(GUIDE[guideStep].key, row); guideDone[GUIDE[guideStep].key] = true; guideRender(); return; }  const inp = row && row.querySelector('input[type=file]'); if (inp) inp.click(); }
function initGuide() {
  GUIDE.forEach((g, i) => {
    const inp = guideRow(i).querySelector('input[type=file]');
    inp.addEventListener('change', () => { if (inp.files && inp.files[0]) { guideDone[g.key] = true; if (guideStep === i) guideRender(); } });
  });
  $('guideStart').onclick = () => {
    if (collect().gate.some(Boolean)) { $('guideStartMsg').textContent = 'A pre-check item is ticked. Refer this customer to the CHP or DMV; no photos needed.'; return; }
    $('guideStartMsg').textContent = ''; guideDone = {}; guideShow(0);
  };
  $('guideGo').onclick = () => {
    if (guideStep >= GUIDE.length) { guideShow(-1); const t = $('missBox').classList.contains('hidden') ? $('make_pdf') : $('missBox'); t.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const g = GUIDE[guideStep];
    if (!guideDone[g.key]) { guideCamera(); return; }
    guideShow(guideStep + 1);
    if (guideStep < GUIDE.length) guideCamera();   // tap Next and the camera opens for the next photo
  };
  $('guideRetake').onclick = guideCamera;
  $('guideSkip').onclick = () => guideShow(guideStep + 1);
  $('guideBack').onclick = () => guideShow(Math.max(0, guideStep - 1));
  $('guideClose').onclick = () => guideShow(-1);
}

/* ---------------- Wire up ---------------- */
function init() {
  loadSettingsUI(); wireCrop();
  loadDraft();
  if (!$('exec_date').value) $('exec_date').value = today();
  document.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.closest('#settingsCard')) return;
    el.addEventListener('input', refresh); el.addEventListener('change', refresh);
  });
  { const sel = $('btmSel'); document.querySelectorAll('#btmList option').forEach((o) => { const e = document.createElement('option'); e.value = o.value; e.textContent = o.value + ' – ' + o.textContent; sel.appendChild(e); });
    sel.addEventListener('change', () => { if (sel.value) { $('btm').value = sel.value; $('btm').dispatchEvent(new Event('input', { bubbles: true })); } });
    $('btm').addEventListener('input', () => { const v = $('btm').value.toUpperCase(); sel.value = Array.from(sel.options).some((o) => o.value === v) ? v : ''; }); sel.value = Array.from(sel.options).some((o) => o.value === $('btm').value.toUpperCase()) ? $('btm').value.toUpperCase() : ''; }
  { const sel = $('makeSel'), mk = $('make'); const wmap = {};
    Object.keys(MAKE_WMI).forEach((n) => MAKE_WMI[n].split(' ').forEach((w) => { wmap[w] = n; }));
    Object.keys(MAKE_WMI).concat(MAKE_EXTRA).sort().forEach((n) => { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); });
    const sync = () => { const v = mk.value.toUpperCase(); sel.value = Array.from(sel.options).some((o) => o.value === v) ? v : ''; };
    sel.addEventListener('change', () => { if (sel.value) { mk.value = sel.value; delete mk.dataset.user; mk.dispatchEvent(new Event('input', { bubbles: true })); } });
    mk.addEventListener('input', (e) => { if (e.isTrusted) mk.dataset.user = '1'; sync(); });
    $('vin').addEventListener('input', () => { const w = $('vin').value.toUpperCase().slice(0, 3); const n = wmap[w];
      if (n && (!mk.value || mk.dataset.auto === mk.value) ) { mk.value = n; mk.dataset.auto = n; sync(); mk.dispatchEvent(new Event('input', { bubbles: true })); } });
    sync(); }
  $('s8_cond').addEventListener('change', () => { $('s8_cond').dataset.touched = '1'; });
  $('vin').addEventListener('input', () => { $('vinChips').innerHTML = ''; });
  $('vin').addEventListener('input', scheduleVpic);
  ['make', 'model', 'cat', 'btm', 'btmSel', 'motive', 'year', 'req_name', 'req_addr', 'plate_type', 'plate_no', 'plate_state', 'plate_exp', 'lastreg'].forEach((id) => { const el = $(id); const h = (e) => { if (!e.isTrusted) return; if (id === 'year') el.dataset.touched = '1'; const t = id === 'btmSel' ? $('btm') : el; t.classList.remove('vpic'); delete t.dataset.vpic; delete t.dataset.src; refresh(); }; el.addEventListener('input', h); el.addEventListener('change', h); });
  document.querySelectorAll('.photoRow').forEach((row) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); inp.className = 'hidden';
    row.appendChild(inp);
    row.querySelector('.cam').addEventListener('click', () => { if (PRACTICE) practicePhoto(row.dataset.photo, row); else inp.click(); });
    if (['vin', 'docvin', 'odo'].includes(row.dataset.ocr)) {
      const bb = document.createElement('button'); bb.type = 'button'; bb.className = 'ghost boxbtn hidden'; bb.textContent = '✂ Box the text';
      bb.addEventListener('click', () => openCrop(row.dataset.ocr)); row.insertBefore(bb, row.querySelector('.ocrstat'));
    }
    inp.addEventListener('change', () => { if (inp.files && inp.files[0]) handlePhoto(row.dataset.photo, inp.files[0], row); });
  });
  initGuide();
  if (PRACTICE) {
    $('practiceBar').classList.remove('hidden'); $('practiceTry').classList.add('hidden'); $('btnSettings').classList.add('hidden'); $('btnLog').classList.add('hidden');
    $('practiceExit').onclick = () => { location.href = location.pathname; };
    document.title = 'PRACTICE - REG 31 Assistant';
  }
  $('btnSettings').onclick = () => { $('settingsCard').classList.toggle('hidden'); $('logCard').classList.add('hidden'); };
  $('btnLog').onclick = () => { renderLog(); $('logCard').classList.toggle('hidden'); $('settingsCard').classList.add('hidden'); };
  $('saveSettings').onclick = saveSettingsUI;
  $('logCsv').onclick = logCsv; $('logBackup').onclick = logBackup; renderBackupMsg();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  $('logClear').onclick = () => { if ($('logClear').dataset.arm) { LS.del('vvt_reg31_log'); delete $('logClear').dataset.arm; $('logClear').textContent = 'Clear log'; renderLog(); } else { $('logClear').dataset.arm = '1'; $('logClear').textContent = 'Tap again to confirm'; setTimeout(() => { delete $('logClear').dataset.arm; $('logClear').textContent = 'Clear log'; }, 4000); } };
  const make = async (dnp) => {
    const S = collect();
    $('make_pdf').disabled = true;
    try {
      const out = await buildPdf(S, { dnp });
      const url = URL.createObjectURL(new Blob([out], { type: 'application/pdf' }));
      $('pdfLink').href = url;
      const dl = $('pdfDl'); dl.href = url; dl.download = (PRACTICE ? 'PRACTICE-' : '') + 'REG31-' + (S.vin || 'form') + '.pdf';
      $('pdfOut').classList.remove('hidden');
      logJob(S, dnp);
      window.__lastPdf = out;
    } catch (e) { alert('Could not build the PDF: ' + e.message); }
    refresh();
  };
  $('make_pdf').onclick = () => make(false);
  $('make_dnp').onclick = () => make(true);
  $('newJob').onclick = () => { LS.del('vvt_reg31_draft'); location.reload(); };
  if (!settings().name) $('settingsCard').classList.remove('hidden');
  refresh();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('DOMContentLoaded', init);
})();
