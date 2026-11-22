const ACCOUNT_LIST = ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];
const ACCOUNT_NAMES = {
    dc: 'DC',
    irp: 'IRP',
    isa: 'ISA',
    pension: '연금저축',
    yuanta: '유안타',
    kiwoom: '키움',
    shinhan: '신한투자'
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

    // Clean up old incorrect stock codes if present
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

// One-time safe deduplication for browsers affected by earlier double-seeding (e.g. 0008Z0, 489790)
(function dedupHoldingsV1() {
    if (localStorage.getItem('dedupHoldingsV1') === 'true') return;

    let stockM = {};
    let etfM = {};
    try { stockM = JSON.parse(localStorage.getItem('stockHoldingsMatrix')) || {}; } catch (e) {}
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch (e) {}

    let changed = false;
    const isEtf = (code) => typeof etfDict !== 'undefined' && Boolean(etfDict[code]);
    const isStock = (code) => typeof stockDict !== 'undefined' && Boolean(stockDict[code]);

    // Remove legacy incorrect codes
    ['030680', '012450'].forEach(oldCode => {
        if (stockM[oldCode]) { delete stockM[oldCode]; changed = true; }
        if (etfM[oldCode]) { delete etfM[oldCode]; changed = true; }
    });

    // Move stockDict items from holdingsMatrix -> stockHoldingsMatrix without doubling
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

    // Move etfDict items from stockHoldingsMatrix -> holdingsMatrix without doubling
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

const getUnifiedMatrix = () => {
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
