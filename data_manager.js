const DEFAULT_ACCOUNTS = [
    { key: 'dc', label: 'DC' },
    { key: 'irp', label: 'IRP' },
    { key: 'isa', label: 'ISA' },
    { key: 'pension', label: '연금저축' },
    { key: 'yuanta', label: '유안타' },
    { key: 'kiwoom', label: '키움' },
    { key: 'shinhan', label: '신한투자' }
];

const ACCOUNT_LIST = [];
const ACCOUNT_NAMES = {};

const loadCustomAccounts = () => {
    try {
        const list = JSON.parse(localStorage.getItem('customAccounts')) || [];
        return Array.isArray(list) ? list.filter(a => a && a.key && a.label) : [];
    } catch (e) {
        return [];
    }
};

const getAccounts = () => {
    const custom = loadCustomAccounts();
    const seen = new Set();
    const merged = [];
    [...DEFAULT_ACCOUNTS, ...custom].forEach(acc => {
        if (!seen.has(acc.key)) {
            seen.add(acc.key);
            merged.push({ key: acc.key, label: acc.label });
        }
    });
    return merged;
};

const syncAccountGlobals = () => {
    const all = getAccounts();
    ACCOUNT_LIST.length = 0;
    Object.keys(ACCOUNT_NAMES).forEach(k => delete ACCOUNT_NAMES[k]);
    all.forEach(acc => {
        ACCOUNT_LIST.push(acc.key);
        ACCOUNT_NAMES[acc.key] = acc.label;
    });
};
syncAccountGlobals();

const getAccountList = () => [...ACCOUNT_LIST];
const getAccountNames = () => ({ ...ACCOUNT_NAMES });

const addCustomAccount = (label, initialPrincipal = null) => {
    const trimmed = (label || '').trim();
    if (!trimmed) return null;

    const existing = getAccounts().find(
        a => a.label.toLowerCase() === trimmed.toLowerCase() || a.key.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
        if (initialPrincipal !== null && !isNaN(Number(initialPrincipal)) && Number(initialPrincipal) > 0) {
            try {
                const savedPrin = JSON.parse(localStorage.getItem('roiPrincipals')) || {};
                savedPrin[existing.key] = Number(initialPrincipal);
                localStorage.setItem('roiPrincipals', JSON.stringify(savedPrin));
            } catch (e) {}
        }
        return { account: existing, isNew: false };
    }

    const newAcc = {
        key: 'acc_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        label: trimmed
    };

    const custom = loadCustomAccounts();
    custom.push(newAcc);
    localStorage.setItem('customAccounts', JSON.stringify(custom));
    syncAccountGlobals();

    try {
        const savedPrin = JSON.parse(localStorage.getItem('roiPrincipals')) || {};
        savedPrin[newAcc.key] = (initialPrincipal !== null && !isNaN(Number(initialPrincipal)) && Number(initialPrincipal) >= 0)
            ? Number(initialPrincipal)
            : 0;
        localStorage.setItem('roiPrincipals', JSON.stringify(savedPrin));
    } catch (e) {}

    return { account: newAcc, isNew: true };
};

const getLocalDateStr = (date = new Date()) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const getLocalDateCompact = (date = new Date()) => {
    return getLocalDateStr(date).replace(/-/g, '');
};

