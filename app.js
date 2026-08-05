const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));
const grid = document.getElementById('etfGrid');
const timeframeSelect = document.getElementById('timeframeSelect');

const globalEtfData = {};
const chartInstances = {};

const fetchNaverFinance = (code) => {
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
            resolve(data);
        };
        const script = document.createElement('script');
        script.src = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=20250101&endTime=${new Date().toISOString().slice(0,10).replace(/-/g,'')}&timeframe=day&_callback=${callbackName}`;
        script.onerror = () => { clearTimeout(timeout); resolve(null); };
        document.body.appendChild(script);
    });
};

const getFilteredData = (dates, prices, timeframe) => {
    if (timeframe === 'all' || dates.length === 0) return { dates, prices };
    
    const latestDateStr = dates[dates.length - 1];
    if (!latestDateStr) return { dates, prices };
    
    const latestDate = new Date(`${latestDateStr.substring(0,4)}-${latestDateStr.substring(4,6)}-${latestDateStr.substring(6,8)}`);
    let cutoffDate = new Date(latestDate);
    
    if (timeframe === '3m') {
        cutoffDate.setMonth(cutoffDate.getMonth() - 3);
    } else if (timeframe === '1m') {
        cutoffDate.setMonth(cutoffDate.getMonth() - 1);
    } else if (timeframe === '1w') {
        cutoffDate.setDate(cutoffDate.getDate() - 7);
    }
    
    const cutoffStr = cutoffDate.toISOString().slice(0,10).replace(/-/g, '');
    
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
    
    // Calculate average price from matrix
    let matrix = {};
    try {
        matrix = getUnifiedMatrix() || {};
    } catch(e) {}
    
    let avgPrice = null;
    const d = matrix[code];
    if (d) {
        let totalQty = 0;
        let totalAmt = 0;
        const accounts = ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];
        accounts.forEach(acc => {
            if (d[acc] && Number(d[acc].qty) > 0 && Number(d[acc].amt) > 0) {
                totalQty += Number(d[acc].qty);
                totalAmt += Number(d[acc].amt);
            }
        });
        if (totalQty > 0) {
            avgPrice = totalAmt / totalQty;
        }
    }

    const { dates, prices } = getFilteredData(raw.dates, raw.prices, timeframeSelect.value);
    let currentPrice = raw.prices[raw.prices.length - 1] || 0;
    
    // Base diff on average price if user holds the ETF, otherwise fallback to timeframe logic
    let startPrice = avgPrice ? avgPrice : (prices.length > 0 ? prices[0] : currentPrice);
    
    if (!avgPrice && timeframeSelect.value === 'all' && raw.prices.length > 1) {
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
        changeDiv.innerHTML = currentPrice > 0 ? `<i class="fa-solid ${isUp ? 'fa-caret-up' : 'fa-caret-down'}"></i> ${signStr}${formatCurrency(Math.round(Math.abs(diff)))}원(${signStr}${Math.round(diffPct)}%)` : '-';
    }
    
    if (chartInstances[code]) {
        chartInstances[code].destroy();
    }
    
    if (prices.length > 0) {
        const ctx = document.getElementById(`chart_${code}`).getContext('2d');
        const color = isUp ? '#ef4444' : '#3b82f6';
        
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
                        backgroundColor: isUp ? 'rgba(239, 68, 68, 0.1)' : 'rgba(59, 130, 246, 0.1)'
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
                                return unifiedDict[code] + ' (' + dateStr.substring(0,4) + '-' + dateStr.substring(4,6) + '-' + dateStr.substring(6,8) + ')';
                            },
                            label: (context) => {
                                return context.dataset.label + ': ' + formatCurrency(context.parsed.y) + '원';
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

const initDashboard = async () => {
    let matrix = {};
    try {
        matrix = getUnifiedMatrix() || {};
    } catch(e) {}
    
    const getCodeTotal = (code) => {
        const d = matrix[code];
        if (!d) return 0;
        let amt = 0;
        
        const accounts = ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];
        accounts.forEach(acc => {
            if (d[acc] && Number(d[acc].amt) > 0) {
                amt += Number(d[acc].amt);
            }
        });
        return amt;
    };
    
    const codes = Object.keys(unifiedDict).sort((a, b) => getCodeTotal(b) - getCodeTotal(a));
    grid.innerHTML = '';
    
    // Build initial DOM structure for all cards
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
    
    // Fetch data and populate
    for (const code of codes) {
        const data = await fetchNaverFinance(code);
        if (data && data.length > 1) {
            const dates = data.slice(1).map(row => row[0]);
            const prices = data.slice(1).map(row => parseInt(row[4], 10));
            globalEtfData[code] = { dates, prices };
            
            const currentPrice = prices[prices.length - 1];
            document.getElementById(`price_${code}`).innerHTML = formatCurrency(currentPrice) + '원';
            
            updateCard(code);
        } else {
            document.getElementById(`price_${code}`).innerHTML = '<span style="font-size:14px;color:var(--text-muted)">데이터 로드 실패</span>';
        }
    }

    // Compute total returns summary
    let totalInvested = 0;
    let totalCurrent = 0;
    
    // First from matrix
    for (const code of codes) {
        let qty = 0;
        let inv = 0;
        const m = matrix[code];
        if (m) {
            ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'].forEach(acc => {
                if (m[acc]) {
                    qty += (parseInt(m[acc].qty) || 0);
                    inv += (parseFloat(m[acc].amt) || 0);
                }
            });
        }
        
        // Also check old etfHoldings if missing in matrix
        if (qty === 0 && inv === 0) {
            try {
                const oldHoldings = JSON.parse(localStorage.getItem('etfHoldings')) || [];
                const oldH = oldHoldings.find(h => h.code === code);
                if (oldH) {
                    qty = parseInt(oldH.quantity) || 0;
                    inv = parseFloat(oldH.amount) || 0;
                }
            } catch(e) {}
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
        const colorClass = totalPnl > 0 ? 'text-green' : (totalPnl < 0 ? 'text-red' : '');
        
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

initDashboard();
// ETF Search Logic
let fullEtfList = [];
fetch('etf_list.json')
    .then(res => res.json())
    .then(data => {
        fullEtfList = data;
        const datalist = document.getElementById('etfDatalist');
        if (datalist) {
            data.forEach(item => {
                const option = document.createElement('option');
                option.value = `${item.itemname} (${item.itemcode})`;
                datalist.appendChild(option);
            });
        }
    })
    .catch(e => console.error('Failed to load etf_list.json', e));

const addEtfBtn = document.getElementById('addEtfBtn');
const etfSearchInput = document.getElementById('etfSearchInput');

if (addEtfBtn && etfSearchInput) {
    addEtfBtn.addEventListener('click', () => {
        const val = etfSearchInput.value.trim();
        if (!val) return;
        
        let code = val;
        const match = val.match(/\(([A-Za-z0-9]+)\)$/);
        if (match) {
            code = match[1];
        } else {
            const found = fullEtfList.find(e => e.itemcode === val || e.itemname === val);
            if (found) code = found.itemcode;
        }
        
        const etfInfo = fullEtfList.find(e => e.itemcode === code);
        if (!etfInfo) {
            alert('ETF를 찾을 수 없습니다. 다시 검색해 주세요.');
            return;
        }
        
        const customEtfs = JSON.parse(localStorage.getItem('customEtfs')) || {};
        if (customEtfs[code] || unifiedDict[code]) {
            alert('이미 등록된 ETF입니다.');
            return;
        }
        customEtfs[code] = etfInfo.itemname;
        localStorage.setItem('customEtfs', JSON.stringify(customEtfs));
        unifiedDict[code] = etfInfo.itemname;
        
        // Handle holding data if provided
        const accountSel = document.getElementById('etfAccountSelect');
        const qtyInp = document.getElementById('etfQtyInput');
        const avgPriceInp = document.getElementById('etfAvgPriceInput');
        
        if (accountSel && qtyInp && avgPriceInp) {
            const acc = accountSel.value;
            const qty = parseInt(qtyInp.value, 10);
            const avgPrice = parseFloat(avgPriceInp.value);
            
            if (!isNaN(qty) && qty > 0 && !isNaN(avgPrice) && avgPrice > 0) {
                let matrix = getUnifiedMatrix() || {};
                if (!matrix[code]) {
                    matrix[code] = { dc: {qty:'', amt:''}, irp: {qty:'', amt:''}, isa: {qty:'', amt:''}, pension: {qty:'', amt:''}, yuanta: {qty:'', amt:''}, kiwoom: {qty:'', amt:''}, shinhan: {qty:'', amt:''} };
                }
                const amt = Math.round(qty * avgPrice);
                matrix[code][acc] = { qty: qty, amt: amt };
                localStorage.setItem('stockHoldingsMatrix', JSON.stringify(matrix));
            }
        }
        
        alert(`${etfInfo.itemname} 종목이 추가되었습니다!`);
        etfSearchInput.value = '';
        if(qtyInp) qtyInp.value = '';
        if(avgPriceInp) avgPriceInp.value = '';
        initDashboard(); // Re-render dashboard
    });
}
