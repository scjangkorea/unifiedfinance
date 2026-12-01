const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value || 0));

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

const renderAccountTabs = () => {
    const container = document.getElementById('accountTabs');
    if (!container) return;

    const accounts = typeof getAccounts === 'function' ? getAccounts() : [];
    const tabs = [{ key: 'all', label: '전체 계좌' }, ...accounts];

    container.innerHTML = tabs.map(t => {
        const cls = t.key === activeTab ? 'btn-primary acc-tab' : 'btn-secondary acc-tab';
        return `<button class="${cls}" data-acc="${t.key}">${t.label}</button>`;
    }).join('');

    container.querySelectorAll('.acc-tab').forEach(btn => {
        btn.addEventListener('click', (e) => {
            activeTab = e.currentTarget.dataset.acc;
            renderAccountTabs();
            renderPnl();
        });
    });
};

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

    const realizedSummary = typeof getRealizedPnlSummary === 'function'
        ? getRealizedPnlSummary(activeTab)
        : { totalPnl: 0, totalCost: 0, totalRate: 0, byCode: {} };

    const showClosed = Boolean(document.getElementById('chkShowClosedPositions')?.checked);
    const accounts = typeof getAccountList === 'function'
        ? getAccountList()
        : ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];

    const allCandidateCodes = new Set([
        ...Object.keys(matrix),
        ...Object.keys(realizedSummary.byCode)
    ]);

    const holdings = [];

    allCandidateCodes.forEach(code => {
        const d = matrix[code] || {};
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

        const codeRealized = realizedSummary.byCode[code]?.pnl || 0;
        const hasRealized = Boolean(realizedSummary.byCode[code]);

        if (totalQty > 0 || (showClosed && hasRealized)) {
            holdings.push({
                code,
                quantity: totalQty,
                amount: totalAmt,
                realizedPnl: codeRealized,
                hasRealized
            });
        }
    });

    holdings.sort((a, b) => b.amount - a.amount);

    const tbody = document.getElementById('pnlTableBody');
    const tfoot = document.getElementById('pnlTableFoot');
    const summaryBox = document.getElementById('pnlSummaryBox');

    if (holdings.length === 0 && realizedSummary.totalPnl === 0) {
        processedHoldings = [];
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">해당 계좌에 보유 종목이 없습니다.</td></tr>';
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

    tbody.innerHTML = '<tr><td colspan="8" style="text-align: center;">데이터 불러오는 중...</td></tr>';

    let totalInvested = 0;
    let totalCurrentValue = 0;

    await Promise.all(holdings.map(async (item) => {
        item.name = unifiedDict[item.code] || item.code;
        if (item.quantity > 0) {
            item.currentPrice = await fetchNaverFinanceCurrentPrice(item.code) || 0;
            item.avgPrice = item.amount / item.quantity;
            item.currentValue = item.currentPrice * item.quantity;
            item.pnl = item.currentValue - item.amount;
            item.pnlRate = item.amount > 0 ? (item.pnl / item.amount) * 100 : 0;

            totalInvested += item.amount;
            totalCurrentValue += item.currentValue;
        } else {
            item.currentPrice = 0;
            item.avgPrice = 0;
            item.currentValue = 0;
            item.pnl = 0;
            item.pnlRate = 0;
        }
    }));

    if (reqId !== renderRequestId) return;

    processedHoldings = [...holdings];

    if (!currentSort.field) {
        currentSort.field = 'currentValue';
        currentSort.direction = -1;
    }

    renderTableRows();

    const activeItems = processedHoldings.filter(item => item.currentValue > 0);
    const chartLabels = activeItems.map(item => item.name);
    const chartData = activeItems.map(item => item.currentValue);

    const totalUnrealizedPnl = totalCurrentValue - totalInvested;
    const totalPnlRate = totalInvested > 0 ? (totalUnrealizedPnl / totalInvested) * 100 : 0;
    const totalRealizedPnl = realizedSummary.totalPnl || 0;
    const combinedTotalPnl = totalUnrealizedPnl + totalRealizedPnl;

    const unrealColorClass = totalUnrealizedPnl >= 0 ? 'change-up' : 'change-down';
    const unrealSign = totalUnrealizedPnl >= 0 ? '+' : '';

    const realColorClass = totalRealizedPnl > 0 ? 'change-up' : (totalRealizedPnl < 0 ? 'change-down' : '');
    const realSign = totalRealizedPnl > 0 ? '+' : '';

    const combColorClass = combinedTotalPnl >= 0 ? 'change-up' : 'change-down';
    const combSign = combinedTotalPnl >= 0 ? '+' : '';

    tfoot.innerHTML = `
        <tr style="background: rgba(0,0,0,0.02); font-weight: 700;">
            <td colspan="3" style="text-align: left;">총 합계</td>
            <td>-</td>
            <td>${formatCurrency(totalCurrentValue)}원</td>
            <td class="${unrealColorClass}">${unrealSign}${formatCurrency(totalUnrealizedPnl)}원</td>
            <td class="${unrealColorClass}">${unrealSign}${Math.round(totalPnlRate)}%</td>
            <td class="${realColorClass}">${totalRealizedPnl !== 0 ? `${realSign}${formatCurrency(totalRealizedPnl)}원` : '-'}</td>
        </tr>
    `;

    if (summaryBox) {
        summaryBox.innerHTML = `
            <div style="font-size: 14px; color: #64748b; margin-bottom: 4px;">총 평가금액</div>
            <div style="font-size: 30px; font-weight: 700; color: #0f172a; margin-bottom: 14px;">${formatCurrency(totalCurrentValue)}원</div>
            <div style="display: flex; justify-content: center; gap: 24px; flex-wrap: wrap; margin-bottom: 12px;">
                <div>
                    <div style="font-size: 13px; color: #64748b; margin-bottom: 3px;">미실현 평가손익</div>
                    <div class="${unrealColorClass}" style="font-size: 19px; font-weight: 700;">${unrealSign}${formatCurrency(totalUnrealizedPnl)}원 (${unrealSign}${Math.round(totalPnlRate)}%)</div>
                </div>
                <div>
                    <div style="font-size: 13px; color: #64748b; margin-bottom: 3px;">누적 실현손익</div>
                    <div class="${realColorClass}" style="font-size: 19px; font-weight: 700;">${realSign}${formatCurrency(totalRealizedPnl)}원</div>
                </div>
            </div>
            <div style="padding-top: 10px; border-top: 1px dashed rgba(0,0,0,0.1);">
                <span style="font-size: 13px; color: #64748b;">총 손익(평가+실현): </span>
                <span class="${combColorClass}" style="font-size: 17px; font-weight: 700;">${combSign}${formatCurrency(combinedTotalPnl)}원</span>
                <div style="font-size: 13px; color: #64748b; margin-top: 4px;">현재 보유 투자원금: ${formatCurrency(totalInvested)}원</div>
            </div>
        `;
    }

    if (portfolioChartInstance) {
        portfolioChartInstance.destroy();
        portfolioChartInstance = null;
    }

    const canvas = document.getElementById('portfolioPieChart');
    if (canvas && chartData.length > 0) {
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
        currentSort.direction = field === 'name' ? 1 : -1;
    }

    document.querySelectorAll('th.sortable .sort-arrow').forEach(el => {
        el.className = 'sort-arrow';
        el.innerHTML = '';
    });

    const arrow = th.querySelector('.sort-arrow');
    if (arrow) {
        arrow.className = currentSort.direction === 1 ? 'sort-arrow asc' : 'sort-arrow desc';
        arrow.innerHTML = currentSort.direction === 1 ? '▲' : '▼';
    }

    renderTableRows();
}