(function seedEtfHoldings() {
    if (localStorage.getItem('etfSeeded2') === 'true') return;

    const etfHoldings = {
        '0105E0': { dc: { qty: 10500, amt: 114519960 } },
        '395160': { dc: { qty: 3000, amt: 69470500 } },
        '453850': { dc: { qty: 8000, amt: 63021125 } },
        '472870': { dc: { qty: 6200, amt: 54473820 }, irp: { qty: 400, amt: 3455900 } },
        '487240': { dc: { qty: 800, amt: 39268500 }, irp: { qty: 42, amt: 2165310 } },
        '484880': { dc: { qty: 1000, amt: 13595000 }, irp: { qty: 231, amt: 3677520 }, isa: { qty: 500, amt: 7816500 }, pension: { qty: 186, amt: 2973210 } },
        '434730': { dc: { qty: 300, amt: 22592500 } },
        '0162Z0': { dc: { qty: 1100, amt: 16200500 } },
        '284430': { dc: { qty: 750, amt: 14160000 }, irp: { qty: 30, amt: 596400 } },
        '490490': { dc: { qty: 1300, amt: 14174000 } },
        '0153K0': { irp: { qty: 32, amt: 694300 }, isa: { qty: 945, amt: 11250225 } },
        '0152E0': { dc: { qty: 1100, amt: 11523280 } },
        '261140': { isa: { qty: 300, amt: 9389275 } },
        '102970': { isa: { qty: 473, amt: 6541590 } },
        '292190': { dc: { qty: 20, amt: 788445 }, isa: { qty: 114, amt: 4407240 } },
        '0186S0': { dc: { qty: 500, amt: 4495470 } },
        '0131V0': { pension: { qty: 200, amt: 2610000 } },
        '489250': { dc: { qty: 148, amt: 1817505 }, pension: { qty: 43, amt: 508275 } },
        '368590': { dc: { qty: 68, amt: 1821480 } },
        '379780': { irp: { qty: 32, amt: 694300 } },
        '460660': { dc: { qty: 25, amt: 291095 } },
        '462010': { yuanta: { qty: 450, amt: 5007000 } },
        '0193T0': { isa: { qty: 500, amt: 18987500 } },
        '0193W0': { shinhan: { qty: 1500, amt: 43711667 } }
    };

    let etfM = {};
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch (e) {}

    for (const code in etfHoldings) {
        if (!etfM[code]) etfM[code] = {};
        for (const acc in etfHoldings[code]) {
            if (!etfM[code][acc] || !etfM[code][acc].qty) {
                etfM[code][acc] = { ...etfHoldings[code][acc] };
            }
        }
    }

    localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
    localStorage.setItem('etfSeeded2', 'true');
})();

(function seedStockHoldings() {
    if (localStorage.getItem('unifiedSeeded') === 'true') return;

    const initialStockHoldings = {
        '439090': { kiwoom: { qty: 150, amt: 3712500 } },
        '096770': { kiwoom: { qty: 15, amt: 3352500 } },
        '007070': { yuanta: { qty: 1124, amt: 35899285 } },
        '008770': { yuanta: { qty: 300, amt: 28828847 } },
        '005930': { isa: { qty: 60, amt: 19170000 }, shinhan: { qty: 565, amt: 149987811 } },
        '425420': { isa: { qty: 200, amt: 12850000 } },
        '011790': { shinhan: { qty: 100, amt: 13170000 } },
        '000660': { shinhan: { qty: 10, amt: 18722500 } },
        '034020': { shinhan: { qty: 100, amt: 11045000 } },
        '058470': { shinhan: { qty: 300, amt: 34860000 } },
        '010140': { shinhan: { qty: 600, amt: 17550000 } },
        '0008Z0': { shinhan: { qty: 1350, amt: 46203500 } },
        '316140': { shinhan: { qty: 1200, amt: 48145000 } },
        '278280': { shinhan: { qty: 400, amt: 26521300 } },
        '024720': { shinhan: { qty: 505, amt: 10030900 } },
        '014680': { shinhan: { qty: 200, amt: 57219587 } },
        '489790': { shinhan: { qty: 250, amt: 22375000 } }
    };

    let stockM = {};
    try { stockM = JSON.parse(localStorage.getItem('stockHoldingsMatrix')) || {}; } catch (e) {}

    delete stockM['030680'];
    delete stockM['012450'];

    for (const code in initialStockHoldings) {
        if (!stockM[code]) stockM[code] = {};
        for (const acc in initialStockHoldings[code]) {
            if (!stockM[code][acc] || !stockM[code][acc].qty) {
                stockM[code][acc] = { ...initialStockHoldings[code][acc] };
            }
        }
    }

    localStorage.setItem('stockHoldingsMatrix', JSON.stringify(stockM));
    localStorage.setItem('stockSeeded2', 'true');
    localStorage.setItem('unifiedSeeded', 'true');
})();

