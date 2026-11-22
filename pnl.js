const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

let activeTab = 'all';
let currentSort = { field: null, direction: -1 };
let processedHoldings = [];
let portfolioChartInstance = null;
let renderRequestId = 0;

const CHART_COLORS = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
    '#06b6d4', '#ec4899', '#84cc16', '#14b8a6', '#f43f5e',
    '#6366f1', '#22c55e', '#eab308', '#f97316', '#a855f7',
    '#0ea5e9', '#d946ef', '#65a30d', '#0d9488', '#e11d48'
];

const fetchNaverFinanceCurrentPrice = (code) => {
    return new Promise((resolve) => {
        const callbackName = 'jsonp_' + code + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
        const script = document.createElement('script');
        let settled = false;

        const finish = (val) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            if (window[callbackName]) delete window[callbackName];
            if (script.parentNode) script.parentNode.removeChild(script);
            resolve(val);
        };

        const timeout = setTimeout(() => finish(null), 5000);

        window[callbackName] = (data) => {
            if (data && data.length > 1) {
                finish(parseInt(data[data.length - 1][4], 10));
            } else {
                finish(null);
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
        script.onerror = () => finish(null);
        document.body.appendChild(script);
    });
};

const renderPnl = async () => {
    const reqId = ++renderRequestId;

    let matrix = {};
    try {
        matrix = getUnifiedMatrix();
    } catch (e) {}

    const holdings = [];
    const accounts = typeof ACCOUNT_LIST !== 'undefined'
        ? ACCOUNT_LIST
        : ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];

    Object.keys(matrix).forEach(code => {
        const d = matrix[code];
        let totalQty = 0;
        let totalAmt = 0;

        if (activeTab === 'all') {
            accounts.forEach(acc => {
                if (d[acc] && Number(d[acc].qty) > 0 && Number(d[acc].amt) > 0) {
                    totalQty += Number(d[acc].qty);
                    totalAmt += Number(d[acc].amt);
                }
            });
        } else {
            const accData = d[activeTab];
            if (accData && Number(accData.qty) > 0 && Number(accData.amt) > 0) {
                totalQty += Number(accData.qty);
                totalAmt += Number(accData.amt);
            }
        }

        if (totalQty > 0) {
            holdings.push({ code, quantity: totalQty, amount: totalAmt });
        }
    });

    holdings.sort((a, b) => b.amount - a.amount);

    const tbody = document.getElementById('pnlTableBody');
    const tfoot = document.getElementById('pnlTableFoot');
    const summaryBox = document.getElementById('pnlSummaryBox');

    if (holdings.length === 0) {
        processedHoldings = [];
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">해당 계좌에 보유 종목이 없습니다.</td></tr>';
        tfoot.innerHTML = '';
        if (summaryBox) {
            summaryBox.innerHTML = '<div style="color: #64748b; font-size: 16px;">보유 종목이 없습니다.</div>';
        }
        if (portfolioChartInstance) {
            portfolioChartInstance.destroy();
            portfolioChartInstance = null;
        }
        return;
    }

    tbody.innerHTML = '<tr><td colspan="7" style="text-align: center;">데이터 불러오는 중...</td></tr>';

    let totalInvested = 0;
    let totalCurrentValue = 0;

    await Promise.all(holdings.map(async (item) => {
        item.name = unifiedDict[item.code] || item.code;
        item.currentPrice = await fetchNaverFinanceCurrentPrice(item.code) || 0;
        item.avgPrice = item.amount / item.quantity;
        item.currentValue = item.currentPrice * item.quantity;
        item.pnl = item.currentValue - item.amount;
        item.pnlRate = item.amount > 0 ? (item.pnl / item.amount) * 100 : 0;

        totalInvested += item.amount;
        totalCurrentValue += item.currentValue;
    }));

    // Ignore stale async response if user switched tabs
    if (reqId !== renderRequestId) return;

    processedHoldings = [...holdings];

    if (!currentSort.field) {
        currentSort.field = 'currentValue';
        currentSort.direction = -1;
    }

    renderTableRows();

    const chartLabels = [];
    const chartData = [];
    for (const item of processedHoldings) {
        chartLabels.push(item.name);
        chartData.push(item.currentValue);
    }

    const totalPnl = totalCurrentValue - totalInvested;
    const totalPnlRate = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;
    const totalColorClass = totalPnl >= 0 ? 'change-up' : 'change-down';
    const signStr = totalPnl >= 0 ? '+' : '';

    tfoot.innerHTML = `
        <tr style="background: rgba(0,0,0,0.02); font-weight: 700;">
            <td colspan="3" style="text-align: left;">총 합계</td>
            <td>-</td>
            <td>${formatCurrency(totalCurrentValue)}원</td>
            <td class="${totalColorClass}">${formatCurrency(totalPnl)}원</td>
            <td class="${totalColorClass}">${Math.round(totalPnlRate)}%</td>
        </tr>
    `;

    if (summaryBox) {
        summaryBox.innerHTML = `
            <div style="font-size: 15px; color: #64748b; margin-bottom: 5px;">총 평가금액</div>
            <div style="font-size: 32px; font-weight: 700; color: #0f172a; margin-bottom: 15px;">${formatCurrency(totalCurrentValue)}원</div>
            <div style="font-size: 15px; color: #64748b; margin-bottom: 5px;">총 평가손익</div>
            <div class="${totalColorClass}" style="font-size: 24px; font-weight: 700; margin-bottom: 5px;">${signStr}${formatCurrency(totalPnl)}원</div>
            <div style="font-size: 14px; color: #64748b; margin-top: 5px;">총 투자원금: ${formatCurrency(totalInvested)}원</div>
            <div class="${totalColorClass}" style="font-size: 18px; font-weight: 600;">(${signStr}${Math.round(totalPnlRate)}%)</div>
        `;
    }

    // Destroy previous chart before creating a new one
    if (portfolioChartInstance) {
        portfolioChartInstance.destroy();
        portfolioChartInstance = null;
    }

    const canvas = document.getElementById('portfolioPieChart');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        portfolioChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: chartLabels,
                datasets: [{
                    data: chartData,
                    backgroundColor: chartLabels.map((_, idx) => CHART_COLORS[idx % CHART_COLORS.length]),
                    borderWidth: 2,
                    borderColor: '#ffffff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'right', labels: { color: '#475569', font: { size: 11 } } },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                const value = context.parsed;
                                const total = context.chart._metasets[context.datasetIndex].total || 0;
                                const percentage = total > 0 ? Math.round((value / total) * 100) + '%' : '0%';
                                return ` ${context.label}: ${formatCurrency(value)}원 (${percentage})`;
                            }
                        }
                    }
                }
            }
        });
    }
};

