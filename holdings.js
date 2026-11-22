const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value));

const HOLDINGS_ACCOUNTS = [
    { key: 'dc', label: 'DC' },
    { key: 'irp', label: 'IRP' },
    { key: 'isa', label: 'ISA' },
    { key: 'pension', label: '연금저축' },
    { key: 'yuanta', label: '유안타' },
    { key: 'kiwoom', label: '키움' },
    { key: 'shinhan', label: '신한투자' }
];

let currentSort = { field: null, acc: null, direction: -1 };
let lastSortedCodes = [];

const loadHoldings = () => {
    try {
        return getUnifiedMatrix();
    } catch (e) {
        return {};
    }
};

const saveHoldings = (data) => {
    saveUnifiedMatrix(data);
};

const getCodeTotalAmt = (code, dMap) => {
    const d = dMap[code];
    if (!d) return 0;
    let amt = 0;
    HOLDINGS_ACCOUNTS.forEach(({ key }) => {
        if (d[key] && Number(d[key].amt) > 0) amt += Number(d[key].amt);
    });
    return amt;
};

const getCodeTotalQty = (code, dMap) => {
    const d = dMap[code];
    if (!d) return 0;
    let qty = 0;
    HOLDINGS_ACCOUNTS.forEach(({ key }) => {
        if (d[key] && Number(d[key].qty) > 0) qty += Number(d[key].qty);
    });
    return qty;
};

const getAccountAvgPrice = (accData) => {
    if (!accData) return '';
    if (accData.avgPrice !== undefined && accData.avgPrice !== '' && !isNaN(Number(accData.avgPrice))) {
        return Number(accData.avgPrice);
    }
    const qty = Number(accData.qty) || 0;
    const amt = Number(accData.amt) || 0;
    if (qty > 0 && amt > 0) return Math.round(amt / qty);
    return '';
};

const getSortedCodes = (data) => {
    const codes = Object.keys(unifiedDict);
    codes.sort((a, b) => {
        if (currentSort.field === 'name') {
            return (unifiedDict[a] || a).localeCompare(unifiedDict[b] || b, 'ko') * currentSort.direction;
        }

        let valA = 0;
        let valB = 0;

        if (currentSort.field === 'total') {
            valA = getCodeTotalAmt(a, data);
            valB = getCodeTotalAmt(b, data);
        } else if (currentSort.field === 'totalQty') {
            valA = getCodeTotalQty(a, data);
            valB = getCodeTotalQty(b, data);
        } else if (currentSort.field && currentSort.acc) {
            if (currentSort.field === 'avgPrice') {
                valA = Number(getAccountAvgPrice(data[a]?.[currentSort.acc])) || 0;
                valB = Number(getAccountAvgPrice(data[b]?.[currentSort.acc])) || 0;
            } else {
                valA = Number(data[a]?.[currentSort.acc]?.[currentSort.field]) || 0;
                valB = Number(data[b]?.[currentSort.acc]?.[currentSort.field]) || 0;
            }
        } else {
            // Default sort by total amount descending
            valA = getCodeTotalAmt(a, data);
            valB = getCodeTotalAmt(b, data);
            return valB - valA;
        }

        return (valA - valB) * currentSort.direction;
    });
    return codes;
};

