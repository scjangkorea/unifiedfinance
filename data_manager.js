
(function seedStockHoldingsV2() {
    if (localStorage.getItem('stockSeeded2') === 'true') return;
    
    const missingStocks = {
        '0008Z0': { shinhan: { qty: 1350, amt: 46203500 } }, // 에스엔시스
        '489790': { shinhan: { qty: 250, amt: 22375000 } }   // 한화비전
    };
    
    let stockM = {};
    try { stockM = JSON.parse(localStorage.getItem('stockHoldingsMatrix')) || {}; } catch(e){}
    
    for (const code in missingStocks) {
        if (!stockM[code]) stockM[code] = {};
        for (const acc in missingStocks[code]) {
            if (!stockM[code][acc] || !stockM[code][acc].qty) {
                stockM[code][acc] = missingStocks[code][acc];
            }
        }
    }
    
    localStorage.setItem('stockHoldingsMatrix', JSON.stringify(stockM));
    
    // Also clean up old incorrect codes if they exist
    if (stockM['030680']) {
        delete stockM['030680'];
        localStorage.setItem('stockHoldingsMatrix', JSON.stringify(stockM));
    }
    if (stockM['012450']) {
        delete stockM['012450'];
        localStorage.setItem('stockHoldingsMatrix', JSON.stringify(stockM));
    }
    
    let etfM = {};
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch(e){}
    if (etfM['030680']) { delete etfM['030680']; localStorage.setItem('holdingsMatrix', JSON.stringify(etfM)); }
    if (etfM['012450']) { delete etfM['012450']; localStorage.setItem('holdingsMatrix', JSON.stringify(etfM)); }

    localStorage.setItem('stockSeeded2', 'true');
    console.log('Seeded missing stocks v2!');
})();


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
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch(e){}
    
    for (const code in etfHoldings) {
        if (!etfM[code]) etfM[code] = {};
        for (const acc in etfHoldings[code]) {
            // Only overwrite if it doesn't exist or is 0, to not overwrite user edits
            if (!etfM[code][acc] || !etfM[code][acc].qty) {
                etfM[code][acc] = etfHoldings[code][acc];
            }
        }
    }
    
    localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
    localStorage.setItem('etfSeeded2', 'true');
    console.log('Seeded ETF holdings v2!');
})();


(function seedUserHoldings() {
    if (localStorage.getItem('unifiedSeeded') === 'true') return;
    
    const initialHoldings = {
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
    
    let etfM = {};
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch(e){}
    
    // Migration for SNS stock code change
    if (etfM['030680']) {
        if (!etfM['0008Z0']) etfM['0008Z0'] = {};
        for (const acc in etfM['030680']) {
            etfM['0008Z0'][acc] = etfM['030680'][acc];
        }
        delete etfM['030680'];
        localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
    }

    // Migration for Hanwha Vision stock code change
    if (etfM['012450']) {
        if (!etfM['489790']) etfM['489790'] = {};
        for (const acc in etfM['012450']) {
            etfM['489790'][acc] = etfM['012450'][acc];
        }
        delete etfM['012450'];
        localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
    }

    for (const code in initialHoldings) {
        if (!etfM[code]) etfM[code] = {};
        for (const acc in initialHoldings[code]) {
            etfM[code][acc] = initialHoldings[code][acc];
        }
    }
    
    localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
    localStorage.setItem('unifiedSeeded', 'true');
    console.log('Seeded unified user holdings!');
})();

const getUnifiedDict = () => {
    let etf = (typeof etfDict !== "undefined") ? etfDict : {};
    let stock = (typeof stockDict !== "undefined") ? stockDict : {};
    return { ...etf, ...stock };
};
const unifiedDict = getUnifiedDict();

const getUnifiedMatrix = () => {
    let stockM = {};
    let etfM = {};
    try { stockM = JSON.parse(localStorage.getItem('stockHoldingsMatrix')) || {}; } catch(e){}
    try { etfM = JSON.parse(localStorage.getItem('holdingsMatrix')) || {}; } catch(e){}
    
    const combined = { ...stockM };
    for (const code in etfM) {
        if (!combined[code]) {
            combined[code] = etfM[code];
        } else {
            // merge accounts
            for (const acc in etfM[code]) {
                if (!combined[code][acc]) {
                    combined[code][acc] = etfM[code][acc];
                } else {
                    combined[code][acc].qty = (combined[code][acc].qty || 0) + (etfM[code][acc].qty || 0);
                    combined[code][acc].amt = (combined[code][acc].amt || 0) + (etfM[code][acc].amt || 0);
                }
            }
        }
    }
    return combined;
};

const getUnifiedDailyPnl = () => {
    let stockP = {};
    let etfP = {};
    try { stockP = JSON.parse(localStorage.getItem('stockDailyPnlData')) || {}; } catch(e){}
    try { etfP = JSON.parse(localStorage.getItem('dailyPnlData')) || {}; } catch(e){}
    
    const allDates = new Set([...Object.keys(stockP), ...Object.keys(etfP)]);
    const unified = {};
    
    for (const date of allDates) {
        const s = stockP[date] || { items: {} };
        const e = etfP[date] || { items: {} };
        const mergedItems = { ...e.items, ...s.items };
        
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
