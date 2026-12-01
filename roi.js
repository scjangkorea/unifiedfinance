const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

const defaultPrincipals = {
    shinhan: 303369242,
    isa: 60000000,
    dc: 428119380,
    irp: 9000000,
    pension: 6000000,
    kiwoom: 7065000,
    yuanta: 69735132
};

const getRoiAccountNames = () => {
    if (typeof getAccountNames === 'function') return getAccountNames();
    return {
        shinhan: '신한투자',
        isa: 'ISA',
        dc: 'DC',
        irp: 'IRP',
        pension: '연금저축',
        kiwoom: '키움',
        yuanta: '유안타'
    };
};

let chartInstance = null;
const livePriceCache = {};

const fetchNaverLatestPrice = (code) => {
    if (livePriceCache[code] !== undefined) {
        return Promise.resolve(livePriceCache[code]);
    }
    return new Promise((resolve) => {
        const callbackName = 'jsonp_roi_' + code + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
        const script = document.createElement('script');
        let settled = false;

        const finish = (val) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            if (window[callbackName]) delete window[callbackName];
            if (script.parentNode) script.parentNode.removeChild(script);
            if (val) livePriceCache[code] = val;
            resolve(val || 0);
        };

        const timeout = setTimeout(() => finish(0), 5000);

        window[callbackName] = (data) => {
            if (data && data.length > 1) {
                finish(parseInt(data[data.length - 1][4], 10));
            } else {
                finish(0);
            }
        };

        const now = new Date();
        const weekAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
        const startTime = typeof getLocalDateCompact === 'function'
            ? getLocalDateCompact(weekAgo)
            : weekAgo.toISOString().slice(0, 10).replace(/-/g, '');
        const endTime = typeof getLocalDateCompact === 'function'
            ? getLocalDateCompact(now)
            : now.toISOString().slice(0, 10).replace(/-/g, '');

        script.src = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${startTime}&endTime=${endTime}&timeframe=day&_callback=${callbackName}`;
        script.onerror = () => finish(0);
        document.body.appendChild(script);
    });
};

const getPrincipals = () => {
    const names = getRoiAccountNames();
    const base = {};
    Object.keys(names).forEach(acc => {
        base[acc] = defaultPrincipals[acc] !== undefined ? defaultPrincipals[acc] : 0;
    });
    try {
        const saved = JSON.parse(localStorage.getItem('roiPrincipals'));
        if (saved) return { ...base, ...saved };
    } catch (e) {}
    return base;
};

const savePrincipals = (data) => {
    localStorage.setItem('roiPrincipals', JSON.stringify(data));
};

const calculateAccountCurrentValues = async () => {
    const matrix = getUnifiedMatrix();
    const dailyPnlData = getUnifiedDailyPnl();

    const dates = Object.keys(dailyPnlData).sort();
    const latestDate = dates.length > 0 ? dates[dates.length - 1] : null;

    const currentPrices = {};
    if (latestDate) {
        const latestItems = dailyPnlData[latestDate].items || {};
        for (const code in latestItems) {
            if (latestItems[code].quantity > 0) {
                currentPrices[code] = latestItems[code].currentValue / latestItems[code].quantity;
            }
        }
    }

    // Fallback: fetch live price from Naver Finance for held tickers missing from dailyPnlData
    const missingCodes = [];
    for (const code in matrix) {
        let hasQty = false;
        for (const acc in matrix[code]) {
            if (Number(matrix[code][acc].qty) > 0) {
                hasQty = true;
                break;
            }
        }
        if (hasQty && !currentPrices[code]) {
            missingCodes.push(code);
        }
    }

    if (missingCodes.length > 0) {
        for (let i = 0; i < missingCodes.length; i += 6) {
            const batch = missingCodes.slice(i, i + 6);
            await Promise.all(batch.map(async (code) => {
                const price = await fetchNaverLatestPrice(code);
                if (price > 0) currentPrices[code] = price;
            }));
        }
    }

    const accountNames = getRoiAccountNames();
    const accountValues = {};
    for (const acc in accountNames) {
        accountValues[acc] = 0;
    }

    for (const code in matrix) {
        const price = currentPrices[code] || 0;
        for (const acc in matrix[code]) {
            if (accountValues[acc] !== undefined) {
                const qty = Number(matrix[code][acc].qty) || 0;
                accountValues[acc] += qty * price;
            }
        }
    }

    return accountValues;
};

const renderRoiData = async () => {
    const accountNames = getRoiAccountNames();
    const principals = getPrincipals();
    const currentValues = await calculateAccountCurrentValues();

    let totalPrincipal = 0;
    let totalCurrentValue = 0;

    const tbody = document.getElementById('roiTableBody');
    tbody.innerHTML = '';

    const orderedAccounts = Object.keys(principals).sort((a, b) => (Number(principals[b]) || 0) - (Number(principals[a]) || 0));

    orderedAccounts.forEach(acc => {
        const p = Number(principals[acc]) || 0;
        const c = currentValues[acc] || 0;
        const pnl = c - p;
        const roi = p > 0 ? (pnl / p) * 100 : 0;

        totalPrincipal += p;
        totalCurrentValue += c;

        const colorClass = pnl > 0 ? 'change-up' : (pnl < 0 ? 'change-down' : '');
        const sign = pnl > 0 ? '+' : '';

        const tr = document.createElement('tr');
        tr.className = 'account-row';
        tr.innerHTML = `
            <td>${accountNames[acc]}</td>
            <td>${formatCurrency(p)}원</td>
            <td>${formatCurrency(c)}원</td>
            <td class="${colorClass}">${sign}${formatCurrency(pnl)}원</td>
            <td class="${colorClass}">${sign}${roi.toFixed(2)}%</td>
        `;
        tbody.appendChild(tr);
    });

    const totalPnl = totalCurrentValue - totalPrincipal;
    const totalRoi = totalPrincipal > 0 ? (totalPnl / totalPrincipal) * 100 : 0;

    document.getElementById('summaryTotalPrincipal').innerText = formatCurrency(totalPrincipal) + '원';
    document.getElementById('summaryTotalCurrent').innerText = formatCurrency(totalCurrentValue) + '원';

    const pnlEl = document.getElementById('summaryTotalPnl');
    const roiEl = document.getElementById('summaryTotalRoi');

    const sign = totalPnl > 0 ? '+' : '';
    pnlEl.innerText = sign + formatCurrency(totalPnl) + '원';
    pnlEl.className = 'roi-summary-value ' + (totalPnl > 0 ? 'change-up' : (totalPnl < 0 ? 'change-down' : ''));

    roiEl.innerText = sign + totalRoi.toFixed(2) + '%';
    roiEl.className = 'roi-summary-value ' + (totalRoi > 0 ? 'change-up' : (totalRoi < 0 ? 'change-down' : ''));

    renderChartAndInfographic(totalPrincipal);
};

const renderChartAndInfographic = (totalPrincipal) => {
    const stockDailyPnlData = getUnifiedDailyPnl();
    const allSortedDates = Object.keys(stockDailyPnlData).sort();
    const dates = allSortedDates.filter(d => d >= '2026-06-01');

    const chartDates = [];
    const chartCurrentValues = [];
    const chartPnlValues = [];

    dates.forEach(date => {
        const items = stockDailyPnlData[date].items || {};
        const dateMatrix = typeof getHoldingsMatrixAsOfDate === 'function'
            ? getHoldingsMatrixAsOfDate(date)
            : getUnifiedMatrix();
        let dailyTotalValue = 0;

        for (const code in dateMatrix) {
            let price = 0;
            if (items[code] && items[code].quantity > 0) {
                price = items[code].currentValue / items[code].quantity;
            } else {
                const prevDates = allSortedDates.filter(d => d <= date).reverse();
                for (const pd of prevDates) {
                    const prevItem = stockDailyPnlData[pd].items?.[code];
                    if (prevItem && prevItem.quantity > 0) {
                        price = prevItem.currentValue / prevItem.quantity;
                        break;
                    }
                }
            }

            let totalQtyForCode = 0;
            for (const acc in dateMatrix[code]) {
                totalQtyForCode += Number(dateMatrix[code][acc].qty) || 0;
            }
            dailyTotalValue += totalQtyForCode * price;
        }

        chartDates.push(date.substring(5).replace('-', '/'));
        chartCurrentValues.push(dailyTotalValue);
        chartPnlValues.push(dailyTotalValue - totalPrincipal);
    });

    const ctx = document.getElementById('roiChart');
    if (ctx) {
        if (chartInstance) chartInstance.destroy();
        chartInstance = new Chart(ctx.getContext('2d'), {
            type: 'line',
            data: {
                labels: chartDates,
                datasets: [
                    {
                        label: '전체 자산 가치',
                        data: chartCurrentValues,
                        borderColor: '#8b5cf6',
                        backgroundColor: 'rgba(139, 92, 246, 0.1)',
                        borderWidth: 2,
                        pointBackgroundColor: '#ffffff',
                        pointBorderColor: '#8b5cf6',
                        pointRadius: 3,
                        yAxisID: 'y1',
                        fill: true,
                        tension: 0.3
                    },
                    {
                        label: '총 투자손익',
                        data: chartPnlValues,
                        borderColor: '#ec4899',
                        backgroundColor: 'transparent',
                        borderWidth: 2,
                        pointBackgroundColor: '#ffffff',
                        pointBorderColor: '#ec4899',
                        pointRadius: 3,
                        yAxisID: 'y',
                        fill: false,
                        tension: 0.3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true, labels: { color: '#475569' } },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        backgroundColor: 'rgba(255, 255, 255, 0.95)',
                        titleColor: '#0f172a',
                        bodyColor: '#0f172a',
                        borderColor: 'rgba(0,0,0,0.1)',
                        borderWidth: 1,
                        callbacks: {
                            label: function (context) {
                                return context.dataset.label + ': ' + formatCurrency(context.parsed.y) + '원';
                            }
                        }
                    }
                },
                scales: {
                    x: { grid: { color: 'rgba(0, 0, 0, 0.05)' }, ticks: { color: '#64748b' } },
                    y1: {
                        type: 'linear', position: 'left',
                        grid: { color: 'rgba(0, 0, 0, 0.05)' },
                        ticks: { color: '#8b5cf6', callback: (value) => new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 1 }).format(value) + '원' }
                    },
                    y: {
                        type: 'linear', position: 'right',
                        grid: { drawOnChartArea: false },
                        ticks: { color: '#ec4899', callback: (value) => new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 1 }).format(value) + '원' }
                    }
                },
                interaction: { mode: 'nearest', axis: 'x', intersect: false }
            }
        });
    }

    if (chartDates.length >= 2) {
        const todayValue = chartCurrentValues[chartCurrentValues.length - 1];
        const yesterdayValue = chartCurrentValues[chartCurrentValues.length - 2];
        const diff = todayValue - yesterdayValue;
        const diffRate = yesterdayValue > 0 ? (diff / yesterdayValue) * 100 : 0;

        document.getElementById('todayDateLabel').innerText = chartDates[chartDates.length - 1];

        const sign = diff > 0 ? '+' : '';
        const color = diff > 0 ? '#4ade80' : (diff < 0 ? '#f87171' : '#94a3b8');
        const icon = diff > 0
            ? '<i class="fa-solid fa-arrow-trend-up"></i>'
            : (diff < 0 ? '<i class="fa-solid fa-arrow-trend-down"></i>' : '<i class="fa-solid fa-minus"></i>');

        document.getElementById('todayPnlValue').innerHTML = `${formatCurrency(todayValue)}원`;
        document.getElementById('todayDiffValue').innerHTML = `
            <span style="color: ${color};">${icon} ${sign}${formatCurrency(diff)}원 (${sign}${diffRate.toFixed(2)}%)</span>
        `;
    } else {
        document.getElementById('todayDateLabel').innerText = '데이터 부족 (일자별 손익 업데이트 필요)';
        document.getElementById('todayPnlValue').innerText = '-';
        document.getElementById('todayDiffValue').innerText = '-';
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('settingsModal');
    const openBtn = document.getElementById('openSettingsBtn');
    const closeBtn = document.getElementById('closeSettingsBtn');
    const saveBtn = document.getElementById('saveSettingsBtn');
    const inputsContainer = document.getElementById('principalInputs');

    openBtn.addEventListener('click', () => {
        const accountNames = getRoiAccountNames();
        const principals = getPrincipals();
        inputsContainer.innerHTML = '';

        const orderedAccounts = Object.keys(principals).sort((a, b) => (Number(principals[b]) || 0) - (Number(principals[a]) || 0));
        orderedAccounts.forEach(acc => {
            const div = document.createElement('div');
            div.style.display = 'flex';
            div.style.justifyContent = 'space-between';
            div.style.alignItems = 'center';
            div.innerHTML = `
                <label style="font-weight: 500; min-width: 80px;">${accountNames[acc]}</label>
                <input type="number" id="input_prin_${acc}" value="${principals[acc]}" style="flex: 1; padding: 10px; border-radius: 6px; border: 1px solid #cbd5e1; text-align: right;">
            `;
            inputsContainer.appendChild(div);
        });

        modal.style.display = 'flex';
    });

    closeBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });

    saveBtn.addEventListener('click', () => {
        const principals = getPrincipals();
        const newPrincipals = {};
        Object.keys(principals).forEach(acc => {
            const val = document.getElementById(`input_prin_${acc}`).value;
            newPrincipals[acc] = Number(val) || 0;
        });

        savePrincipals(newPrincipals);
        modal.style.display = 'none';
        renderRoiData();
    });

    renderRoiData();
});