function renderTableRows() {
    const tbody = document.getElementById('pnlTableBody');
    tbody.innerHTML = '';

    if (processedHoldings.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--text-muted);">표시할 보유 종목이 없습니다. (전량매도 종목은 우측 상단 체크박스로 확인할 수 있습니다.)</td></tr>';
        return;
    }

    if (currentSort.field) {
        processedHoldings.sort((a, b) => {
            const valA = a[currentSort.field];
            const valB = b[currentSort.field];
            if (typeof valA === 'string' && typeof valB === 'string') {
                return valA.localeCompare(valB, 'ko') * currentSort.direction;
            }
            return ((valA || 0) - (valB || 0)) * currentSort.direction;
        });
    }

    for (const item of processedHoldings) {
        const isClosed = item.quantity === 0;
        const isUp = item.pnl >= 0;
        const colorClass = isUp ? 'change-up' : 'change-down';
        const sign = item.pnl > 0 ? '+' : '';

        const rPnl = item.realizedPnl || 0;
        const rClass = rPnl > 0 ? 'change-up' : (rPnl < 0 ? 'change-down' : '');
        const rSign = rPnl > 0 ? '+' : '';
        const realizedText = item.hasRealized
            ? `<span class="${rClass}" style="font-weight: 600;">${rSign}${formatCurrency(rPnl)}원</span>`
            : `<span style="color: var(--text-muted);">-</span>`;

        const tr = document.createElement('tr');
        if (isClosed) tr.style.opacity = '0.78';
        tr.innerHTML = `
            <td style="text-align: left; font-weight: 600;">${item.name}${isClosed ? ' <span style="font-size:11px; color:var(--text-muted);">(전량매도)</span>' : ''}</td>
            <td>${formatCurrency(item.quantity)}주</td>
            <td>${isClosed ? '-' : formatCurrency(Math.round(item.avgPrice)) + '원'}</td>
            <td>${isClosed ? '-' : formatCurrency(item.currentPrice) + '원'}</td>
            <td>${isClosed ? '-' : formatCurrency(item.currentValue) + '원'}</td>
            <td class="${isClosed ? '' : colorClass}">${isClosed ? '-' : `${sign}${formatCurrency(item.pnl)}원`}</td>
            <td class="${isClosed ? '' : colorClass}">${isClosed ? '-' : `${sign}${Math.round(item.pnlRate)}%`}</td>
            <td>${realizedText}</td>
        `;
        tbody.appendChild(tr);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    renderAccountTabs();

    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', handleSort);
    });

    document.getElementById('chkShowClosedPositions')?.addEventListener('change', () => {
        renderPnl();
    });

    renderPnl();
});