(function dedupHoldingsV1() {
    if (localStorage.getItem('dedupHoldingsV1') === 'true') return;

    let stockM = {};
    let etfM = {};
    try { stockM = JSON.parse(localStorage.getItem('stockHoldingsMatrix')) || {}; } catch (e) {}
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch (e) {}

    let changed = false;
    const isEtf = (code) => typeof etfDict !== 'undefined' && Boolean(etfDict[code]);
    const isStock = (code) => typeof stockDict !== 'undefined' && Boolean(stockDict[code]);

    ['030680', '012450'].forEach(oldCode => {
        if (stockM[oldCode]) { delete stockM[oldCode]; changed = true; }
        if (etfM[oldCode]) { delete etfM[oldCode]; changed = true; }
    });

    for (const code of Object.keys(etfM)) {
        if (isStock(code) && !isEtf(code)) {
            if (!stockM[code]) stockM[code] = {};
            for (const acc in etfM[code]) {
                if (!stockM[code][acc] || !Number(stockM[code][acc].qty)) {
                    stockM[code][acc] = etfM[code][acc];
                }
            }
            delete etfM[code];
            changed = true;
        }
    }

    for (const code of Object.keys(stockM)) {
        if (isEtf(code)) {
            if (!etfM[code]) etfM[code] = {};
            for (const acc in stockM[code]) {
                if (!etfM[code][acc] || !Number(etfM[code][acc].qty)) {
                    etfM[code][acc] = stockM[code][acc];
                }
            }
            delete stockM[code];
            changed = true;
        }
    }

    if (changed) {
        localStorage.setItem('stockHoldingsMatrix', JSON.stringify(stockM));
        localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
    }
    localStorage.setItem('dedupHoldingsV1', 'true');
})();

const getUnifiedDict = () => {
    const etf = (typeof etfDict !== 'undefined') ? etfDict : {};
    const stock = (typeof stockDict !== 'undefined') ? stockDict : {};
    let custom = {};
    try {
        custom = JSON.parse(localStorage.getItem('customEtfs')) || {};
    } catch (e) {}
    return { ...etf, ...stock, ...custom };
};

const unifiedDict = getUnifiedDict();

const syncUnifiedDict = () => {
    const latest = getUnifiedDict();
    Object.keys(unifiedDict).forEach(k => delete unifiedDict[k]);
    Object.assign(unifiedDict, latest);
    return unifiedDict;
};

const addCustomTicker = (code, name) => {
    const cleanCode = (code || '').trim().toUpperCase();
    const cleanName = (name || '').trim();
    if (!cleanCode || !cleanName) return null;

    let custom = {};
    try {
        custom = JSON.parse(localStorage.getItem('customEtfs')) || {};
    } catch (e) {}
    custom[cleanCode] = cleanName;
    localStorage.setItem('customEtfs', JSON.stringify(custom));
    syncUnifiedDict();
    return { code: cleanCode, name: cleanName };
};

const getRawCombinedMatrix = () => {
    let stockM = {};
    let etfM = {};
    try { stockM = JSON.parse(localStorage.getItem('stockHoldingsMatrix')) || {}; } catch (e) {}
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch (e) {}

    const combined = {};
    const mergeSource = (source) => {
        for (const code in source) {
            if (!combined[code]) combined[code] = {};
            for (const acc in source[code]) {
                const entry = source[code][acc];
                if (!entry) continue;
                if (!combined[code][acc]) {
                    combined[code][acc] = { ...entry };
                } else {
                    const prevQty = Number(combined[code][acc].qty) || 0;
                    const prevAmt = Number(combined[code][acc].amt) || 0;
                    const addQty = Number(entry.qty) || 0;
                    const addAmt = Number(entry.amt) || 0;
                    combined[code][acc] = {
                        qty: prevQty + addQty,
                        amt: prevAmt + addAmt
                    };
                }
            }
        }
    };

    mergeSource(stockM);
    mergeSource(etfM);
    return combined;
};

const getUnifiedMatrix = () => getRawCombinedMatrix();

const saveUnifiedMatrix = (data) => {
    const stockM = {};
    const etfM = {};
    for (const code in data) {
        if (typeof etfDict !== 'undefined' && etfDict[code]) {
            etfM[code] = data[code];
        } else if (typeof stockDict !== 'undefined' && stockDict[code]) {
            stockM[code] = data[code];
        } else {
            stockM[code] = data[code];
        }
    }
    localStorage.setItem('stockHoldingsMatrix', JSON.stringify(stockM));
    localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
};

// ==================== Trade Ledger & Moving-Average Engine ====================

