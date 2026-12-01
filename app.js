const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));
const grid = document.getElementById('etfGrid');
const timeframeSelect = document.getElementById('timeframeSelect');

const globalEtfData = {};
const chartInstances = {};

const fetchNaverFinance = (code) => {
    return new Promise((resolve) => {
        const callbackName = 'jsonp_' + code + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
        const script = document.createElement('script');
        let settled = false;

        const cleanup = () => {
            if (window[callbackName]) delete window[callbackName];
            if (script.parentNode) script.parentNode.removeChild(script);
        };

        const finish = (val) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            cleanup();
            resolve(val);
        };

        const timeout = setTimeout(() => finish(null), 5000);

        window[callbackName] = (data) => finish(data);
        const endTime = typeof getLocalDateCompact === 'function'
            ? getLocalDateCompact()
            : new Date().toISOString().slice(0, 10).replace(/-/g, '');
        script.src = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=20250101&endTime=${endTime}&timeframe=day&_callback=${callbackName}`;
        script.onerror = () => finish(null);
        document.body.appendChild(script);
    });
};

const runInBatches = async (items, batchSize, worker) => {
    for (let i = 0; i < items.length; i += batchSize) {
        await Promise.all(items.slice(i, i + batchSize).map(worker));
    }
};

const getFilteredData = (dates, prices, timeframe) => {
    if (timeframe === 'all' || dates.length === 0) return { dates, prices };

    const latestDateStr = dates[dates.length - 1];
    if (!latestDateStr) return { dates, prices };

    const latestDate = new Date(
        Number(latestDateStr.substring(0, 4)),
        Number(latestDateStr.substring(4, 6)) - 1,
        Number(latestDateStr.substring(6, 8))
    );
    const cutoffDate = new Date(latestDate);

    if (timeframe === '3m') {
        cutoffDate.setMonth(cutoffDate.getMonth() - 3);
    } else if (timeframe === '1m') {
        cutoffDate.setMonth(cutoffDate.getMonth() - 1);
    } else if (timeframe === '1w') {
        cutoffDate.setDate(cutoffDate.getDate() - 7);
    }

    const cutoffStr = typeof getLocalDateCompact === 'function'
        ? getLocalDateCompact(cutoffDate)
        : cutoffDate.toISOString().slice(0, 10).replace(/-/g, '');

    const filteredDates = [];
    const filteredPrices = [];

    for (let i = 0; i < dates.length; i++) {
        if (dates[i] >= cutoffStr) {
            filteredDates.push(dates[i]);
            filteredPrices.push(prices[i]);
        }
    }

    return { dates: filteredDates, prices: filteredPrices };
};

const updateCard = (code) => {
    const raw = globalEtfData[code];
    if (!raw) return;

    let matrix = {};
    try {
        matrix = getUnifiedMatrix() || {};
    } catch (e) {}

    let avgPrice = null;
    const d = matrix[code];
    if (d) {
        let totalQty = 0;
        let totalAmt = 0;
        ACCOUNT_LIST.forEach(acc => {
            if (d[acc] && Number(d[acc].qty) > 0 && Number(d[acc].amt) > 0) {
                totalQty += Number(d[acc].qty);
                totalAmt += Number(d[acc].amt);
            }
        });
        if (totalQty > 0) {
            avgPrice = totalAmt / totalQty;
        }
    }

    const { dates, prices } = getFilteredData(raw.dates, raw.prices, timeframeSelect ? timeframeSelect.value : 'all');
    const currentPrice = raw.prices[raw.prices.length - 1] || 0;

    let startPrice = avgPrice ? avgPrice : (prices.length > 0 ? prices[0] : currentPrice);
    if (!avgPrice && timeframeSelect && timeframeSelect.value === 'all' && raw.prices.length > 1) {
        startPrice = raw.prices[raw.prices.length - 2];
    }

    const diff = currentPrice - startPrice;
    const diffPct = startPrice > 0 ? (diff / startPrice) * 100 : 0;
    const isUp = diff >= 0;

    const changeClass = isUp ? 'change-up' : 'change-down';
    const signStr = isUp ? '+' : '';

    const changeDiv = document.getElementById(`change_${code}`);
    if (changeDiv) {
        changeDiv.className = `etf-change ${currentPrice > 0 ? changeClass : ''}`;
        changeDiv.innerHTML = currentPrice > 0
            ? `<i class="fa-solid ${isUp ? 'fa-caret-up' : 'fa-caret-down'}"></i> ${signStr}${formatCurrency(Math.round(Math.abs(diff)))}원(${signStr}${Math.round(diffPct)}%)`
            : '-';
    }

    if (chartInstances[code]) {
        chartInstances[code].destroy();
        delete chartInstances[code];
    }

    const canvas = document.getElementById(`chart_${code}`);
    if (prices.length > 0 && canvas) {
        const ctx = canvas.getContext('2d');
        const color = isUp ? '#10b981' : '#ef4444';
        const fillColor = isUp ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)';

        chartInstances[code] = new Chart(ctx, {
            type: 'line',
            data: {
                labels: dates,
                datasets: [
                    {
                        label: '현재가',
                        data: prices,
                        borderColor: color,
                        borderWidth: 2,
                        pointRadius: 0,
                        tension: 0.1,
                        fill: true,
                        backgroundColor: fillColor
                    },
                    ...(avgPrice ? [{
                        label: '평균매입단가',
                        data: prices.map(() => avgPrice),
                        borderColor: '#f59e0b',
                        borderWidth: 1.5,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        fill: false
                    }] : [])
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        enabled: true,
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            title: (context) => {
                                const idx = context[0].dataIndex;
                                const dateStr = dates[idx];
                                return `${unifiedDict[code]} (${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)})`;
                            },
                            label: (context) => {
                                return `${context.dataset.label}: ${formatCurrency(context.parsed.y)}원`;
                            }
                        }
                    }
                },
                scales: { x: { display: false }, y: { display: false } },
                interaction: { mode: 'index', intersect: false }
            }
        });
    }
};

const populateDatalist = (extraList = []) => {
    const datalist = document.getElementById('etfDatalist');
    if (!datalist) return;
    datalist.innerHTML = '';

    const seen = new Set();
    Object.keys(unifiedDict).forEach(code => {
        seen.add(code);
        const option = document.createElement('option');
        option.value = `${unifiedDict[code]} (${code})`;
        datalist.appendChild(option);
    });

    extraList.forEach(item => {
        if (!seen.has(item.itemcode)) {
            seen.add(item.itemcode);
            const option = document.createElement('option');
            option.value = `${item.itemname} (${item.itemcode})`;
            datalist.appendChild(option);
        }
    });
};

const initDashboard = async () => {
    let matrix = {};
    try {
        matrix = getUnifiedMatrix() || {};
    } catch (e) {}

    // Destroy existing charts before rebuilding DOM
    Object.keys(chartInstances).forEach(code => {
        if (chartInstances[code]) {
            chartInstances[code].destroy();
            delete chartInstances[code];
        }
    });

    const getCodeTotal = (code) => {
        const d = matrix[code];
        if (!d) return 0;
        let amt = 0;
        ACCOUNT_LIST.forEach(acc => {
            if (d[acc] && Number(d[acc].amt) > 0) {
                amt += Number(d[acc].amt);
            }
        });
        return amt;
    };

    const codes = Object.keys(unifiedDict).sort((a, b) => getCodeTotal(b) - getCodeTotal(a));
    grid.innerHTML = '';

    for (const code of codes) {
        const card = document.createElement('div');
        card.className = 'etf-card';
        card.innerHTML = `
            <div class="etf-header">
                <div>
                    <div class="etf-title">${unifiedDict[code]}</div>
                    <div class="etf-code">${code}</div>
                </div>
            </div>
            <div class="etf-price-area">
                <div class="etf-price" id="price_${code}"><span style="font-size:14px;color:var(--text-muted)">로딩 중..</span></div>
                <div class="etf-change" id="change_${code}">-</div>
            </div>
            <div class="etf-chart-container" style="cursor: pointer;" onclick="window.open('https://finance.naver.com/item/main.naver?code=${code}', '_blank')" title="클릭시 네이버 파이낸스로 이동">
                <canvas id="chart_${code}"></canvas>
            </div>
        `;
        grid.appendChild(card);
    }

    // Fetch price history in concurrent batches
    await runInBatches(codes, 6, async (code) => {
        const data = await fetchNaverFinance(code);
        const priceEl = document.getElementById(`price_${code}`);
        if (data && data.length > 1) {
            const dates = data.slice(1).map(row => row[0]);
            const prices = data.slice(1).map(row => parseInt(row[4], 10));
            globalEtfData[code] = { dates, prices };

            const currentPrice = prices[prices.length - 1];
            if (priceEl) priceEl.innerHTML = formatCurrency(currentPrice) + '원';

            updateCard(code);
        } else if (priceEl) {
            priceEl.innerHTML = '<span style="font-size:14px;color:var(--text-muted)">데이터 로드 실패</span>';
        }
    });

    // Compute total returns summary
    let totalInvested = 0;
    let totalCurrent = 0;

    for (const code of codes) {
        let qty = 0;
        let inv = 0;
        const m = matrix[code];
        if (m) {
            ACCOUNT_LIST.forEach(acc => {
                if (m[acc]) {
                    qty += (parseInt(m[acc].qty, 10) || 0);
                    inv += (parseFloat(m[acc].amt) || 0);
                }
            });
        }

        if (qty === 0 && inv === 0) {
            try {
                const oldHoldings = JSON.parse(localStorage.getItem('etfHoldings')) || [];
                const oldH = oldHoldings.find(h => h.code === code);
                if (oldH) {
                    qty = parseInt(oldH.quantity, 10) || 0;
                    inv = parseFloat(oldH.amount) || 0;
                }
            } catch (e) {}
        }

        if (qty > 0 && inv > 0 && globalEtfData[code]) {
            totalInvested += inv;
            const currentPrice = globalEtfData[code].prices[globalEtfData[code].prices.length - 1];
            totalCurrent += qty * currentPrice;
        }
    }

    const summaryContainer = document.getElementById('totalReturnsSummary');
    if (summaryContainer && totalInvested > 0) {
        summaryContainer.style.display = 'block';

        const totalPnl = totalCurrent - totalInvested;
        const totalPct = (totalPnl / totalInvested) * 100;

        document.getElementById('summaryTotalCurrent').innerHTML = formatCurrency(totalCurrent) + '원';
        document.getElementById('summaryTotalInvested').innerHTML = formatCurrency(totalInvested) + '원';

        const signStr = totalPnl > 0 ? '+' : '';
        const colorClass = totalPnl > 0 ? 'change-up' : (totalPnl < 0 ? 'change-down' : '');

        const pnlEl = document.getElementById('summaryTotalPnl');
        pnlEl.className = colorClass;
        pnlEl.innerHTML = `${signStr}${formatCurrency(totalPnl)}원 (${signStr}${Math.round(totalPct)}%)`;
    }
};

if (timeframeSelect) {
    timeframeSelect.addEventListener('change', () => {
        Object.keys(globalEtfData).forEach(code => {
            updateCard(code);
        });
    });
}

// Populate datalist from current dictionary, optionally load etf_list.json if present
let fullEtfList = [];
populateDatalist();
fetch('etf_list.json')
    .then(res => (res.ok ? res.json() : []))
    .then(data => {
        if (Array.isArray(data) && data.length > 0) {
            fullEtfList = data;
            populateDatalist(fullEtfList);
        }
    })
    .catch(() => {});

const addEtfBtn = document.getElementById('addEtfBtn');
const etfSearchInput = document.getElementById('etfSearchInput');

if (addEtfBtn && etfSearchInput) {
    addEtfBtn.addEventListener('click', async () => {
        const val = etfSearchInput.value.trim();
        if (!val) return;

        let code = '';
        let parsedName = '';

        const match = val.match(/^(.+?)\s*\(([A-Za-z0-9]{6})\)$/);
        if (match) {
            parsedName = match[1].trim();
            code = match[2].toUpperCase();
        } else if (/^[A-Za-z0-9]{6}$/.test(val)) {
            code = val.toUpperCase();
        } else {
            const foundInList = fullEtfList.find(e => e.itemcode === val || e.itemname === val);
            if (foundInList) {
                code = foundInList.itemcode;
                parsedName = foundInList.itemname;
            } else {
                const foundCode = Object.keys(unifiedDict).find(k => unifiedDict[k] === val);
                if (foundCode) {
                    code = foundCode;
                    parsedName = unifiedDict[foundCode];
                }
            }
        }

        if (!code) {
            alert('종목을 찾을 수 없습니다. "종목명 (6자리코드)" 또는 6자리 종목코드로 입력해 주세요.');
            return;
        }

        const accountSel = document.getElementById('etfAccountSelect');
        const qtyInp = document.getElementById('etfQtyInput');
        const avgPriceInp = document.getElementById('etfAvgPriceInput');
        const acc = accountSel ? accountSel.value : '';
        const qty = qtyInp ? parseInt(qtyInp.value, 10) : NaN;
        const avgPrice = avgPriceInp ? parseFloat(avgPriceInp.value) : NaN;
        const hasHoldingInput = acc && !isNaN(qty) && qty > 0 && !isNaN(avgPrice) && avgPrice > 0;

        const isNewTicker = !unifiedDict[code];

        if (!isNewTicker && !hasHoldingInput) {
            alert('이미 등록된 종목입니다. 보유 수량과 평균매입가를 입력하면 해당 계좌에 반영할 수 있습니다.');
            return;
        }

        let itemName = unifiedDict[code] || parsedName;
        if (isNewTicker) {
            const foundInList = fullEtfList.find(e => e.itemcode === code);
            if (foundInList) {
                itemName = foundInList.itemname;
            } else {
                // Verify ticker exists on Naver Finance
                const probe = await fetchNaverFinance(code);
                if (!probe || probe.length <= 1) {
                    alert(`종목코드(${code})의 시세 데이터를 찾을 수 없습니다. 코드를 다시 확인해 주세요.`);
                    return;
                }
                if (!itemName) {
                    const inputName = prompt(`종목코드 ${code}의 표시할 종목명을 입력해 주세요:`, code);
                    if (inputName === null) return;
                    itemName = inputName.trim() || code;
                }
            }

            const customEtfs = JSON.parse(localStorage.getItem('customEtfs') || '{}');
            customEtfs[code] = itemName;
            localStorage.setItem('customEtfs', JSON.stringify(customEtfs));
            unifiedDict[code] = itemName;
            populateDatalist(fullEtfList);
        }

        if (hasHoldingInput) {
            if (typeof applyManualHoldingEdit === 'function') {
                applyManualHoldingEdit(code, acc, qty, avgPrice);
            } else {
                const matrix = getUnifiedMatrix() || {};
                if (!matrix[code]) matrix[code] = {};
                const amt = Math.round(qty * avgPrice);
                matrix[code][acc] = { qty, avgPrice, amt };
                saveUnifiedMatrix(matrix);
            }
        }

        alert(isNewTicker ? `${itemName} 종목이 추가되었습니다!` : `${itemName} (${ACCOUNT_NAMES[acc] || acc}) 보유현황이 업데이트되었습니다!`);
        etfSearchInput.value = '';
        if (qtyInp) qtyInp.value = '';
        if (avgPriceInp) avgPriceInp.value = '';
        populateAccountSelect();
        initDashboard();
    });
}

const populateAccountSelect = () => {
    const sel = document.getElementById('etfAccountSelect');
    if (!sel || typeof getAccounts !== 'function') return;
    const prev = sel.value || 'shinhan';
    const accounts = getAccounts();
    sel.innerHTML = accounts.map(a => `<option value="${a.key}">${a.label}</option>`).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
};

populateAccountSelect();
initDashboard();
