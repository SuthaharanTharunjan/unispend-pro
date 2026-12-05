/**
 * Constants, Currency Catalog & Default University Categories
 * @module src/js/config/constants.js
 */

export const STORAGE_KEY_UNIFIED = 'unispend_pro_state_v6';

export const STORAGE_KEY_SYNC = 'unispend_pro_sync_cfg_v5';

export const CURRENCIES = {
USD: { code: 'USD', symbol: '$', rate: 1, decimals: 2, name: 'US Dollar ($)', notes: [100, 50, 20, 10, 5, 1] },
EUR: { code: 'EUR', symbol: '€', rate: 0.92, decimals: 2, name: 'Euro (€)', notes: [100, 50, 20, 10, 5, 1] },
GBP: { code: 'GBP', symbol: '£', rate: 0.79, decimals: 2, name: 'British Pound (£)', notes: [50, 20, 10, 5, 2, 1] },
CAD: { code: 'CAD', symbol: 'C$', rate: 1.38, decimals: 2, name: 'Canadian Dollar (C$)', notes: [100, 50, 20, 10, 5, 1] },
AUD: { code: 'AUD', symbol: 'A$', rate: 1.52, decimals: 2, name: 'Australian Dollar (A$)', notes: [100, 50, 20, 10, 5, 1] },
SGD: { code: 'SGD', symbol: 'S$', rate: 1.34, decimals: 2, name: 'Singapore Dollar (S$)', notes: [100, 50, 10, 5, 2, 1] },
JPY: { code: 'JPY', symbol: '¥', rate: 154, decimals: 0, name: 'Japanese Yen (¥)', notes: [10000, 5000, 2000, 1000, 500, 100] },
INR: { code: 'INR', symbol: '₹', rate: 84, decimals: 0, name: 'Indian Rupee (₹)', notes: [500, 200, 100, 50, 20, 10] },
LKR: { code: 'LKR', symbol: 'Rs. ', rate: 300, decimals: 0, name: 'Sri Lankan Rupee (Rs.)', notes: [5000, 1000, 500, 100, 50, 20] },
MYR: { code: 'MYR', symbol: 'RM ', rate: 4.45, decimals: 2, name: 'Malaysian Ringgit (RM)', notes: [100, 50, 20, 10, 5, 1] }
};

export const DEFAULT_PRESETS = [
{ id: 'PRE-1', emoji: '🥗', label: 'Cafeteria Meal', category: 'Dining Out, Cafeteria & Coffee', baseUSD: 4.5, type: 'Essential', payment: 'Physical Wallet (Cash)', updatedAt: 1000 },
{ id: 'PRE-2', emoji: '☕', label: 'Iced Coffee', category: 'Dining Out, Cafeteria & Coffee', baseUSD: 2.5, type: 'Optional', payment: 'Physical Wallet (Cash)', updatedAt: 1000 },
{ id: 'PRE-3', emoji: '🚌', label: 'Bus / Metro Fare', category: 'Campus Transit & Rideshare', baseUSD: 1.5, type: 'Essential', payment: 'Physical Wallet (Cash)', updatedAt: 1000 },
{ id: 'PRE-4', emoji: '🚕', label: 'Shared Rideshare', category: 'Campus Transit & Rideshare', baseUSD: 4.0, type: 'Optional', payment: 'Bank / Debit / QR Pay', updatedAt: 1000 },
{ id: 'PRE-5', emoji: '🖨️', label: 'Print & Copy', category: 'Printing, Lab Manuals & Copies', baseUSD: 1.2, type: 'Essential', payment: 'Physical Wallet (Cash)', updatedAt: 1000 },
{ id: 'PRE-6', emoji: '🍕', label: 'Late-Night Takeout', category: 'Late-Night Delivery & Snacks', baseUSD: 8.0, type: 'Optional', payment: 'Bank / Debit / QR Pay', updatedAt: 1000 },
{ id: 'PRE-7', emoji: '🛒', label: 'Weekly Groceries', category: 'Groceries & Meal Plan', baseUSD: 18.0, type: 'Essential', payment: 'Bank / Debit / QR Pay', updatedAt: 1000 }
];