const ensureBaseHoldingsInitialized = () => {
    const existingRaw = localStorage.getItem('baseHoldingsMatrix');
    if (existingRaw !== null) {
        try {
            return JSON.parse(existingRaw) || {};
        } catch (e) {}
    }
    const current = getRawCombinedMatrix();
    const base = {};
    for (const code in current) {
        base[code] = {};
        for (const acc in current[code]) {
            const q = Number(current[code][acc]?.qty) || 0;
            const a = Number(current[code][acc]?.amt) || 0;
            if (q > 0 || a > 0) {
                base[code][acc] = { qty: q, amt: a };
            }
        }
    }
    localStorage.setItem('baseHoldingsMatrix', JSON.stringify(base));
    return base;
};

ensureBaseHoldingsInitialized();

const getTradeHistory = () => {
    try {
        const list = JSON.parse(localStorage.getItem('tradeHistory')) || [];
        return Array.isArray(list) ? list : [];
    } catch (e) {
        return [];
    }
};

const sortTradesChronologically = (trades) => {
    return [...trades].sort((a, b) => {
        const dCmp = String(a.date || '').localeCompare(String(b.date || ''));
        if (dCmp !== 0) return dCmp;
        const cCmp = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
        if (cCmp !== 0) return cCmp;
        return String(a.id || '').localeCompare(String(b.id || ''));
    });
};

/**
 * Core replay function using moving-average cost basis.
 * Supports:
 * - targetDate ('YYYY-MM-DD' or null for all trades)
 * - ignoreTradeId (when previewing/editing a trade)
 * - strictValidation (returns { ok: false, error } if any SELL exceeds held quantity)
 * - per-slot manual overrides recorded from holdings.html
 */
