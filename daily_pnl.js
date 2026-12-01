const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

let currentSort = { field: null, direction: -1 };
let chartInstance = null;
let activeTab = 'all';

const renderDailyAccountTabs = () => {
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
            renderDailyAccountTabs();
            renderDailyPnl();
        });
    });
};

const getTransformedDailyPnlData = () => {
    const rawData = getUnifiedDailyPnl();
    if (activeTab === 'all') return rawData;

    const transformed = {};
    Object.keys(rawData).forEach(date => {
        const d = rawData[date];
        const dateMatrix = typeof getHoldingsMatrixAsOfDate === 'function'
            ? getHoldingsMatrixAsOfDate(date)
            : getUnifiedMatrix();

        const newD = { totalInvested: 0, totalCurrentValue: 0, totalPnl: 0, items: {} };
        if (d.items) {
            Object.keys(d.items).forEach(code => {
                const item = d.items[code];
                const accHoldings = dateMatrix[code]?.[activeTab];
                if (accHoldings && Number(accHoldings.qty) > 0 && Number(accHoldings.amt) > 0) {
                    let price = 0;
                    if (item.quantity > 0) {
                        price = item.currentValue / item.quantity;
                    }
                    const accQty = Number(accHoldings.qty) || 0;
                    const accAmt = Number(accHoldings.amt) || 0;
                    const currentValue = price * accQty;
                    const pnl = currentValue - accAmt;
                    const pnlRate = accAmt > 0 ? (pnl / accAmt) * 100 : 0;

                    newD.items[code] = {
                        amount: accAmt,
                        quantity: accQty,
                        currentValue,
                        pnl,
                        pnlRate
                    };
                    newD.totalInvested += accAmt;
                    newD.totalCurrentValue += currentValue;
                    newD.totalPnl += pnl;
                }
            });
        }
        transformed[date] = newD;
    });
    return transformed;
};