const renderHoldings = () => {
    const data = loadHoldings();
    const tbody = document.getElementById('holdingsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const codes = getSortedCodes(data);
    lastSortedCodes = codes;

    const getVal = (v) => (v === undefined || v === null || v === '' || isNaN(Number(v))) ? '' : v;

    codes.forEach((code, i) => {
        const name = unifiedDict[code] || code;
        const raw = data[code] || {};
        const total = getCodeTotalAmt(code, data);
        const totalQty = getCodeTotalQty(code, data);

        const accountCells = HOLDINGS_ACCOUNTS.map(({ key }) => {
            const accData = raw[key] || { qty: '', amt: '' };
            return `
                <td style="border-left: 1px solid rgba(0,0,0,0.1); padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="${key}" data-field="qty" value="${getVal(accData.qty)}"></td>
                <td style="padding:0;"><input type="number" class="grid-input" data-code="${code}" data-acc="${key}" data-field="avgPrice" value="${getAccountAvgPrice(accData)}"></td>
            `;
        }).join('');

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight:600; text-align: left; padding-left: 15px; position: sticky; left: 0; background: #fff; z-index: 1;">${i + 1}. ${name}</td>
            <td style="font-size: 12px; color: #64748b; background: #fff;">${code}</td>
            ${accountCells}
            <td id="totalQty_${code}" style="border-left: 1px solid rgba(0,0,0,0.1); font-weight:600;">${totalQty > 0 ? formatCurrency(totalQty) : '-'}</td>
            <td id="total_${code}" style="font-weight:600; color:#2563eb;">${total > 0 ? formatCurrency(total) : '-'}</td>
        `;
        tbody.appendChild(tr);
    });

    // Live edit listeners
    document.querySelectorAll('.grid-input').forEach(input => {
        input.addEventListener('input', (e) => {
            const code = e.target.dataset.code;
            const acc = e.target.dataset.acc;
            const row = e.target.closest('tr');
            const qtyInput = row.querySelector(`input[data-acc="${acc}"][data-field="qty"]`);
            const avgInput = row.querySelector(`input[data-acc="${acc}"][data-field="avgPrice"]`);

            const qtyVal = parseInt(qtyInput.value, 10);
            const avgVal = parseFloat(avgInput.value);

            const currentData = loadHoldings();
            if (!currentData[code]) currentData[code] = {};
            if (!currentData[code][acc]) currentData[code][acc] = {};

            currentData[code][acc].qty = isNaN(qtyVal) ? '' : qtyVal;
            currentData[code][acc].avgPrice = isNaN(avgVal) ? '' : avgVal;

            if (!isNaN(qtyVal) && !isNaN(avgVal) && qtyVal > 0 && avgVal > 0) {
                currentData[code][acc].amt = Math.round(qtyVal * avgVal);
            } else {
                currentData[code][acc].amt = '';
            }

            saveHoldings(currentData);

            // Live update total quantity and total purchase amount
            const newTotalQty = getCodeTotalQty(code, currentData);
            const newTotalAmt = getCodeTotalAmt(code, currentData);
            const totalQtyEl = document.getElementById(`totalQty_${code}`);
            const totalAmtEl = document.getElementById(`total_${code}`);
            if (totalQtyEl) totalQtyEl.textContent = newTotalQty > 0 ? formatCurrency(newTotalQty) : '-';
            if (totalAmtEl) totalAmtEl.textContent = newTotalAmt > 0 ? formatCurrency(newTotalAmt) : '-';
        });
    });
};

function handleSort(e) {
    const th = e.currentTarget;
    const field = th.dataset.sort;
    const acc = th.dataset.acc || null;

    if (currentSort.field === field && currentSort.acc === acc) {
        currentSort.direction *= -1;
    } else {
        currentSort.field = field;
        currentSort.acc = acc;
        currentSort.direction = field === 'name' ? 1 : -1;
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

    renderHoldings();
}

const buildExportRows = () => {
    const data = loadHoldings();
    const codes = lastSortedCodes.length > 0 ? lastSortedCodes : getSortedCodes(data);

    const headers = ['종목명', '종목코드'];
    HOLDINGS_ACCOUNTS.forEach(({ label }) => {
        headers.push(`${label} 수량`, `${label} 평균단가`, `${label} 매입금액`);
    });
    headers.push('총매입수량', '총매입금액');

    const rows = [headers];

    const accTotalQty = {};
    const accTotalAmt = {};
    HOLDINGS_ACCOUNTS.forEach(({ key }) => {
        accTotalQty[key] = 0;
        accTotalAmt[key] = 0;
    });
    let grandTotalQty = 0;
    let grandTotalAmt = 0;

    codes.forEach(code => {
        const name = unifiedDict[code] || code;
        const raw = data[code] || {};
        const row = [name, code];

        let rowTotalQty = 0;
        let rowTotalAmt = 0;

        HOLDINGS_ACCOUNTS.forEach(({ key }) => {
            const accData = raw[key] || {};
            const qty = Number(accData.qty) > 0 ? Number(accData.qty) : 0;
            const avgRaw = getAccountAvgPrice(accData);
            const avgPrice = qty > 0 && avgRaw !== '' ? Number(avgRaw) : 0;
            const amt = qty > 0
                ? (Number(accData.amt) > 0 ? Math.round(Number(accData.amt)) : Math.round(qty * avgPrice))
                : 0;

            row.push(qty, avgPrice, amt);

            accTotalQty[key] += qty;
            accTotalAmt[key] += amt;
            rowTotalQty += qty;
            rowTotalAmt += amt;
        });

        row.push(rowTotalQty, rowTotalAmt);
        grandTotalQty += rowTotalQty;
        grandTotalAmt += rowTotalAmt;
        rows.push(row);
    });

    // Summary row across all holdings & accounts
    const summaryRow = ['전체 합계', ''];
    HOLDINGS_ACCOUNTS.forEach(({ key }) => {
        summaryRow.push(accTotalQty[key], '', accTotalAmt[key]);
    });
    summaryRow.push(grandTotalQty, grandTotalAmt);
    rows.push(summaryRow);

    return rows;
};

const exportHoldingsExcel = () => {
    const rows = buildExportRows();
    const dateStr = typeof getLocalDateStr === 'function'
        ? getLocalDateStr()
        : new Date().toISOString().slice(0, 10);

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(rows);

        // Apply integer comma format (#,##0) to all numeric cells
        const range = XLSX.utils.decode_range(ws['!ref']);
        for (let R = 1; R <= range.e.r; R++) {
            for (let C = 2; C <= range.e.c; C++) {
                const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                const cell = ws[cellRef];
                if (cell && typeof cell.v === 'number') {
                    cell.z = '#,##0';
                }
            }
        }

        // Column widths for clean viewing in Excel
        const cols = [{ wch: 28 }, { wch: 10 }];
        HOLDINGS_ACCOUNTS.forEach(() => {
            cols.push({ wch: 12 }, { wch: 13 }, { wch: 16 });
        });
        cols.push({ wch: 14 }, { wch: 18 });
        ws['!cols'] = cols;

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, '보유현황');
        XLSX.writeFile(wb, `보유현황_${dateStr}.xlsx`);
        return;
    }

    // Fallback to UTF-8 BOM CSV if SheetJS CDN is unavailable
    const escapeCsv = (val) => {
        const str = val === null || val === undefined ? '' : String(val);
        return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const csv = '\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `보유현황_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', handleSort);
    });

    const exportBtn = document.getElementById('exportExcelBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportHoldingsExcel);
    }

    renderHoldings();
});