const simulateTradeLedger = ({
    trades = null,
    targetDate = null,
    ignoreTradeId = null,
    strictValidation = false
} = {}) => {
    const base = ensureBaseHoldingsInitialized();
    const allTrades = sortTradesChronologically(trades !== null ? trades : getTradeHistory())
        .filter(t => t && t.id !== ignoreTradeId)
        .filter(t => !targetDate || String(t.date) <= String(targetDate));

    const matrix = {};
    const overrides = {};

    for (const code in base) {
        matrix[code] = {};
        for (const acc in base[code]) {
            const entry = base[code][acc] || {};
            const q = Number(entry.qty) || 0;
            const a = Number(entry.amt) || 0;
            matrix[code][acc] = {
                qty: q,
                amt: a,
                avgPrice: q > 0 && a > 0 ? Math.round(a / q) : (entry.avgPrice || '')
            };
            if (entry.override) {
                if (!overrides[code]) overrides[code] = {};
                overrides[code][acc] = { ...entry.override, applied: false };
            }
        }
    }

    const applyOverrideIfDue = (code, acc, nextTradeCreatedAt = Infinity) => {
        const ov = overrides[code]?.[acc];
        if (!ov || ov.applied) return;
        if (targetDate && ov.date && String(targetDate) < String(ov.date)) return;
        if (nextTradeCreatedAt > (Number(ov.afterCreatedAt) || 0)) {
            if (!matrix[code]) matrix[code] = {};
            const oq = Number(ov.qty) || 0;
            const oa = Number(ov.amt) || 0;
            matrix[code][acc] = {
                qty: oq,
                amt: oa,
                avgPrice: oq > 0 && oa > 0 ? (ov.avgPrice || Math.round(oa / oq)) : ''
            };
            ov.applied = true;
        }
    };

    const enrichedTrades = [];
    const realizedByCodeAcc = {};
    let totalRealizedPnl = 0;

    for (const t of allTrades) {
        const code = t.code;
        const acc = t.account;
        const createdAt = Number(t.createdAt) || 0;

        applyOverrideIfDue(code, acc, createdAt);

        if (!matrix[code]) matrix[code] = {};
        if (!matrix[code][acc]) matrix[code][acc] = { qty: 0, amt: 0, avgPrice: '' };

        const slot = matrix[code][acc];
        const prevQty = Number(slot.qty) || 0;
        const prevAmt = Number(slot.amt) || 0;
        const prevAvg = prevQty > 0 ? prevAmt / prevQty : 0;

        const qty = Number(t.qty) || 0;
        const price = Number(t.price) || 0;
        const tradeAmt = Math.round(qty * price);

        let realizedPnl = null;
        let realizedCost = 0;
        let realizedRate = null;

        if (t.type === 'BUY') {
            const nextQty = prevQty + qty;
            const nextAmt = prevAmt + tradeAmt;
            slot.qty = nextQty;
            slot.amt = nextAmt;
            slot.avgPrice = nextQty > 0 ? Math.round(nextAmt / nextQty) : '';
        } else if (t.type === 'SELL') {
            if (strictValidation && qty > prevQty) {
                const itemName = unifiedDict[code] || code;
                const accName = ACCOUNT_NAMES[acc] || acc;
                return {
                    ok: false,
                    error: `${t.date} [${accName} - ${itemName}] 보유수량(${prevQty.toLocaleString('ko-KR')}주)보다 많은 수량(${qty.toLocaleString('ko-KR')}주)을 매도할 수 없습니다.`
                };
            }
            const effectiveSellQty = Math.min(qty, prevQty);
            const costBasisRemoved = effectiveSellQty >= prevQty
                ? prevAmt
                : Math.round(prevAmt * (effectiveSellQty / prevQty));

            realizedCost = costBasisRemoved;
            realizedPnl = Math.round(effectiveSellQty * price) - costBasisRemoved;
            realizedRate = costBasisRemoved > 0 ? (realizedPnl / costBasisRemoved) * 100 : 0;

            const nextQty = Math.max(0, prevQty - effectiveSellQty);
            const nextAmt = nextQty === 0 ? 0 : Math.max(0, prevAmt - costBasisRemoved);
            slot.qty = nextQty;
            slot.amt = nextAmt;
            slot.avgPrice = nextQty > 0 ? Math.round(nextAmt / nextQty) : '';

            if (!realizedByCodeAcc[code]) realizedByCodeAcc[code] = {};
            if (!realizedByCodeAcc[code][acc]) {
                realizedByCodeAcc[code][acc] = { pnl: 0, cost: 0, proceeds: 0, sellQty: 0 };
            }
            realizedByCodeAcc[code][acc].pnl += realizedPnl;
            realizedByCodeAcc[code][acc].cost += costBasisRemoved;
            realizedByCodeAcc[code][acc].proceeds += Math.round(effectiveSellQty * price);
            realizedByCodeAcc[code][acc].sellQty += effectiveSellQty;
            totalRealizedPnl += realizedPnl;
        }

        const afterQty = Number(slot.qty) || 0;
        const afterAmt = Number(slot.amt) || 0;
        const afterAvg = afterQty > 0 ? Math.round(afterAmt / afterQty) : 0;

        enrichedTrades.push({
            ...t,
            qty,
            price,
            tradeAmt,
            prevQty,
            prevAvg,
            afterQty,
            afterAmt,
            afterAvg,
            realizedPnl,
            realizedCost,
            realizedRate
        });
    }

    // Apply any manual overrides created after all trades
    Object.keys(overrides).forEach(code => {
        Object.keys(overrides[code]).forEach(acc => {
            applyOverrideIfDue(code, acc, Infinity);
        });
    });

    // Clean empty slots for neatness
    const cleanMatrix = {};
    for (const code in matrix) {
        cleanMatrix[code] = {};
        for (const acc in matrix[code]) {
            const q = Number(matrix[code][acc]?.qty) || 0;
            const a = Number(matrix[code][acc]?.amt) || 0;
            if (q > 0 && a > 0) {
                cleanMatrix[code][acc] = {
                    qty: q,
                    amt: a,
                    avgPrice: matrix[code][acc].avgPrice || Math.round(a / q)
                };
            } else {
                cleanMatrix[code][acc] = { qty: '', amt: '', avgPrice: '' };
            }
        }
    }

    return {
        ok: true,
        matrix: cleanMatrix,
        enrichedTrades,
        realizedByCodeAcc,
        totalRealizedPnl
    };
};

const getHoldingsMatrixAsOfDate = (dateStr) => {
    const res = simulateTradeLedger({ targetDate: dateStr });
    return res.matrix;
};

