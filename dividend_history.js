document.addEventListener('DOMContentLoaded', () => {
    const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));
    const formatPercent = (value) => value.toFixed(2) + '%';
    
    // Parse value, removing commas
    const parseCurrency = (str) => {
        if (!str) return 0;
        const num = parseInt(str.toString().replace(/,/g, ''), 10);
        return isNaN(num) ? 0 : num;
    };
    
    const accountNames = typeof ACCOUNT_NAMES !== 'undefined' ? ACCOUNT_NAMES : {
        'dc': 'DC', 'irp': 'IRP', 'isa': 'ISA', 'pension': '연금저축',
        'yuanta': '유안타', 'kiwoom': '키움', 'shinhan': '신한투자'
    };

    let matrix = {};
    try {
        matrix = getUnifiedMatrix();
    } catch(e) {}

    let manualDividends = {};
    try {
        manualDividends = JSON.parse(localStorage.getItem('manualDividends')) || {};
    } catch(e) {}

    const now = new Date();
    const currentYear = now.getFullYear();
    const endYear = Math.max(2026, currentYear); // Always show at least up to 2026

    let months = [];
    for (let year = 2025; year <= endYear; year++) {
        let startM = (year === 2025) ? 3 : 1;
        for (let m = startM; m <= 12; m++) {
            const mStr = m.toString().padStart(2, '0');
            months.push(`${year}${mStr}`);
        }
    }

    const thead = document.getElementById('divHistoryHead');
    const tbody = document.getElementById('divHistoryBody');
    const tfoot = document.getElementById('divHistoryFoot');

    if (!thead || !tbody || !tfoot) return;

    const getArrow = (sortKey) => `<span class="sort-arrow"></span>`;

    let headHtml = '<tr>';
    headHtml += `<th class="sortable" data-sort="account" style="position: sticky; left: 0; top: 0; background: var(--bg-surface); z-index: 30; box-shadow: 2px 2px 5px -2px rgba(0,0,0,0.1);">계좌${getArrow('account')}</th>`;
    headHtml += `<th class="sortable" data-sort="name" style="position: sticky; left: 60px; top: 0; background: var(--bg-surface); z-index: 30; box-shadow: 2px 2px 5px -2px rgba(0,0,0,0.1); min-width: 150px;">상품명${getArrow('name')}</th>`;
    headHtml += `<th class="sortable" data-sort="rowTotal" style="position: sticky; left: 210px; top: 0; background: var(--bg-surface); z-index: 30; box-shadow: 2px 2px 5px -2px rgba(0,0,0,0.1); color: var(--accent-primary); min-width: 90px;">누적금액${getArrow('rowTotal')}</th>`;
    headHtml += `<th class="sortable" data-sort="ratio" style="position: sticky; left: 300px; top: 0; background: var(--bg-surface); z-index: 30; box-shadow: 2px 2px 5px -2px rgba(0,0,0,0.1); color: var(--text-green); min-width: 70px;">누적율${getArrow('ratio')}</th>`;
    
    months.forEach(m => {
        const shortM = m.substring(2);
        headHtml += `<th class="sortable" data-sort="m_${m}" style="position: sticky; top: 0; background: var(--bg-surface); z-index: 20; box-shadow: 0 2px 5px -2px rgba(0,0,0,0.1);">${shortM}<span class="sort-arrow"></span></th>`;
    });
    headHtml += '</tr>';
    thead.innerHTML = headHtml;


    // Build unique list of Account+ETF
    const accounts = typeof getAccountList === 'function'
        ? getAccountList()
        : ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];

    let rowsData = [];
    
    // Find all ETFs held in matrix
    accounts.forEach(acc => {
        const accLabel = accountNames[acc];
        Object.keys(matrix).forEach(code => {
            const mData = matrix[code];
            if (mData && mData[acc] && parseInt(mData[acc].qty) > 0) {
                const qty = parseInt(mData[acc].qty);
                const invested = parseFloat(mData[acc].amt) || 0;
                const itemName = unifiedDict[code] || code;
                const compositeKey = `${accLabel}_${itemName}`;
                
                let row = {
                    key: compositeKey,
                    account: accLabel,
                    name: itemName,
                    qty: qty,
                    invested: invested,
                    code: code,
                    monthly: {},
                    rowTotal: 0,
                    ratio: 0
                };
                rowsData.push(row);
            }
        });
    });

    // Also include any seeded or manual data that is NOT in current holdings
    const allKeys = new Set(rowsData.map(r => r.key));
    
    // Check seededDividends (from seed_data.js)
    if (typeof seededDividends !== 'undefined') {
        Object.keys(seededDividends).forEach(compKey => {
            if (!allKeys.has(compKey)) {
                // Split composite key. e.g. "DC_SOL 코리아고배당"
                const parts = compKey.split('_');
                const accLabel = parts[0];
                const itemName = parts.slice(1).join('_');
                
                // Strict filter: only include if itemName is a valid stock in unifiedDict
                const validStockNames = Object.values(unifiedDict);
                if (!validStockNames.includes(itemName) && itemName !== '기타') return;
                
                rowsData.push({
                    key: compKey,
                    account: accLabel,
                    name: itemName,
                    qty: 0,
                    invested: 0,
                    code: null,
                    monthly: {},
                    rowTotal: 0,
                    ratio: 0
                });
                allKeys.add(compKey);
            }
        });
    }

    // Check manualDividends
    Object.keys(manualDividends).forEach(compKey => {
        if (!allKeys.has(compKey)) {
            const parts = compKey.split('_');
            const accLabel = parts[0];
            const itemName = parts.slice(1).join('_');
            
            // Strict filter: only include if itemName is a valid stock in unifiedDict
            const validStockNames = Object.values(unifiedDict);
            if (!validStockNames.includes(itemName) && itemName !== '기타') return;

            rowsData.push({
                key: compKey,
                account: accLabel,
                name: itemName,
                qty: 0,
                invested: 0,
                code: null,
                monthly: {},
                rowTotal: 0,
                ratio: 0
            });
            allKeys.add(compKey);
        }
    });

    
    // Add "기타" (Other) for each account
    const accLabels = typeof getAccounts === 'function'
        ? getAccounts().map(a => a.label)
        : ['DC', 'IRP', 'ISA', '연금저축', '유안타', '키움', '신한투자'];
    accLabels.forEach(accLabel => {
        const itemName = '기타';
        const compKey = `${accLabel}_${itemName}`;
        if (!allKeys.has(compKey)) {
            rowsData.push({
                key: compKey,
                account: accLabel,
                name: itemName,
                qty: 0,
                invested: 0,
                code: null,
                monthly: {},
                rowTotal: 0,
                ratio: 0
            });
            allKeys.add(compKey);
        }
    });

    // Calculate Data
    let monthlyTotals = {};
    months.forEach(m => monthlyTotals[m] = 0);
    let overallTotal = 0;
    let overallInvested = 0;

    rowsData.forEach(row => {
        months.forEach(m => {
            let manualAmt = (manualDividends[row.key] || {})[m];
            let seededAmt = (typeof seededDividends !== 'undefined' && seededDividends[row.key]) ? seededDividends[row.key][m] : undefined;
            
            let autoAmt = 0;
            if (row.code && typeof UNIFIED_DIVIDEND_DATA !== 'undefined' && UNIFIED_DIVIDEND_DATA[row.code] && row.qty > 0) {
                UNIFIED_DIVIDEND_DATA[row.code].history.forEach(div => {
                    if (div.date && div.date.startsWith(`${m.substring(0,4)}-${m.substring(4,6)}`)) {
                        autoAmt += row.qty * div.amount;
                    }
                });
            }

            if (manualAmt !== undefined) {
                row.monthly[m] = manualAmt;
            } else if (m <= '202605') {
                row.monthly[m] = seededAmt || 0;
            } else {
                row.monthly[m] = autoAmt;
            }

            row.rowTotal += row.monthly[m];
            monthlyTotals[m] += row.monthly[m];
        });
        
        row.ratio = row.invested > 0 ? (row.rowTotal / row.invested) * 100 : 0;
        
        overallTotal += row.rowTotal;
        overallInvested += row.invested;
    });

    let overallRatio = overallInvested > 0 ? (overallTotal / overallInvested) * 100 : 0;

    // Sort by Cumulative Total (descending), then Account, then Item Name
    rowsData.sort((a, b) => {
        if (b.rowTotal !== a.rowTotal) return b.rowTotal - a.rowTotal;
        if (a.account !== b.account) return a.account.localeCompare(b.account);
        return a.name.localeCompare(b.name);
    });

    let currentSort = { field: null, direction: -1 };
    const renderTable = () => {

        if (currentSort.field) {
            rowsData.sort((a, b) => {
                let valA, valB;
                if (currentSort.field === 'account' || currentSort.field === 'name' || currentSort.field === 'rowTotal' || currentSort.field === 'ratio') {
                    valA = a[currentSort.field];
                    valB = b[currentSort.field];
                } else if (currentSort.field.startsWith('m_')) {
                    const m = currentSort.field.substring(2);
                    valA = a.monthly[m] || 0;
                    valB = b.monthly[m] || 0;
                }
                
                if (typeof valA === 'string' && typeof valB === 'string') {
                    return valA.localeCompare(valB) * currentSort.direction;
                }
                return (valA - valB) * currentSort.direction;
            });
        }
        
        let bodyHtml = '';
        rowsData.forEach(row => {
            bodyHtml += '<tr>';
            bodyHtml += `<td style="position: sticky; left: 0; background: var(--bg-surface); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1); font-weight: 600;">${row.account}</td>`;
            bodyHtml += `<td style="position: sticky; left: 60px; background: var(--bg-surface); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1); text-align: left;">${row.name}</td>`;
            
            const totalStr = row.rowTotal > 0 ? formatCurrency(row.rowTotal) : '';
            bodyHtml += `<td style="position: sticky; left: 210px; background: var(--bg-surface); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1); font-weight: bold; color: var(--accent-primary); text-align: right; min-width: 90px;" id="rowtotal_${row.key}">${totalStr}</td>`;
            
            const ratioStr = row.ratio > 0 ? formatPercent(row.ratio) : '';
            bodyHtml += `<td style="position: sticky; left: 300px; background: var(--bg-surface); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1); color: var(--text-green); text-align: right; min-width: 70px;" id="rowratio_${row.key}">${ratioStr}</td>`;
            
            months.forEach(m => {
                const val = row.monthly[m];
                bodyHtml += `<td contenteditable="true" data-key="${row.key}" data-month="${m}" class="editable-cell text-right" style="cursor: text;">${val > 0 ? formatCurrency(val) : ''}</td>`;
            });
            bodyHtml += '</tr>';
        });
        tbody.innerHTML = bodyHtml;

        // Render Footer
        let footHtml = '<tr>';
        footHtml += `<td style="position: sticky; left: 0; background: rgba(0,0,0,0.03); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1);">합계</td>`;
        footHtml += `<td style="position: sticky; left: 60px; background: rgba(0,0,0,0.03); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1);"></td>`;
        
        const oTotalStr = overallTotal > 0 ? formatCurrency(overallTotal) : '';
        footHtml += `<td style="position: sticky; left: 210px; background: rgba(0,0,0,0.03); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1); font-weight: bold; color: var(--accent-primary); text-align: right; min-width: 90px;" id="overall_total">${oTotalStr}</td>`;
        
        const oRatioStr = overallRatio > 0 ? formatPercent(overallRatio) : '';
        footHtml += `<td style="position: sticky; left: 300px; background: rgba(0,0,0,0.03); z-index: 10; box-shadow: 2px 0 5px -2px rgba(0,0,0,0.1); font-weight: bold; color: var(--text-green); text-align: right; min-width: 70px;" id="overall_ratio">${oRatioStr}</td>`;
        
        months.forEach(m => {
            const val = monthlyTotals[m];
            footHtml += `<td id="total_${m}" class="text-right" style="color: var(--accent-primary);">${val > 0 ? formatCurrency(val) : ''}</td>`;
        });
        footHtml += '</tr>';
        tfoot.innerHTML = footHtml;

        // Add event listeners for editable cells
        document.querySelectorAll('.editable-cell').forEach(cell => {
            cell.addEventListener('blur', (e) => {
                const target = e.target;
                const key = target.getAttribute('data-key');
                const m = target.getAttribute('data-month');
                const newVal = parseCurrency(target.innerText);
                
                // Format display nicely
                target.innerText = newVal > 0 ? formatCurrency(newVal) : '';

                if (!manualDividends[key]) {
                    manualDividends[key] = {};
                }
                
                manualDividends[key][m] = newVal;
                localStorage.setItem('manualDividends', JSON.stringify(manualDividends));
                
                // Show a quick visual indicator that it saved
                const oldColor = target.style.backgroundColor;
                target.style.backgroundColor = 'rgba(76, 175, 80, 0.2)'; // Light green
                target.style.transition = 'background-color 0.5s';
                setTimeout(() => {
                    target.style.backgroundColor = oldColor;
                }, 500);
                
                // Update internal rowData
                const row = rowsData.find(r => r.key === key);
                if (row) {
                    const oldVal = row.monthly[m];
                    row.monthly[m] = newVal;
                    
                    // Update totals
                    row.rowTotal = row.rowTotal - oldVal + newVal;
                    overallTotal = overallTotal - oldVal + newVal;
                    monthlyTotals[m] = monthlyTotals[m] - oldVal + newVal;

                    row.ratio = row.invested > 0 ? (row.rowTotal / row.invested) * 100 : 0;
                    overallRatio = overallInvested > 0 ? (overallTotal / overallInvested) * 100 : 0;

                    // Update UI Total cells
                    const rowTotalCell = document.getElementById(`rowtotal_${row.key}`);
                    if (rowTotalCell) {
                        rowTotalCell.innerHTML = row.rowTotal > 0 ? formatCurrency(row.rowTotal) : '';
                    }
                    const rowRatioCell = document.getElementById(`rowratio_${row.key}`);
                    if (rowRatioCell) {
                        rowRatioCell.innerHTML = row.ratio > 0 ? formatPercent(row.ratio) : '';
                    }

                    const overallTotalCell = document.getElementById('overall_total');
                    if (overallTotalCell) {
                        overallTotalCell.innerHTML = overallTotal > 0 ? formatCurrency(overallTotal) : '';
                    }
                    const overallRatioCell = document.getElementById('overall_ratio');
                    if (overallRatioCell) {
                        overallRatioCell.innerHTML = overallRatio > 0 ? formatPercent(overallRatio) : '';
                    }

                    const totalCell = document.getElementById(`total_${m}`);
                    if (totalCell) {
                        totalCell.innerText = monthlyTotals[m] > 0 ? formatCurrency(monthlyTotals[m]) : '';
                    }
                }
            });

            cell.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    cell.blur(); // Trigger blur to save
                }
            });
        });
    };

    renderTable();

    thead.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', (e) => {
            const field = e.currentTarget.dataset.sort;
            if (currentSort.field === field) {
                currentSort.direction *= -1;
            } else {
                currentSort.field = field;
                currentSort.direction = (field === 'account' || field === 'name') ? 1 : -1;
            }

            thead.querySelectorAll('th.sortable .sort-arrow').forEach(el => {
                el.className = 'sort-arrow';
                el.innerHTML = '';
            });

            const arrow = e.currentTarget.querySelector('.sort-arrow');
            if (arrow) {
                if (currentSort.direction === 1) {
                    arrow.className = 'sort-arrow asc';
                    arrow.innerHTML = '▲';
                } else {
                    arrow.className = 'sort-arrow desc';
                    arrow.innerHTML = '▼';
                }
            }

            renderTable();
        });
    });

    // Chart Logic
    const showChartBtn = document.getElementById('showChartBtn');
    const closeChartBtn = document.getElementById('closeChartBtn');
    const chartModal = document.getElementById('chartModal');
    let divChart = null;

    if (showChartBtn && chartModal) {
        showChartBtn.addEventListener('click', () => {
            chartModal.style.display = 'flex';
            
            // Format labels (YYYY-MM)
            const labels = months.map(m => `${m.substring(0,4)}-${m.substring(4,6)}`);
            const data = months.map(m => monthlyTotals[m] || 0);
            
            const ctx = document.getElementById('monthlyDividendChart');
            if (ctx) {
                if (divChart) {
                    divChart.destroy();
                }
                
                divChart = new Chart(ctx, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: '월별 배당금액',
                            data: data,
                            backgroundColor: 'rgba(16, 185, 129, 0.5)',
                            borderColor: 'rgba(16, 185, 129, 1)',
                            borderWidth: 1,
                            borderRadius: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: {
                                display: false
                            },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        return formatCurrency(context.raw) + '원';
                                    }
                                }
                            }
                        },
                        scales: {
                            y: {
                                beginAtZero: true,
                                ticks: {
                                    callback: function(value) {
                                        return formatCurrency(value) + '원';
                                    }
                                }
                            }
                        }
                    }
                });
            }
        });
        
        closeChartBtn.addEventListener('click', () => {
            chartModal.style.display = 'none';
        });
        
        // Close modal when clicking outside
        chartModal.addEventListener('click', (e) => {
            if (e.target === chartModal) {
                chartModal.style.display = 'none';
            }
        });
    }
});
