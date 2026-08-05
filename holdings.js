const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

const loadHoldings = () => {
    try {
        return getUnifiedMatrix();
    } catch (e) {
        return {};
    }
};

const saveHoldings = (data) => {
    const stockM = {};
    const etfM = {};
    for (const code in data) {
        if (typeof etfDict !== 'undefined' && etfDict[code]) {
            etfM[code] = data[code];
        } else if (typeof stockDict !== 'undefined' && stockDict[code]) {
            stockM[code] = data[code];
        } else {
            // fallback
            stockM[code] = data[code];
        }
    }
    localStorage.setItem('stockHoldingsMatrix', JSON.stringify(stockM));
    localStorage.setItem('holdingsMatrix', JSON.stringify(etfM));
};

const renderHoldings = () => {
    let data = loadHoldings();
    
    // Seeding is now handled globally in stock_dict.js
    
    
    const tbody = document.getElementById('holdingsTableBody');
    tbody.innerHTML = '';
    
    // Calculate totalAmt for sorting
    const getCodeTotal = (code, dMap) => {
        const d = dMap[code];
        if (!d) return 0;
        let amt = 0;
        const accounts = ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];
        accounts.forEach(acc => {
            if (d[acc] && Number(d[acc].amt) > 0) amt += Number(d[acc].amt);
        });
        return amt;
    };
    
    
    let codes = Object.keys(unifiedDict);
    
    codes.sort((a, b) => {
        let valA = 0;
        let valB = 0;
        
        if (currentSort.field === 'total') {
            valA = getCodeTotal(a, data);
            valB = getCodeTotal(b, data);
        } else if (currentSort.field && currentSort.acc) {
            if (currentSort.field === 'avgPrice') {
                const getAvgVal = (d, acc) => d && d[acc] ? (d[acc].avgPrice || (d[acc].qty > 0 ? d[acc].amt / d[acc].qty : 0)) : 0;
                valA = Number(getAvgVal(data[a], currentSort.acc));
                valB = Number(getAvgVal(data[b], currentSort.acc));
            } else {
                const rowA = data[a] && data[a][currentSort.acc] ? (data[a][currentSort.acc][currentSort.field] || 0) : 0;
                const rowB = data[b] && data[b][currentSort.acc] ? (data[b][currentSort.acc][currentSort.field] || 0) : 0;
                valA = Number(rowA);
                valB = Number(rowB);
            }
        } else {
            // Default sort by total descending
            valA = getCodeTotal(a, data);
            valB = getCodeTotal(b, data);
            return valB - valA;
        }
        
        return (valA - valB) * currentSort.direction;
    });
    
    
    codes.forEach((code, i) => {
        const name = unifiedDict[code];
        const raw = data[code] || {};
        const dc = raw.dc || {qty: '', amt: ''};
        const irp = raw.irp || {qty: '', amt: ''};
        const isa = raw.isa || {qty: '', amt: ''};
        const pension = raw.pension || {qty: '', amt: ''};
        const yuanta = raw.yuanta || {qty: '', amt: ''};
        const kiwoom = raw.kiwoom || {qty: '', amt: ''};
        const shinhan = raw.shinhan || {qty: '', amt: ''};
        const getVal = (v) => (v === undefined || v === null || isNaN(v)) ? '' : v;
        const getAvg = (accData) => {
            if (accData.avgPrice !== undefined && accData.avgPrice !== '') return accData.avgPrice;
            if (accData.qty > 0 && accData.amt > 0) return Math.round(accData.amt / accData.qty);
            return '';
        };
        const total = getCodeTotal(code, data);
        
        let totalQty = 0;
        const accounts = ['dc', 'irp', 'isa', 'pension', 'yuanta', 'kiwoom', 'shinhan'];
        accounts.forEach(acc => {
            if (raw[acc] && raw[acc].qty > 0) totalQty += raw[acc].qty;
        });
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight:600; text-align: left; padding-left: 15px; position: sticky; left: 0; background: #fff; z-index: 1;">${i+1}. ${name}</td>
            <td style="font-size: 12px; color: #64748b; background: #fff;">${code}</td>
            <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="dc" data-field="qty" value="${getVal(dc.qty)}"></td>
            <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="dc" data-field="avgPrice" value="${getAvg(dc)}"></td>
            
            <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="irp" data-field="qty" value="${getVal(irp.qty)}"></td>
            <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="irp" data-field="avgPrice" value="${getAvg(irp)}"></td>
            
            <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="isa" data-field="qty" value="${getVal(isa.qty)}"></td>
            <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="isa" data-field="avgPrice" value="${getAvg(isa)}"></td>
            
            <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="pension" data-field="qty" value="${getVal(pension.qty)}"></td>
            <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="pension" data-field="avgPrice" value="${getAvg(pension)}"></td>
            
            <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="yuanta" data-field="qty" value="${getVal(yuanta.qty)}"></td>
            <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="yuanta" data-field="avgPrice" value="${getAvg(yuanta)}"></td>
            
            <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="kiwoom" data-field="qty" value="${getVal(kiwoom.qty)}"></td>
            <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="kiwoom" data-field="avgPrice" value="${getAvg(kiwoom)}"></td>
            
            <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="shinhan" data-field="qty" value="${getVal(shinhan.qty)}"></td>
            <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="shinhan" data-field="avgPrice" value="${getAvg(shinhan)}"></td>
            
            <td style="border-left: 1px solid rgba(0,0,0,0.1); font-weight:600;">${totalQty > 0 ? formatCurrency(totalQty) : '-'}</td>
            <td style="font-weight:600; color:#2563eb;">${total > 0 ? formatCurrency(total) : '-'}</td>
        `;
        tbody.appendChild(tr);
    });
    
    // Add event listeners
    document.querySelectorAll('.grid-input').forEach(input => {
        input.addEventListener('input', (e) => {
            const code = e.target.dataset.code;
            const acc = e.target.dataset.acc;
            const row = e.target.closest('tr');
            const qtyInput = row.querySelector(`input[data-acc="${acc}"][data-field="qty"]`);
            const avgInput = row.querySelector(`input[data-acc="${acc}"][data-field="avgPrice"]`);
            
            const qtyVal = parseInt(qtyInput.value, 10);
            const avgVal = parseInt(avgInput.value, 10);
            
            const currentData = loadHoldings();
            if(!currentData[code]) currentData[code] = {};
            if(!currentData[code][acc]) currentData[code][acc] = {};
            
            currentData[code][acc].qty = isNaN(qtyVal) ? '' : qtyVal;
            currentData[code][acc].avgPrice = isNaN(avgVal) ? '' : avgVal;
            
            if (!isNaN(qtyVal) && !isNaN(avgVal) && qtyVal > 0) {
                currentData[code][acc].amt = qtyVal * avgVal;
            } else {
                currentData[code][acc].amt = '';
            }
            
            saveHoldings(currentData);
            
            // Live update total
            const newTotal = getCodeTotal(code, currentData);
            document.getElementById(`total_${code}`).innerHTML = newTotal > 0 ? formatCurrency(newTotal) : '-';
        });
    });
};

document.addEventListener('DOMContentLoaded', renderHoldings);

let currentSort = { field: null, acc: null, direction: -1 };

function handleSort(e) {
    const th = e.currentTarget;
    const field = th.dataset.sort;
    const acc = th.dataset.acc;

    if (currentSort.field === field && currentSort.acc === acc) {
        currentSort.direction *= -1;
    } else {
        currentSort.field = field;
        currentSort.acc = acc;
        currentSort.direction = -1; // Default to descending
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

    renderHoldings();
}

document.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', handleSort);
});

document.getElementById('exportExcelBtn')?.addEventListener('click', () => {
    let csv = '\uFEFF'; // BOM for Excel encoding
    
    // Headers
    csv += '종목명 (종목코드),DC 수량,DC 평균단가,IRP 수량,IRP 평균단가,ISA 수량,ISA 평균단가,연금저축 수량,연금저축 평균단가,유안타 수량,유안타 평균단가,키움 수량,키움 평균단가,신한투자 수량,신한투자 평균단가,총 매입금액\n';
    
    // Rows
    const tbody = document.getElementById('holdingsTableBody');
    const rows = tbody.querySelectorAll('tr');
    
    rows.forEach(tr => {
        if(tr.style.display === 'none') return;
        
        // Skip header rows
        if(tr.closest('thead')) return;
        
        const rowData = [];
        const firstTd = tr.querySelector('td');
        if (firstTd) {
            let name = firstTd.innerText.replace(/\n/g, ' ');
            if (name.includes(',')) name = `"${name}"`;
            rowData.push(name);
        } else {
            return;
        }
        
        const inputs = tr.querySelectorAll('input');
        inputs.forEach(input => {
            rowData.push(input.value || '0');
        });
        
        const totalTd = tr.querySelector('td[id^="total_"]');
        if (totalTd) {
            rowData.push(totalTd.innerText.replace(/,/g, ''));
        }
        
        if (rowData.length > 0) {
            csv += rowData.join(',') + '\n';
        }
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    const dateStr = new Date().toISOString().slice(0,10);
    link.setAttribute('download', `보유현황_${dateStr}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});