const getRealizedPnlSummary = (accountFilter = 'all') => {
    const res = simulateTradeLedger();
    const byCode = {};
    let totalPnl = 0;
    let totalCost = 0;
    let totalProceeds = 0;

    for (const code in res.realizedByCodeAcc) {
        let codePnl = 0;
        let codeCost = 0;
        let codeProceeds = 0;
        let codeSellQty = 0;

        const accEntries = res.realizedByCodeAcc[code];
        for (const acc in accEntries) {
            if (accountFilter === 'all' || accountFilter === acc) {
                codePnl += accEntries[acc].pnl;
                codeCost += accEntries[acc].cost;
                codeProceeds += accEntries[acc].proceeds;
                codeSellQty += accEntries[acc].sellQty;
            }
        }

        if (codeSellQty > 0 || codePnl !== 0) {
            byCode[code] = {
                pnl: codePnl,
                cost: codeCost,
                proceeds: codeProceeds,
                sellQty: codeSellQty,
                rate: codeCost > 0 ? (codePnl / codeCost) * 100 : 0
            };
            totalPnl += codePnl;
            totalCost += codeCost;
            totalProceeds += codeProceeds;
        }
    }

    return {
        totalPnl,
        totalCost,
        totalProceeds,
        totalRate: totalCost > 0 ? (totalPnl / totalCost) * 100 : 0,
        byCode
    };
};

/**
 * Updates cached stockDailyPnlData for dates >= fromDate using date-aware holdings
 * while preserving all cached dates < fromDate untouched.
 */
const syncCachedDailyPnlFromDate = (fromDate) => {
    if (!fromDate) return;
    let stockP = {};
    try { stockP = JSON.parse(localStorage.getItem('stockDailyPnlData')) || {}; } catch (e) {}
    const allDates = Object.keys(stockP).sort();
    if (allDates.length === 0) return;

    // Extract unit price history already present in cached daily PnL
    const knownPricesByDate = {};
    allDates.forEach(d => {
        knownPricesByDate[d] = {};
        const items = stockP[d]?.items || {};
        for (const code in items) {
            if (Number(items[code].quantity) > 0 && Number(items[code].currentValue) > 0) {
                knownPricesByDate[d][code] = Number(items[code].currentValue) / Number(items[code].quantity);
            }
        }
    });

    const getKnownPriceWithFallback = (code, date) => {
        if (knownPricesByDate[date]?.[code]) return knownPricesByDate[date][code];
        for (let i = allDates.indexOf(date) - 1; i >= 0; i--) {
            const pd = allDates[i];
            if (knownPricesByDate[pd]?.[code]) return knownPricesByDate[pd][code];
        }
        return 0;
    };

    let modified = false;
    allDates.filter(d => d >= fromDate).forEach(date => {
        const dateMatrix = getHoldingsMatrixAsOfDate(date);
        const accounts = getAccountList();
        const items = {};
        let totalInvested = 0;
        let totalCurrentValue = 0;

        Object.keys(dateMatrix).forEach(code => {
            let qty = 0;
            let amt = 0;
            accounts.forEach(acc => {
                const slot = dateMatrix[code]?.[acc];
                if (slot && Number(slot.qty) > 0 && Number(slot.amt) > 0) {
                    qty += Number(slot.qty);
                    amt += Number(slot.amt);
                }
            });

            if (qty > 0 && amt > 0) {
                let price = getKnownPriceWithFallback(code, date);
                // If newly purchased ticker has no cached price yet, fallback to avg unit cost until updated
                if (!price) price = amt / qty;
                const currentValue = Math.round(price * qty);
                const pnl = currentValue - amt;
                totalInvested += amt;
                totalCurrentValue += currentValue;
                items[code] = {
                    amount: amt,
                    quantity: qty,
                    currentValue,
                    pnl,
                    pnlRate: (pnl / amt) * 100
                };
            }
        });

        stockP[date] = {
            totalInvested,
            totalCurrentValue,
            totalPnl: totalCurrentValue - totalInvested,
            items
        };
        modified = true;
    });

    if (modified) {
        localStorage.setItem('stockDailyPnlData', JSON.stringify(stockP));
    }
};

const recalculateHoldingsFromTrades = (affectedFromDate = null) => {
    const sim = simulateTradeLedger({ strictValidation: false });
    saveUnifiedMatrix(sim.matrix);
    if (affectedFromDate) {
        syncCachedDailyPnlFromDate(affectedFromDate);
    }
    return sim;
};

