const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

let activeTab = 'all';

const fetchNaverFinanceCurrentPrice = (code) => {
    return new Promise((resolve) => {
        const callbackName = 'jsonp_' + code + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
        const timeout = setTimeout(() => {
            if (window[callbackName]) {
                delete window[callbackName];
                resolve(null);
            }
        }, 3000);

        window[callbackName] = (data) => {
            clearTimeout(timeout);
            delete window[callbackName];
            if (script.parentNode) script.parentNode.removeChild(script);
            if(data && data.length > 1) {
                resolve(parseInt(data[data.length - 1][4], 10));
            } else {
                resolve(null);
            }
        };
        const script = document.createElement('script');
        script.src = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${new Date(Date.now() - 7*24*60*60*1000).toISOString().slice(0,10).replace(/-/g,'')}&endTime=${new Date().toISOString().slice(0,10).replace(/-/g,'')}&timeframe=day&_callback=${callbackName}`;
        script.onerror = () => { clearTimeout(timeout); resolve(null); };
        document.body.appendChild(script);
    });
};

const renderPnl = async () => {
    let matrix = {};
    try {
        matrix = getUnifiedMatrix();
    } catch(e) {}
    
    const holdings = [];
    
    Object.keys(matrix).forEach(code => {
        const d = matrix[code];
        let totalQty = 0;
        let totalAmt = 0;
        
                const accounts = ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];
        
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
    tbody.innerHTML = '<tr><td colspan="7" style="text-align: center;">데이터 불러오는 중...</td></tr>';
    
    let totalInvested = 0;
    let totalCurrentValue = 0;
    
    const chartLabels = [];
    const chartData = [];
    
    tbody.innerHTML = '';
    

    // Fetch all prices concurrently to speed up and allow sorting
    await Promise.all(holdings.map(async (item) => {
        item.name = unifiedDict[item.code] || item.code;
        item.currentPrice = await fetchNaverFinanceCurrentPrice(item.code) || 0;
        item.avgPrice = item.amount / item.quantity;
        item.currentValue = item.currentPrice * item.quantity;
        item.pnl = item.currentValue - item.amount;
        item.pnlRate = (item.pnl / item.amount) * 100;
        
        totalInvested += item.amount;
        totalCurrentValue += item.currentValue;
    }));
    
    processedHoldings = [...holdings];
    
    // Initial sort by currentValue desc
    if (!currentSort.field) {
        currentSort.field = 'currentValue';
        currentSort.direction = -1;
    }
    
    renderTableRows();
    
    // Setup chart labels/data based on sorted results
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
    
    const summaryBox = document.getElementById('pnlSummaryBox');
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
    
    // Render Pie Chart
    const ctx = document.getElementById('portfolioPieChart').getContext('2d');
    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: chartLabels,
            datasets: [{
                data: chartData,
                backgroundColor: [
                    '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
                    '#06b6d4', '#ec4899', '#84cc16', '#14b8a6', '#f43f5e'
                ],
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
                        label: function(context) {
                            const value = context.parsed;
                            const total = context.chart._metasets[context.datasetIndex].total;
                            const percentage = Math.round((value / total) * 100) + '%';
                            return ` ${context.label}: ${formatCurrency(value)}원 (${percentage})`;
                        }
                    }
                }
            }
        }
    });
};

renderPnl();


let currentSort = { field: null, direction: -1 };
let processedHoldings = [];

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
    if (currentSort.direction === 1) {
        arrow.className = 'sort-arrow asc';
        arrow.innerHTML = '▲';
    } else {
        arrow.className = 'sort-arrow desc';
        arrow.innerHTML = '▼';
    }

    renderTableRows();
}

document.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', handleSort);
});

document.addEventListener('DOMContentLoaded', () => {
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

function renderTableRows() {
    const tbody = document.getElementById('pnlTableBody');
    tbody.innerHTML = '';
    
    // Sort
    if (currentSort.field) {
        processedHoldings.sort((a, b) => {
            let valA = a[currentSort.field];
            let valB = b[currentSort.field];
            if (typeof valA === 'string' && typeof valB === 'string') {
                return valA.localeCompare(valB) * currentSort.direction;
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
