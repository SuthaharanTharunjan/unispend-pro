/**
 * Core DOM Utilities, Safe Math Evaluator & High-Precision Currency Engine
 * @module src/js/core/utils.js
 */

import { CURRENCIES } from '../config/constants.js';
import { store } from '../state/store.js';
export const $ = id => document.getElementById(id);

export function escapeHTML(str) {
if (str === null || str === undefined) return '';
return String(str)
.replace(/&/g, '&amp;')
.replace(/</g, '&lt;')
.replace(/>/g, '&gt;')
.replace(/"/g, '&quot;')
.replace(/'/g, '&#39;');
}

export function getLocalISODate(d = new Date()) {
const year = d.getFullYear();
const month = String(d.getMonth() + 1).padStart(2, '0');
const day = String(d.getDate()).padStart(2, '0');
return `${year}-${month}-${day}`;
}

export function getCurrentYearMonth() {
return getLocalISODate().slice(0, 7);
}

export function daysAgoDate(days) {
const d = new Date();
d.setDate(d.getDate() - days);
return getLocalISODate(d);
}

export function evalMath(exprStr, allowZeroOrNegative = false) {
if (exprStr === null || exprStr === undefined) return NaN;
let norm = String(exprStr).trim();
norm = norm.replace(/(?:[$€£¥₹]|\b(?:rs\.?|lkr|usd|eur|gbp|cad|aud|sgd|jpy|inr|myr|rm))\s*(?=[(\d.])/gi, '');
norm = norm.replace(/\b(\d{1,3})(?:,(\d{3}))+(?:\.\d+)?\b/g, m => m.replace(/,/g, ''));
norm = norm.replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2').replace(/,/g, '');
if (/\d\s+\d/.test(norm)) return NaN;
const cleaned = norm.replace(/\s+/g, '')
.replace(/(\d)\(/g, '$1*(')
.replace(/\)(\d)/g, ')*$1')
.replace(/\)\(/g, ')*(');
if (!cleaned || !/^[0-9.+\-*/()]+$/.test(cleaned)) return NaN;
try {
const tokens = cleaned.match(/(\d+(?:\.\d+)?|\.\d+|[+\-*/()])/g);
if (!tokens || tokens.join('') !== cleaned) return NaN;
let pos = 0;
function parseExpression() {
let val = parseTerm();
while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
const op = tokens[pos++];
const right = parseTerm();
val = op === '+' ? val + right : val - right;
}
return val;
}
function parseTerm() {
let val = parseFactor();
while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
const op = tokens[pos++];
const right = parseFactor();
if (op === '/' && right === 0) return NaN;
val = op === '*' ? val * right : val / right;
}
return val;
}
function parseFactor() {
if (pos >= tokens.length) return NaN;
if (tokens[pos] === '+') { pos++; return parseFactor(); }
if (tokens[pos] === '-') { pos++; return -parseFactor(); }
if (tokens[pos] === '(') {
pos++;
const val = parseExpression();
if (tokens[pos] !== ')') return NaN;
pos++;
return val;
}
const tok = tokens[pos++];
if (tok === ')' || tok === '+' || tok === '-' || tok === '*' || tok === '/') return NaN;
return parseFloat(tok);
}
const result = parseExpression();
if (pos !== tokens.length || !isFinite(result)) return NaN;
return allowZeroOrNegative ? result : (result > 0 ? result : NaN);
} catch (e) {
return NaN;
}
}

export function toUSD(amountInActive, currCode = store.state.currency) {
const c = CURRENCIES[currCode] || CURRENCIES.USD;
const num = Number(amountInActive) || 0;
return Number((num / c.rate).toFixed(8));
}

export function fromUSD(baseUSD, currCode = store.state.currency) {
const c = CURRENCIES[currCode] || CURRENCIES.USD;
const num = Number(baseUSD) || 0;
const raw = num * c.rate;
const fixed = Number(raw.toFixed(c.decimals));
return Object.is(fixed, -0) ? 0 : fixed;
}

export function formatMoney(amountInActive, currCode = store.state.currency) {
const c = CURRENCIES[currCode] || CURRENCIES.USD;
const num = Number(amountInActive) || 0;
const cleanNum = Object.is(num, -0) ? 0 : num;
return c.symbol + cleanNum.toLocaleString('en-US', {
minimumFractionDigits: c.decimals,
maximumFractionDigits: c.decimals
});
}

export function safeStorageGet(key) {
try { return localStorage.getItem(key); } catch (e) { return null; }
}

let _lastOpTs = 0;

export function nextOpTs() {
_lastOpTs = Math.max(Date.now(), _lastOpTs + 1);
return _lastOpTs;
}

let _idSeq = 0;

export function makeId(prefix = 'ID') {
_idSeq = (_idSeq + 1) % 10000;
const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
return `${prefix}-${Date.now().toString(36).toUpperCase()}${_idSeq.toString(36).toUpperCase()}${rand}`;
}

export function copyTextSafe(text) {
const ta = document.createElement('textarea');
ta.value = text;
ta.style.position = 'fixed';
ta.style.opacity = '0';
document.body.appendChild(ta);
ta.select();
try { document.execCommand('copy'); } catch (e) {}
document.body.removeChild(ta);
}
