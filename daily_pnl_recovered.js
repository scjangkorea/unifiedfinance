const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

let chartInstance = null;

const fetchHistoricalPrices = (code) => {
    return new Promise((resolve) => {
        const callbackName = 'jsonp_hist_' + code + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
        const timeout = setTimeout(() => {
            if (window[callbackName]) {
                delete window[callbackName];
                resolve({});
            }
        }, 3000);

        window[callbackName] = (data) => {
            clearTimeout(timeout);
            delete window[callbackName];
            if (script.parentNode) script.parentNode.removeChild(script);
            if(data && data.length > 1) {
                const result = {};
                for(let i=1; i<data.length; i++) {
                    const dateStr = data[i][0];
                    if (dateStr.length === 8) {
                        const formattedDate = `${dateStr.slice(0,4)}-${dateStr.slice(4,6)}-${dateStr.slice(6,8)}`;
                        result[formattedDate] = parseInt(data[i][4], 10);
                    }
                }
                resolve(result);
            } else {
                resolve({});
            }
        };
        const script = document.createElement('script');
        script.src = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=20250101&endTime=${new Date().toISOString().slice(0,10).replace(/-/g,'')}&timeframe=day&_callback=${callbackName}`;
        script.onerror = () => { clearTimeout(timeout); resolve({}); };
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
    const stockDailyPnlData = getUnifiedDailyPnl();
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

    let headHtml = '<tr><th style="position: sticky; left: 0; background: var(--bg-surface); z-index: 20; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1);">종목명</th><th>총매입금액</th>';
    dates.forEach(date => {
        headHtml += `<th>${date.substring(5).replace('-', '/')}</th>`;
    });
    headHtml += '</tr>';
    thead.innerHTML = headHtml;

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
        const amtA = (stockDailyPnlData[latestDate].items[a] || { amount: 0 }).amount;
        const amtB = (stockDailyPnlData[latestDate].items[b] || { amount: 0 }).amount;
        return amtB - amtA;
    });

    sortedCodes.forEach(code => {
        const name = allEtfs[code];
        const latestItem = stockDailyPnlData[latestDate].items[code] || { amount: 0 };
        
        let rowHtml = `<tr><td style="text-align:left; font-weight:600; position: sticky; left: 0; background: var(--bg-surface); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1);">${name}</td>`;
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

    renderChart(dates, stockDailyPnlData);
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
                    ticks: { color: '#10b981', callback: (value) => new Intl.NumberFormat('ko-KR', { notation: "compact" }).format(value) + '원' }
                },
                y: {
                    type: 'linear', position: 'right',
                    grid: { drawOnChartArea: false },
                    ticks: { color: '#38bdf8', callback: (value) => new Intl.NumberFormat('ko-KR', { notation: "compact" }).format(value) + '원' }
                }
            },
            interaction: { mode: 'nearest', axis: 'x', intersect: false }
        }
    });
};

document.getElementById('updateDailyBtn').addEventListener('click', async () => {
    const btn = document.getElementById('updateDailyBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 업데이트 중...';
    
    let matrix = {};
    try {
        matrix = getUnifiedMatrix();
    } catch(e) {}
    
    const holdings = [];
    
    Object.keys(matrix).forEach(code => {
        const d = matrix[code];
        let totalQty = 0;
        let totalAmt = 0;
        if (d.dc && d.dc.qty > 0 && d.dc.amt > 0) { totalQty += d.dc.qty; totalAmt += d.dc.amt; }
        if (d.irp && d.irp.qty > 0 && d.irp.amt > 0) { totalQty += d.irp.qty; totalAmt += d.irp.amt; }
        if (d.isa && d.isa.qty > 0 && d.isa.amt > 0) { totalQty += d.isa.qty; totalAmt += d.isa.amt; }
        if (d.pension && d.pension.qty > 0 && d.pension.amt > 0) { totalQty += d.pension.qty; totalAmt += d.pension.amt; }
        if (totalQty > 0) holdings.push({ code, quantity: totalQty, amount: totalAmt });
    });
    
    holdings.sort((a, b) => b.amount - a.amount);
    
    if (holdings.length === 0) {
        alert("보유 종목이 없습니다. 먼저 보유현황을 등록해주세요.");
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-rotate"></i> 손익업데이트';
        return;
    }

    const stockDailyPnlData = getUnifiedDailyPnl();
    
    // Fetch all historical prices for holdings
    const histData = {};
    for (const item of holdings) {
        histData[item.code] = await fetchHistoricalPrices(item.code);
    }
    
    // Collect all unique dates from histData
    const allDates = new Set();
    Object.values(histData).forEach(priceMap => {
        Object.keys(priceMap).forEach(d => allDates.add(d));
    });
    
    const sortedDates = Array.from(allDates).sort();
    if(sortedDates.length === 0) {
        alert("데이터를 가져올 수 없습니다.");
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-rotate"></i> 손익업데이트';
        return;
    }
    
    // Fill gaps from June 1st 2026
    const startFillDate = "2026-06-01";
    let datesToProcess = sortedDates.filter(d => d >= startFillDate);
    
    datesToProcess.forEach(date => {
        // Skip if this date is already calculated and saved in localStorage
        // This ensures past saved data is never overwritten automatically
        if (stockDailyPnlData[date]) {
            return;
        }

        let totalInvested = 0;
        let totalCurrentValue = 0;
        const items = {};
        
        holdings.forEach(item => {
            // Find price for this date, or fallback to the closest previous date
            let checkDate = date;
            let price = histData[item.code][checkDate];
            if (!price) {
                // Find previous closest price
                const earlierDates = sortedDates.filter(d => d <= date).sort((a,b)=>b.localeCompare(a));
                for(const ed of earlierDates) {
                    if (histData[item.code][ed]) {
                        price = histData[item.code][ed];
                        break;
                    }
                }
            }
            
            if (price) {
                const currentValue = price * item.quantity;
                const pnl = currentValue - item.amount;
                totalInvested += item.amount;
                totalCurrentValue += currentValue;
                items[item.code] = {
                    amount: item.amount,
                    quantity: item.quantity,
                    currentValue,
                    pnl,
                    pnlRate: (pnl / item.amount) * 100
                };
            }
        });
        
        if(Object.keys(items).length > 0) {
            stockDailyPnlData[date] = {
                totalInvested,
                totalCurrentValue,
                totalPnl: totalCurrentValue - totalInvested,
                items
            };
        }
    });

    localStorage.setItem('stockDailyPnlData', JSON.stringify(stockDailyPnlData));
    renderDailyPnl();
    
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-rotate"></i> 손익업데이트';
});

renderDailyPnl();