function handleSort(e) {
    const th = e.currentTarget;
    const field = th.dataset.sort;

    if (currentSort.field === field) {
        currentSort.direction *= -1;
    } else {
        currentSort.field = field;
        currentSort.direction = -1;
    }

    document.querySelectorAll('th.sortable .sort-arrow').forEach(el => {
        el.className = 'sort-arrow';
        el.innerHTML = '';
    });

    const arrow = th.querySelector('.sort-arrow');
    if (arrow) {
        if (currentSort.direction === 1) {
            arrow.className = 'sort-arrow asc';
            arrow.innerHTML = '▲';
        } else {
            arrow.className = 'sort-arrow desc';
            arrow.innerHTML = '▼';
        }
    }

    renderTableRows();
}

function renderTableRows() {
    const tbody = document.getElementById('pnlTableBody');
    tbody.innerHTML = '';

    if (currentSort.field) {
        processedHoldings.sort((a, b) => {
            const valA = a[currentSort.field];
            const valB = b[currentSort.field];
            if (typeof valA === 'string' && typeof valB === 'string') {
                return valA.localeCompare(valB, 'ko') * currentSort.direction;
            }
            return (valA - valB) * currentSort.direction;
        });
    }

    for (const item of processedHoldings) {
        const isUp = item.pnl >= 0;
        const colorClass = isUp ? 'change-up' : 'change-down';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align: left; font-weight: 600;">${item.name}</td>
            <td>${formatCurrency(item.quantity)}주</td>
            <td>${formatCurrency(Math.round(item.avgPrice))}원</td>
            <td>${formatCurrency(item.currentPrice)}원</td>
            <td>${formatCurrency(item.currentValue)}원</td>
            <td class="${colorClass}">${formatCurrency(item.pnl)}원</td>
            <td class="${colorClass}">${Math.round(item.pnlRate)}%</td>
        `;
        tbody.appendChild(tr);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', handleSort);
    });

    document.querySelectorAll('.acc-tab').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.acc-tab').forEach(b => {
                b.classList.remove('btn-primary');
                b.classList.add('btn-secondary');
            });
            e.currentTarget.classList.remove('btn-secondary');
            e.currentTarget.classList.add('btn-primary');
            activeTab = e.currentTarget.dataset.acc;
            renderPnl();
        });
    });

    renderPnl();
});