const fetchHistoricalPrices = (code) => {
    return new Promise((resolve) => {
        const callbackName = 'jsonp_hist_' + code + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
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

        const timeout = setTimeout(() => finish({}), 5000);

        window[callbackName] = (data) => {
            if (data && data.length > 1) {
                const result = {};
                for (let i = 1; i < data.length; i++) {
                    const dateStr = data[i][0];
                    if (dateStr.length === 8) {
                        const formattedDate = `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`;
                        result[formattedDate] = parseInt(data[i][4], 10);
                    }
                }
                finish(result);
            } else {
                finish({});
            }
        };

        const endTime = typeof getLocalDateCompact === 'function'
            ? getLocalDateCompact()
            : new Date().toISOString().slice(0, 10).replace(/-/g, '');
        script.src = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=20250101&endTime=${endTime}&timeframe=day&_callback=${callbackName}`;
        script.onerror = () => finish({});
        document.body.appendChild(script);
    });
};

const getDatesInRange = (startDate, endDate) => {
    const dates = [];
    let current = new Date(startDate);
    const end = new Date(endDate);
    while (current <= end) {
        dates.push(current.toISOString().slice(0, 10));
        current.setDate(current.getDate() + 1);
    }
    return dates;
};

const renderDailyPnl = () => {
    const stockDailyPnlData = getTransformedDailyPnlData();
    let dates = Object.keys(stockDailyPnlData).sort(); // Chronological (oldest to newest)
    dates = dates.filter(d => d >= '2026-06-01'); // Ensure we only display from June 1st 2026
    
    const thead = document.getElementById('dailyPnlHead');
    const tbody = document.getElementById('dailyPnlBody');
    
    if (dates.length === 0) {
        thead.innerHTML = '';
        tbody.innerHTML = '<tr><td style="text-align:center;">데이터가 없습니다. [손익업데이트] 버튼을 눌러보세요.</td></tr>';
        document.getElementById('chartContainer').style.display = 'none';
        return;
    }

    const allEtfs = {};
    dates.forEach(d => {
        if(stockDailyPnlData[d].items) {
            Object.keys(stockDailyPnlData[d].items).forEach(code => {
                allEtfs[code] = unifiedDict[code] || code;
            });
        }
    });

    // Also include all currently held ETFs so they show up even before updating
    let matrix = {};
    try {
        matrix = getUnifiedMatrix();
    } catch(e) {}
    Object.keys(matrix).forEach(code => {
        allEtfs[code] = unifiedDict[code] || code;
    });

    const getArrow = (field) => {
        if (currentSort.field === field) {
            return currentSort.direction === 1 ? '<span class="sort-arrow asc">▲</span>' : '<span class="sort-arrow desc">▼</span>';
        }
        return '<span class="sort-arrow"></span>';
    };

    let headHtml = `<tr><th class="sortable" data-sort="name" style="position: sticky; left: 0; background: var(--bg-surface); z-index: 20; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1); cursor:pointer;">종목명${getArrow('name')}</th>`;
    headHtml += `<th class="sortable" data-sort="amount" style="cursor:pointer;">총매입금액${getArrow('amount')}</th>`;
    dates.forEach(date => {
        headHtml += `<th class="sortable" data-sort="${date}" style="cursor:pointer;">${date.substring(5).replace('-', '/')}${getArrow(date)}</th>`;
    });
    headHtml += '</tr>';
    thead.innerHTML = headHtml;
    
    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', (e) => {
            const field = e.currentTarget.dataset.sort;
            if (currentSort.field === field) {
                currentSort.direction *= -1;
            } else {
                currentSort.field = field;
                currentSort.direction = -1;
            }
            renderDailyPnl();
        });
    });

    tbody.innerHTML = '';
    
    let totalHtml = `<tr style="background: rgba(0, 0, 0, 0.03); font-weight: 700;">`;
    totalHtml += `<td style="position: sticky; left: 0; background: var(--bg-surface); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1);">전체 총합계</td>`;
    
    const latestDate = dates[dates.length - 1];
    totalHtml += `<td>${formatCurrency(stockDailyPnlData[latestDate].totalInvested)}원</td>`;
    
    dates.forEach(date => {
        const d = stockDailyPnlData[date];
        const totalColorClass = d.totalPnl >= 0 ? 'change-up' : 'change-down';
        const sign = d.totalPnl >= 0 ? '+' : '';
        totalHtml += `<td>
            <div>${formatCurrency(d.totalCurrentValue)}원</div>
            <div class="${totalColorClass}" style="font-size:12px;">${sign}${formatCurrency(d.totalPnl)}원</div>
        </td>`;
    });
    totalHtml += '</tr>';
    tbody.innerHTML += totalHtml;

    const sortedCodes = Object.keys(allEtfs).sort((a, b) => {
        let valA, valB;
        if (currentSort.field === 'name') {
            valA = allEtfs[a];
            valB = allEtfs[b];
            return valA.localeCompare(valB) * currentSort.direction;
        } else if (currentSort.field && currentSort.field.startsWith('20')) {
            // Sort by pnl on that date
            const itemA = stockDailyPnlData[currentSort.field].items[a] || { pnl: -999999999 };
            const itemB = stockDailyPnlData[currentSort.field].items[b] || { pnl: -999999999 };
            valA = itemA.pnl;
            valB = itemB.pnl;
        } else {
            // Default or amount
            valA = (stockDailyPnlData[latestDate].items[a] || { amount: 0 }).amount;
            valB = (stockDailyPnlData[latestDate].items[b] || { amount: 0 }).amount;
        }
        return (valA - valB) * currentSort.direction;
    });

    sortedCodes.forEach(code => {
        const name = allEtfs[code];
        const latestItem = stockDailyPnlData[latestDate].items[code] || { amount: 0 };
        
        let rowHtml = `<tr><td style="text-align:left; font-weight:600; position: sticky; left: 0; background: var(--bg-surface); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1);"><span class="etf-detail-trigger" data-code="${code}" style="cursor: pointer; color: var(--accent-primary); text-decoration: underline;">${name}</span></td>`;
        rowHtml += `<td>${formatCurrency(latestItem.amount)}원</td>`;
        
        dates.forEach(date => {
            const item = stockDailyPnlData[date].items[code];
            if (item) {
                const colorClass = item.pnl >= 0 ? 'change-up' : 'change-down';
                const sign = item.pnl >= 0 ? '+' : '';
                rowHtml += `<td>
                    <div>${formatCurrency(item.currentValue)}원</div>
                    <div class="${colorClass}" style="font-size:12px;">${sign}${formatCurrency(item.pnl)}원(${Math.round(item.pnlRate)}%)</div>
                </td>`;
            } else {
                rowHtml += `<td style="color:var(--text-muted);">-</td>`;
            }
        });
        rowHtml += '</tr>';
        tbody.innerHTML += rowHtml;
    });

    tbody.querySelectorAll('.etf-detail-trigger').forEach(span => {
        span.addEventListener('click', () => {
            const code = span.dataset.code;
            showEtfDetails(code, allEtfs[code] || code);
        });
    });

    // Render recent 3 days summary
    const summaryContainer = document.getElementById('recentPnlSummary');
    if (summaryContainer && dates.length > 0) {
        summaryContainer.innerHTML = '';
        const recentDates = dates.slice(-3); // removed .reverse() to show chronologically
        
        recentDates.forEach(date => {
            const d = stockDailyPnlData[date];
            const sign = d.totalPnl >= 0 ? '+' : '';
            const color = d.totalPnl >= 0 ? 'var(--color-up)' : 'var(--color-down)';
            
            const card = document.createElement('div');
            card.className = 'etf-card';
            card.style.flex = '1';
            card.style.minWidth = '200px';
            card.style.padding = '20px';
            card.style.textAlign = 'center';
            card.innerHTML = `
                <div style="font-size: 14px; color: var(--text-secondary); margin-bottom: 8px;">${date.replace(/-/g, '/')} 손익</div>
                <div style="font-size: 20px; font-weight: 700; color: ${color};">
                    ${sign}${formatCurrency(d.totalPnl)}원
                </div>
            `;
            summaryContainer.appendChild(card);
        });
    }

    // Render min/max summary
    const minMaxContainer = document.getElementById('minMaxPnlSummary');
    if (minMaxContainer && dates.length > 0) {
        minMaxContainer.innerHTML = '';
        
        let maxPnl = -Infinity;
        let maxDate = '';
        let minPnl = Infinity;
        let minDate = '';
        
        dates.forEach(date => {
            const pnl = stockDailyPnlData[date].totalPnl;
            if (pnl > maxPnl) {
                maxPnl = pnl;
                maxDate = date;
            }
            if (pnl < minPnl) {
                minPnl = pnl;
                minDate = date;
            }
        });
        
        if (maxDate && minDate) {
            const maxSign = maxPnl >= 0 ? '+' : '';
            const maxColor = maxPnl >= 0 ? 'var(--color-up)' : 'var(--color-down)';
            const minSign = minPnl >= 0 ? '+' : '';
            const minColor = minPnl >= 0 ? 'var(--color-up)' : 'var(--color-down)';
            
            minMaxContainer.innerHTML = `
                <div class="etf-card" style="flex: 1; min-width: 250px; padding: 15px 20px; border-left: 4px solid var(--color-up); display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 4px;">최고 수익 발생일</div>
                        <div style="font-weight: 600;">${maxDate.replace(/-/g, '/')}</div>
                    </div>
                    <div style="font-size: 18px; font-weight: 700; color: ${maxColor}; text-align: right;">
                        ${maxSign}${formatCurrency(maxPnl)}원
                    </div>
                </div>
                
                <div class="etf-card" style="flex: 1; min-width: 250px; padding: 15px 20px; border-left: 4px solid var(--color-down); display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 4px;">최대 손실(최소 수익) 발생일</div>
                        <div style="font-weight: 600;">${minDate.replace(/-/g, '/')}</div>
                    </div>
                    <div style="font-size: 18px; font-weight: 700; color: ${minColor}; text-align: right;">
                        ${minSign}${formatCurrency(minPnl)}원
                    </div>
                </div>
            `;
        }
    }

    renderChart(dates, stockDailyPnlData);
};

window.showEtfDetails = (code, name) => {
    const stockDailyPnlData = getTransformedDailyPnlData();
    let dates = Object.keys(stockDailyPnlData).sort();
    dates = dates.filter(d => d >= '2026-06-01');
    if (dates.length === 0) return;

    let maxPnl = -Infinity;
    let maxDate = '';
    let minPnl = Infinity;
    let minDate = '';
    
    dates.forEach(date => {
        const item = stockDailyPnlData[date].items[code];
        if (item) {
            if (item.pnl > maxPnl) {
                maxPnl = item.pnl;
                maxDate = date;
            }
            if (item.pnl < minPnl) {
                minPnl = item.pnl;
                minDate = date;
            }
        }
    });

    document.getElementById('modalEtfTitle').innerText = `${name} 상세 손익`;
    
    const minMaxContainer = document.getElementById('modalMinMaxContainer');
    if (maxDate && minDate && maxPnl !== -Infinity && minPnl !== Infinity) {
        const maxSign = maxPnl >= 0 ? '+' : '';
        const maxColor = maxPnl >= 0 ? 'var(--color-up)' : 'var(--color-down)';
        const minSign = minPnl >= 0 ? '+' : '';
        const minColor = minPnl >= 0 ? 'var(--color-up)' : 'var(--color-down)';
        
        minMaxContainer.innerHTML = `
            <div class="etf-card" style="flex: 1; min-width: 200px; padding: 15px; border-left: 4px solid var(--color-up); display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">최고 수익 발생일</div>
                    <div style="font-weight: 600; font-size: 14px;">${maxDate.replace(/-/g, '/')}</div>
                </div>
                <div style="font-size: 16px; font-weight: 700; color: ${maxColor}; text-align: right;">
                    ${maxSign}${formatCurrency(maxPnl)}원
                </div>
            </div>
            
            <div class="etf-card" style="flex: 1; min-width: 200px; padding: 15px; border-left: 4px solid var(--color-down); display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">최대 손실 발생일</div>
                    <div style="font-weight: 600; font-size: 14px;">${minDate.replace(/-/g, '/')}</div>
                </div>
                <div style="font-size: 16px; font-weight: 700; color: ${minColor}; text-align: right;">
                    ${minSign}${formatCurrency(minPnl)}원
                </div>
            </div>
        `;
    } else {
        minMaxContainer.innerHTML = '<div style="color: var(--text-muted);">데이터가 없습니다.</div>';
    }

    const recentContainer = document.getElementById('modalRecentContainer');
    recentContainer.innerHTML = '';
    const recentDates = dates.slice(-3);
    
    recentDates.forEach(date => {
        const item = stockDailyPnlData[date].items[code];
        if (item) {
            const sign = item.pnl >= 0 ? '+' : '';
            const color = item.pnl >= 0 ? 'var(--color-up)' : 'var(--color-down)';
            
            const card = document.createElement('div');
            card.className = 'etf-card';
            card.style.flex = '1';
            card.style.minWidth = '120px';
            card.style.padding = '15px';
            card.style.textAlign = 'center';
            card.innerHTML = `
                <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">${date.replace(/-/g, '/')}</div>
                <div style="font-size: 15px; font-weight: 700; color: ${color};">
                    ${sign}${formatCurrency(item.pnl)}원
                </div>
            `;
            recentContainer.appendChild(card);
        }
    });

    document.getElementById('etfDetailModal').style.display = 'flex';
};

const renderChart = (dates, stockDailyPnlData) => {
    document.getElementById('chartContainer').style.display = 'block';
    const ctx = document.getElementById('totalPnlChart').getContext('2d');
    
    const chartDates = [...dates];
    const pnlData = chartDates.map(date => stockDailyPnlData[date].totalPnl);
    const currentData = chartDates.map(date => stockDailyPnlData[date].totalCurrentValue);

    if (chartInstance) chartInstance.destroy();

    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: chartDates.map(d => d.substring(5).replace('-', '/')),
            datasets: [
                {
                    label: '전체 평가금액',
                    data: currentData,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderWidth: 2,
                    pointBackgroundColor: '#ffffff',
                    pointBorderColor: '#10b981',
                    pointRadius: 4,
                    yAxisID: 'y1',
                    fill: true,
                    tension: 0.3
                },
                {
                    label: '총 평가손익',
                    data: pnlData,
                    borderColor: '#38bdf8',
                    backgroundColor: 'rgba(56, 189, 248, 0.1)',
                    borderWidth: 2,
                    pointBackgroundColor: '#ffffff',
                    pointBorderColor: '#38bdf8',
                    pointRadius: 4,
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
                        label: function(context) {
                            return context.dataset.label + ': ' + new Intl.NumberFormat('ko-KR').format(context.parsed.y) + '원';
                        }
                    }
                }
            },
            scales: {
                x: { grid: { color: 'rgba(0, 0, 0, 0.05)' }, ticks: { color: '#64748b' } },
                y1: {
                    type: 'linear', position: 'left',
                    grid: { color: 'rgba(0, 0, 0, 0.05)' },
                    ticks: { color: '#10b981', callback: (value) => new Intl.NumberFormat('ko-KR', { notation: "compact", maximumFractionDigits: 1 }).format(value) + '원' }
                },
                y: {
                    type: 'linear', position: 'right',
                    grid: { drawOnChartArea: false },
                    ticks: { color: '#38bdf8', callback: (value) => new Intl.NumberFormat('ko-KR', { notation: "compact", maximumFractionDigits: 1 }).format(value) + '원' }
                }
            },
            interaction: { mode: 'nearest', axis: 'x', intersect: false }
        }
    });
};

document.addEventListener('DOMContentLoaded', () => {
    renderDailyAccountTabs();
});

document.getElementById('updateDailyBtn').addEventListener('click', async () => {
    const btn = document.getElementById('updateDailyBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 업데이트 중...';

    const accounts = typeof getAccountList === 'function'
        ? getAccountList()
        : ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];

    // Collect all codes ever held in baseHoldings, current matrix, or tradeHistory
    const relevantCodes = new Set();
    const curMatrix = getUnifiedMatrix();
    Object.keys(curMatrix).forEach(code => {
        accounts.forEach(acc => {
            if (Number(curMatrix[code]?.[acc]?.qty) > 0) relevantCodes.add(code);
        });
    });

    if (typeof ensureBaseHoldingsInitialized === 'function') {
        const baseM = ensureBaseHoldingsInitialized();
        Object.keys(baseM).forEach(code => {
            Object.keys(baseM[code] || {}).forEach(acc => {
                if (Number(baseM[code][acc]?.qty) > 0) relevantCodes.add(code);
            });
        });
    }

    if (typeof getTradeHistory === 'function') {
        getTradeHistory().forEach(t => {
            if (t && t.code) relevantCodes.add(t.code);
        });
    }

    const codeList = Array.from(relevantCodes);
    if (codeList.length === 0) {
        alert("보유 종목이 없습니다. 먼저 보유현황이나 거래내역을 등록해주세요.");
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-rotate"></i> 손익업데이트';
        return;
    }

    const stockDailyPnlData = getUnifiedDailyPnl();

    // Fetch all historical prices in concurrent batches
    const histData = {};
    for (let i = 0; i < codeList.length; i += 6) {
        const batch = codeList.slice(i, i + 6);
        await Promise.all(batch.map(async (code) => {
            histData[code] = await fetchHistoricalPrices(code);
        }));
    }

    // Collect all unique trading dates from histData
    const allDates = new Set();
    Object.values(histData).forEach(priceMap => {
        Object.keys(priceMap).forEach(d => allDates.add(d));
    });

    const sortedDates = Array.from(allDates).sort();
    if (sortedDates.length === 0) {
        alert("데이터를 가져올 수 없습니다.");
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-rotate"></i> 손익업데이트';
        return;
    }

    const startFillDate = "2026-06-01";
    const datesToProcess = sortedDates.filter(d => d >= startFillDate);

    // Calculate daily PnL using holdings as of each specific date (preserving pre-trade history)
    datesToProcess.forEach(date => {
        const dateMatrix = typeof getHoldingsMatrixAsOfDate === 'function'
            ? getHoldingsMatrixAsOfDate(date)
            : curMatrix;

        let totalInvested = 0;
        let totalCurrentValue = 0;
        const items = {};

        codeList.forEach(code => {
            let qty = 0;
            let amt = 0;
            accounts.forEach(acc => {
                const slot = dateMatrix[code]?.[acc];
                if (slot && Number(slot.qty) > 0 && Number(slot.amt) > 0) {
                    qty += Number(slot.qty);
                    amt += Number(slot.amt);
                }
            });

            if (qty <= 0 || amt <= 0) return;

            let price = histData[code]?.[date];
            if (!price) {
                const earlierDates = sortedDates.filter(d => d <= date).sort((a, b) => b.localeCompare(a));
                for (const ed of earlierDates) {
                    if (histData[code]?.[ed]) {
                        price = histData[code][ed];
                        break;
                    }
                }
            }

            if (price) {
                const currentValue = price * qty;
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

        stockDailyPnlData[date] = {
            totalInvested,
            totalCurrentValue,
            totalPnl: totalCurrentValue - totalInvested,
            items
        };
    });

    localStorage.setItem('stockDailyPnlData', JSON.stringify(stockDailyPnlData));
    renderDailyPnl();

    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-rotate"></i> 손익업데이트';
});

renderDailyPnl();

document.getElementById('exportExcelBtn')?.addEventListener('click', () => {
    const table = document.querySelector('.table-container table');
    if (!table) return;
    
    // Create a clone of the table to manipulate for export (e.g., remove spans or formatting if necessary)
    const clonedTable = table.cloneNode(true);
    
    // Create worksheet
    const wb = XLSX.utils.table_to_book(clonedTable, {sheet: "일자별 손익", raw: true});
    
    // Format the date for the filename
    const today = new Date();
    const dateStr = today.getFullYear() + String(today.getMonth() + 1).padStart(2, '0') + String(today.getDate()).padStart(2, '0');
    
    // Save file
    XLSX.writeFile(wb, `일자별_손익_${dateStr}.xlsx`);
});