const saveTradeRecord = (tradeInput, editingId = null) => {
    const currentTrades = getTradeHistory();
    let candidateTrades;
    let earliestAffectedDate = tradeInput.date;

    if (editingId) {
        const prev = currentTrades.find(t => t.id === editingId);
        if (prev && prev.date < earliestAffectedDate) {
            earliestAffectedDate = prev.date;
        }
        candidateTrades = currentTrades.map(t => (t.id === editingId ? { ...t, ...tradeInput, id: editingId } : t));
    } else {
        const newTrade = {
            id: 'tr_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
            createdAt: Date.now(),
            ...tradeInput
        };
        candidateTrades = [...currentTrades, newTrade];
    }

    const validation = simulateTradeLedger({ trades: candidateTrades, strictValidation: true });
    if (!validation.ok) {
        return validation;
    }

    localStorage.setItem('tradeHistory', JSON.stringify(candidateTrades));
    saveUnifiedMatrix(validation.matrix);
    syncCachedDailyPnlFromDate(earliestAffectedDate);
    return { ok: true, simulation: validation };
};

const deleteTradeRecord = (tradeId) => {
    const currentTrades = getTradeHistory();
    const target = currentTrades.find(t => t.id === tradeId);
    if (!target) return { ok: false, error: '삭제할 거래 내역을 찾을 수 없습니다.' };

    const candidateTrades = currentTrades.filter(t => t.id !== tradeId);
    const validation = simulateTradeLedger({ trades: candidateTrades, strictValidation: true });
    if (!validation.ok) {
        return {
            ok: false,
            error: `이 거래를 삭제하면 이후 매도 거래의 보유수량이 부족해집니다.\n(${validation.error})`
        };
    }

    localStorage.setItem('tradeHistory', JSON.stringify(candidateTrades));
    saveUnifiedMatrix(validation.matrix);
    syncCachedDailyPnlFromDate(target.date);
    return { ok: true, simulation: validation };
};

/**
 * Bidirectional sync when user edits qty / avgPrice directly on holdings.html
 */
const applyManualHoldingEdit = (code, acc, qtyVal, avgVal) => {
    const base = ensureBaseHoldingsInitialized();
    if (!base[code]) base[code] = {};

    const cleanQty = (!isNaN(qtyVal) && qtyVal > 0) ? qtyVal : 0;
    const cleanAvg = (!isNaN(avgVal) && avgVal > 0) ? avgVal : 0;
    const cleanAmt = (cleanQty > 0 && cleanAvg > 0) ? Math.round(cleanQty * cleanAvg) : 0;

    const tradesForSlot = getTradeHistory().filter(t => t.code === code && t.account === acc);

    if (tradesForSlot.length === 0) {
        if (cleanQty > 0 && cleanAmt > 0) {
            base[code][acc] = { qty: cleanQty, amt: cleanAmt, avgPrice: cleanAvg };
        } else {
            delete base[code][acc];
        }
    } else {
        const maxCreatedAt = Math.max(...tradesForSlot.map(t => Number(t.createdAt) || 0), Date.now());
        if (!base[code][acc]) base[code][acc] = { qty: 0, amt: 0 };
        base[code][acc].override = {
            qty: cleanQty,
            amt: cleanAmt,
            avgPrice: cleanAvg,
            afterCreatedAt: maxCreatedAt,
            date: getLocalDateStr()
        };
    }

    localStorage.setItem('baseHoldingsMatrix', JSON.stringify(base));
    const sim = simulateTradeLedger({ strictValidation: false });
    saveUnifiedMatrix(sim.matrix);
    return sim.matrix;
};

const getUnifiedDailyPnl = () => {
    let stockP = {};
    let etfP = {};
    try { stockP = JSON.parse(localStorage.getItem('stockDailyPnlData')) || {}; } catch (e) {}
    try { etfP = JSON.parse(localStorage.getItem('dailyPnlData')) || {}; } catch (e) {}

    const allDates = new Set([...Object.keys(stockP), ...Object.keys(etfP)]);
    const unified = {};

    for (const date of allDates) {
        const s = stockP[date] || { items: {} };
        const e = etfP[date] || { items: {} };
        const mergedItems = { ...(e.items || {}), ...(s.items || {}) };

        let totalInvested = 0;
        let totalCurrentValue = 0;
        let totalPnl = 0;

        for (const code in mergedItems) {
            const item = mergedItems[code];
            totalInvested += (Number(item.amount) || 0);
            totalCurrentValue += (Number(item.currentValue) || 0);
            totalPnl += (Number(item.pnl) || 0);
        }

        unified[date] = {
            totalInvested,
            totalCurrentValue,
            totalPnl,
            items: mergedItems
        };
    }
    return unified;
};

if (getTradeHistory().length > 0) {
    saveUnifiedMatrix(simulateTradeLedger().matrix);
}
