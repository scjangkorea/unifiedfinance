const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

const initDividendPage = () => {
    const grid = document.getElementById('divGrid');
    
    let matrix = {};
    try {
        matrix = getUnifiedMatrix();
    } catch(e) {}
    
    const qtyMap = {};
    const amtMap = {};
    
    Object.keys(matrix).forEach(code => {
        const d = matrix[code];
        let totalQty = 0;
        let totalAmt = 0;
        if (d.dc && d.dc.qty > 0) { totalQty += d.dc.qty; totalAmt += (d.dc.amt || 0); }
        if (d.irp && d.irp.qty > 0) { totalQty += d.irp.qty; totalAmt += (d.irp.amt || 0); }
        if (d.isa && d.isa.qty > 0) { totalQty += d.isa.qty; totalAmt += (d.isa.amt || 0); }
        if (d.pension && d.pension.qty > 0) { totalQty += d.pension.qty; totalAmt += (d.pension.amt || 0); }
        qtyMap[code] = totalQty;
        amtMap[code] = totalAmt;
    });

    if (!STOCK_STOCK_DIVIDEND_DATA || Object.keys(STOCK_STOCK_DIVIDEND_DATA).length === 0) {
        grid.innerHTML = '<div style="color: #64748b; padding: 20px;">배당금 데이터를 불러올 수 없습니다.</div>';
        return;
    }
    
    // Generate all months from 2025-01 to current month
    const now = new Date();
    const allMonths = [];
    let currYear = 2025;
    let currMonth = 1;
    const targetYear = now.getFullYear();
    const targetMonth = now.getMonth() + 1;
    
    while (currYear < targetYear || (currYear === targetYear && currMonth <= targetMonth)) {
        const mm = currMonth < 10 ? '0' + currMonth : currMonth;
        allMonths.push(`${currYear}-${mm}`);
        currMonth++;
        if (currMonth > 12) {
            currMonth = 1;
            currYear++;
        }
    }
    
    const sortedCodes = Object.keys(STOCK_STOCK_DIVIDEND_DATA).sort((a, b) => {
        const amtA = amtMap[a] || 0;
        const amtB = amtMap[b] || 0;
        return amtB - amtA;
    });
    
    // We only want to show cards for registered ETFs in STOCK_STOCK_DIVIDEND_DATA
    sortedCodes.forEach(code => {
        const etfInfo = STOCK_STOCK_DIVIDEND_DATA[code];
        
        // Ensure it's in our holdings or at least registered
        if (!unifiedDict[code]) return;
        
        // Filter history from 2025-01-01
        const history = etfInfo.history.filter(h => h.date >= '2025-01-01').sort((a,b) => a.date.localeCompare(b.date));
        
        // Calculate last month dividend total for this ETF
        const currentQty = qtyMap[code] || 0;
        let lastMonthTotal = 0;
        let lastDivPerShare = 0;
        let lastDivDate = '-';
        
        if (history.length > 0) {
            const lastRecord = history[history.length - 1];
            lastDivPerShare = lastRecord.amount;
            lastDivDate = lastRecord.date.substring(0, 7); // yyyy-mm
            lastMonthTotal = lastDivPerShare * currentQty;
        }

        const card = document.createElement('div');
        card.className = 'etf-card';
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        
        card.innerHTML = `
            <div class="etf-header" style="margin-bottom: 10px;">
                <div>
                    <div class="etf-title">${etfInfo.name}</div>
                    <div class="etf-code">${code}</div>
                </div>
            </div>
            
            <div style="flex: 1; min-height: 150px; position: relative;">
                <canvas id="divChart_${code}"></canvas>
            </div>
            
            <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid rgba(0,0,0,0.05);">
                <div style="display: flex; justify-content: space-between; font-size: 13px; color: #64748b; margin-bottom: 5px;">
                    <span>보유 수량</span>
                    <span style="font-weight: 600; color: #0f172a;">${formatCurrency(currentQty)}주</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 13px; color: #64748b; margin-bottom: 5px;">
                    <span>최근 배당(${lastDivDate})</span>
                    <span style="font-weight: 600; color: #0f172a;">1주당 ${formatCurrency(lastDivPerShare)}원</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(0,0,0,0.1);">
                    <span>총 배당 수령액</span>
                    <span class="text-green">+${formatCurrency(lastMonthTotal)}원</span>
                </div>
            </div>
        `;
        
        grid.appendChild(card);
        
        // Render Chart with unified months (fill 0 for missing months)
        const labels = allMonths;
        const data = allMonths.map(month => {
            const record = history.find(h => h.date.substring(0, 7) === month);
            return record ? record.amount : 0;
        });
        
        const ctx = document.getElementById(`divChart_${code}`).getContext('2d');
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: '1주당 배당금',
                    data: data,
                    backgroundColor: 'rgba(59, 130, 246, 0.8)',
                    borderRadius: 4
                }]
            },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    return formatCurrency(context.parsed.y) + '원';
                                }
                            }
                        }
                    },
                    scales: {
                        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
                        y: { border: { display: false }, ticks: { font: { size: 10 } } }
                    }
                }
            });
    });
};

document.addEventListener('DOMContentLoaded', initDividendPage);