export const UNIVERSITY_CATEGORIES = [
{ id: 'Tuition & Academic Fees', icon: 'ph-graduation-cap', color: '#38bdf8', baseLimitUSD: 400, isFixed: true, tip: 'Check for university bursaries, merit scholarships, or interest-free semester installment plans.' },
{ id: 'Dorm / Housing & Rent', icon: 'ph-house-line', color: '#818cf8', baseLimitUSD: 180, isFixed: true, tip: 'Share off-campus apartments with roommates or apply for subsidized campus residence halls.' },
{ id: 'Groceries & Meal Plan', icon: 'ph-shopping-cart', color: '#34d399', baseLimitUSD: 95, isFixed: false, tip: 'Buy staples, grains, eggs, and produce in bulk with roommates to cut weekly grocery bills.' },
{ id: 'Dining Out, Cafeteria & Coffee', icon: 'ph-coffee', color: '#fb7185', baseLimitUSD: 50, isFixed: false, tip: 'Use the subsidized student cafeteria instead of external cafes and brew your own coffee in a travel mug.' },
{ id: 'Late-Night Delivery & Snacks', icon: 'ph-hamburger', color: '#f43f5e', baseLimitUSD: 30, isFixed: false, tip: 'Food delivery apps add 30%+ in service fees. Keep quick meals and healthy snacks stocked for study nights.' },
{ id: 'Textbooks & Course Materials', icon: 'ph-books', color: '#fbbf24', baseLimitUSD: 35, isFixed: false, tip: 'Borrow from the university library course reserve, buy used copies from seniors, or use digital editions.' },
{ id: 'Lab, Studio & Art Supplies', icon: 'ph-flask', color: '#a78bfa', baseLimitUSD: 25, isFixed: false, tip: 'Share hardware kits or buy lab coats, goggles, and drafting tools second-hand from graduating students.' },
{ id: 'Software, Cloud & Study Apps', icon: 'ph-code', color: '#60a5fa', baseLimitUSD: 15, isFixed: false, tip: 'Activate your free GitHub Student Developer Pack, Notion Education, and university .edu software licenses.' },
{ id: 'Campus Transit & Rideshare', icon: 'ph-bus', color: '#2dd4bf', baseLimitUSD: 35, isFixed: false, tip: 'Minimize solo rideshare trips; use discounted student bus/metro passes, campus shuttles, or carpool.' },
{ id: 'Mobile Data & High-Speed Wi-Fi', icon: 'ph-wifi-high', color: '#94a3b8', baseLimitUSD: 22, isFixed: false, tip: 'Use student mobile plans and download large lecture recordings while connected to campus Wi-Fi.' },
{ id: 'Entertainment, Outings & Social', icon: 'ph-confetti', color: '#e879f9', baseLimitUSD: 40, isFixed: false, tip: 'Set a weekend social budget and take advantage of free campus movie nights, sports, and student union events.' },
{ id: 'Student Clubs, Societies & Events', icon: 'ph-users-three', color: '#c084fc', baseLimitUSD: 18, isFixed: false, tip: 'Focus on 1-2 active student societies that build career and leadership skills rather than paying for every event.' },
{ id: 'Printing, Lab Manuals & Copies', icon: 'ph-printer', color: '#cbd5e1', baseLimitUSD: 12, isFixed: false, tip: 'Submit assignments digitally when possible and print double-sided (2 pages per sheet) using campus print credits.' },
{ id: 'Tech, Gadgets & Repairs', icon: 'ph-laptop', color: '#38bdf8', baseLimitUSD: 35, isFixed: false, tip: 'Use student educational discounts and warranty protection when purchasing adapters, drives, or electronics.' },
{ id: 'Health, Gym & Medical', icon: 'ph-heartbeat', color: '#4ade80', baseLimitUSD: 20, isFixed: false, tip: 'Use the campus health clinic and university recreation center instead of expensive commercial gym memberships.' },
{ id: 'Clothing, Apparel & Laundry', icon: 'ph-t-shirt', color: '#f472b6', baseLimitUSD: 25, isFixed: false, tip: 'Run full laundry loads, air-dry when possible, and use student discount codes for clothing.' },
{ id: 'Personal Care & Grooming', icon: 'ph-sparkle', color: '#fdba74', baseLimitUSD: 15, isFixed: false, tip: 'Track personal care essentials monthly and avoid impulse purchases.' },
{ id: 'Emergency & Miscellaneous', icon: 'ph-warning-octagon', color: '#f87171', baseLimitUSD: 25, isFixed: false, tip: 'Categorize every expense accurately so impulse spending does not hide in Miscellaneous.' }
];

export const LEGACY_CATEGORY_MAP = {
'Dorm / Boarding & Rent': 'Dorm / Housing & Rent',
'Dining Out, Canteen & Coffee': 'Dining Out, Cafeteria & Coffee',
'Campus Transport, Bus & Tuk': 'Campus Transit & Rideshare',
'Printing, Record Books & Photocopies': 'Printing, Lab Manuals & Copies'
};

export function normalizeCategoryName(catName) {
if (!catName) return 'Emergency & Miscellaneous';
if (LEGACY_CATEGORY_MAP[catName]) return LEGACY_CATEGORY_MAP[catName];
const found = UNIVERSITY_CATEGORIES.find(c => c.id.toLowerCase() === String(catName).toLowerCase());
return found ? found.id : 'Emergency & Miscellaneous';
}

export function normalizeExpenseType(typeStr) {
const t = String(typeStr || '').trim().toLowerCase();
if (t === 'essential' || t === 'need') return 'Essential';
if (t === 'recurring' || t === 'sub' || t === 'subscription') return 'Recurring';
if (t === 'optional' || t === 'want') return 'Optional';
return 'Optional';
}
