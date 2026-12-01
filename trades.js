const formatCurrency = (value) => new Intl.NumberFormat('ko-KR').format(Math.round(value || 0));

let formType = 'BUY';
let selectedTickerCode = '';
let isNewTickerMode = false;
let editingTradeId = null;
let currentSort = { field: 'date', direction: -1 };
let extraEtfCatalog = [];

const showToast = (msg) => {
    const toast = document.getElementById('tradeToast');
    if (!toast) return;
    toast.textContent = msg;
    toast.style.display = 'block';
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
        toast.style.display = 'none';
    }, 3200);
};

const fetchNaverLatestPrice = (code) => {
    return new Promise((resolve) => {
        const callbackName = 'jsonp_tr_' + code + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);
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
        const tenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
        const startTime = getLocalDateCompact(tenDaysAgo);
        const endTime = getLocalDateCompact(now);

        script.src = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${startTime}&endTime=${endTime}&timeframe=day&_callback=${callbackName}`;
        script.onerror = () => finish(null);
        document.body.appendChild(script);
    });
};

const populateAccountSelectors = (preferredAcc = null) => {
    const accounts = getAccounts();
    const selForm = document.getElementById('selTradeAccount');
    const selFilter = document.getElementById('fltAccount');

    if (selForm) {
        const prev = preferredAcc || selForm.value || (accounts[0]?.key || 'shinhan');
        selForm.innerHTML = accounts.map(a => `<option value="${a.key}">${a.label}</option>`).join('') +
            `<option value="__NEW__">+ 신규 계좌 직접 입력...</option>`;
        if ([...selForm.options].some(o => o.value === prev)) {
            selForm.value = prev;
        }
    }

    if (selFilter) {
        const prevFlt = selFilter.value || 'all';
        selFilter.innerHTML = `<option value="all">전체 계좌</option>` +
            accounts.map(a => `<option value="${a.key}">${a.label}</option>`).join('');
        if ([...selFilter.options].some(o => o.value === prevFlt)) {
            selFilter.value = prevFlt;
        }
    }
};

const populateMonthFilter = () => {
    const fltMonth = document.getElementById('fltMonth');
    if (!fltMonth) return;
    const prev = fltMonth.value || 'all';

    const trades = getTradeHistory();
    const currentYm = getLocalDateStr().slice(0, 7);
    const monthsSet = new Set([currentYm]);
    trades.forEach(t => {
        if (t.date && t.date.length >= 7) {
            monthsSet.add(t.date.slice(0, 7));
        }
    });

    const sortedMonths = Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
    fltMonth.innerHTML = `<option value="all">전체 기간</option>` +
        sortedMonths.map(ym => {
            const [y, m] = ym.split('-');
            return `<option value="${ym}">${y}년 ${Number(m)}월</option>`;
        }).join('');

    if ([...fltMonth.options].some(o => o.value === prev)) {
        fltMonth.value = prev;
    }
};

const getHeldSlotForPreview = (code, acc) => {
    if (!code || !acc || acc === '__NEW__') return { qty: 0, amt: 0 };
    const dateVal = document.getElementById('inpTradeDate')?.value || getLocalDateStr();
    const sim = simulateTradeLedger({
        targetDate: dateVal,
        ignoreTradeId: editingTradeId
    });
    const slot = sim.matrix[code]?.[acc];
    return {
        qty: Number(slot?.qty) || 0,
        amt: Number(slot?.amt) || 0
    };
};

const renderTickerDropdown = (query = '') => {
    const menu = document.getElementById('tickerDropdownMenu');
    if (!menu) return;

    const acc = document.getElementById('selTradeAccount')?.value;
    const dateVal = document.getElementById('inpTradeDate')?.value || getLocalDateStr();
    const sim = simulateTradeLedger({ targetDate: dateVal, ignoreTradeId: editingTradeId });

    const allTickers = new Map();
    Object.keys(unifiedDict).forEach(code => {
        allTickers.set(code, unifiedDict[code]);
    });
    extraEtfCatalog.forEach(item => {
        if (item.itemcode && !allTickers.has(item.itemcode)) {
            allTickers.set(item.itemcode, item.itemname);
        }
    });

    const q = query.trim().toLowerCase();
    let entries = Array.from(allTickers.entries()).filter(([code, name]) => {
        if (!q) return true;
        return code.toLowerCase().includes(q) || String(name).toLowerCase().includes(q);
    });

    entries.sort((a, b) => {
        const qa = Number(sim.matrix[a[0]]?.[acc]?.qty) || 0;
        const qb = Number(sim.matrix[b[0]]?.[acc]?.qty) || 0;
        if ((qb > 0) !== (qa > 0)) return qb - qa;
        if (qb !== qa) return qb - qa;
        return String(a[1]).localeCompare(String(b[1]), 'ko');
    });

    const limited = entries.slice(0, 80);

    let html = limited.map(([code, name]) => {
        const slot = (acc && acc !== '__NEW__') ? sim.matrix[code]?.[acc] : null;
        const qty = Number(slot?.qty) || 0;
        const avg = qty > 0 ? Math.round((Number(slot.amt) || 0) / qty) : 0;
        const heldInfo = qty > 0
            ? `<span style="font-size: 11px; font-weight: 700; color: var(--accent-primary); background: rgba(59,130,246,0.1); padding: 2px 8px; border-radius: 999px;">보유 ${formatCurrency(qty)}주 · 평단 ${formatCurrency(avg)}원</span>`
            : `<span style="font-size: 11px; color: var(--text-muted);">미보유</span>`;

        return `
            <button type="button" class="ticker-dropdown-item" data-code="${code}" data-name="${name.replace(/"/g, '&quot;')}">
                <div>
                    <span style="font-weight: 600; color: var(--text-primary);">${name}</span>
                    <span style="font-size: 12px; color: var(--text-muted); margin-left: 4px;">(${code})</span>
                </div>
                ${heldInfo}
            </button>
        `;
    }).join('');

    html += `
        <button type="button" class="ticker-dropdown-item" data-code="__NEW__" style="color: var(--accent-primary); font-weight: 700; background: rgba(59,130,246,0.04);">
            <span><i class="fa-solid fa-plus"></i> 목록에 없는 신규 종목 직접 등록하기...</span>
        </button>
    `;

    menu.innerHTML = html;

    menu.querySelectorAll('.ticker-dropdown-item').forEach(btn => {
        btn.addEventListener('click', () => {
            const pick = btn.dataset.code;
            menu.style.display = 'none';

            if (pick === '__NEW__') {
                isNewTickerMode = true;
                selectedTickerCode = '';
                document.getElementById('inpTickerSearch').value = '+ 신규 종목 직접 입력';
                document.getElementById('selectedCodeLabel').textContent = '신규 등록';
                document.getElementById('newTickerBox').style.display = 'grid';
                document.getElementById('inpNewTickerCode').focus();
            } else {
                const pickName = btn.dataset.name || unifiedDict[pick] || pick;
                isNewTickerMode = false;
                selectedTickerCode = pick;
                if (!unifiedDict[pick]) {
                    addCustomTicker(pick, pickName);
                }
                document.getElementById('inpTickerSearch').value = `${pickName} (${pick})`;
                document.getElementById('selectedCodeLabel').textContent = pick;
                document.getElementById('newTickerBox').style.display = 'none';
            }
            updateLivePreview();
        });
    });
};

const updateTypeUI = () => {
    const buyBtn = document.getElementById('btnTypeBuy');
    const sellBtn = document.getElementById('btnTypeSell');
    if (formType === 'BUY') {
        buyBtn.className = 'trade-type-btn active-buy';
        sellBtn.className = 'trade-type-btn';
    } else {
        buyBtn.className = 'trade-type-btn';
        sellBtn.className = 'trade-type-btn active-sell';
    }
    updateLivePreview();
};

const updateLivePreview = () => {
    const previewEl = document.getElementById('liveCalcPreview');
    const maxBtn = document.getElementById('btnFillMaxQty');
    if (!previewEl) return;

    const acc = document.getElementById('selTradeAccount')?.value;
    const code = isNewTickerMode
        ? (document.getElementById('inpNewTickerCode')?.value || '').trim().toUpperCase()
        : selectedTickerCode;

    const qty = parseInt(document.getElementById('inpTradeQty')?.value, 10) || 0;
    const price = parseFloat(document.getElementById('inpTradePrice')?.value) || 0;

    const held = getHeldSlotForPreview(code, acc);
    const curQty = held.qty;
    const curAvg = curQty > 0 ? Math.round(held.amt / curQty) : 0;

    if (formType === 'SELL' && curQty > 0 && maxBtn) {
        maxBtn.style.display = 'inline';
        maxBtn.textContent = `전량 (${formatCurrency(curQty)}주)`;
        maxBtn.onclick = () => {
            document.getElementById('inpTradeQty').value = curQty;
            updateLivePreview();
        };
    } else if (maxBtn) {
        maxBtn.style.display = 'none';
    }

    if (!code) {
        previewEl.innerHTML = '종목을 선택하면 현재 보유수량과 예상 평단가·실현손익이 미리 계산됩니다.';
        return;
    }

    if (qty <= 0 || price <= 0) {
        previewEl.innerHTML = `선택 계좌 현재 보유: <b>${formatCurrency(curQty)}주</b> (평단가 ${formatCurrency(curAvg)}원)`;
        return;
    }

    const tradeAmt = Math.round(qty * price);
    if (formType === 'BUY') {
        const nextQty = curQty + qty;
        const nextAvg = Math.round((held.amt + tradeAmt) / nextQty);
        previewEl.innerHTML = `총 매수금액 <b>${formatCurrency(tradeAmt)}원</b> · 매수 후 보유 <b style="color:var(--accent-primary);">${formatCurrency(nextQty)}주</b> (예상 평단가 <b>${formatCurrency(nextAvg)}원</b>)`;
    } else {
        if (qty > curQty) {
            previewEl.innerHTML = `<span class="change-down" style="font-weight:700;"><i class="fa-solid fa-triangle-exclamation"></i> 보유수량 초과 (매도 가능: ${formatCurrency(curQty)}주)</span>`;
            return;
        }
        const costRemoved = qty === curQty ? held.amt : Math.round(held.amt * (qty / curQty));
        const rPnl = tradeAmt - costRemoved;
        const rRate = costRemoved > 0 ? (rPnl / costRemoved) * 100 : 0;
        const sign = rPnl >= 0 ? '+' : '';
        const cls = rPnl >= 0 ? 'change-up' : 'change-down';
        previewEl.innerHTML = `총 매도금액 <b>${formatCurrency(tradeAmt)}원</b> · 기존 평단가 ${formatCurrency(curAvg)}원 유지 · 예상 실현손익 <b class="${cls}">${sign}${formatCurrency(rPnl)}원 (${sign}${rRate.toFixed(2)}%)</b>`;
    }
};

const getFilteredEnrichedTrades = () => {
    const sim = simulateTradeLedger();
    const accNames = getAccountNames();

    const fltMonth = document.getElementById('fltMonth')?.value || 'all';
    const fltStart = document.getElementById('fltStartDate')?.value || '';
    const fltEnd = document.getElementById('fltEndDate')?.value || '';
    const fltAcc = document.getElementById('fltAccount')?.value || 'all';
    const fltType = document.getElementById('fltType')?.value || 'all';
    const kw = (document.getElementById('fltKeyword')?.value || '').trim().toLowerCase();

    const filtered = sim.enrichedTrades.filter(t => {
        if (fltMonth !== 'all' && !String(t.date).startsWith(fltMonth)) return false;
        if (fltStart && String(t.date) < fltStart) return false;
        if (fltEnd && String(t.date) > fltEnd) return false;
        if (fltAcc !== 'all' && t.account !== fltAcc) return false;
        if (fltType !== 'all' && t.type !== fltType) return false;
        if (kw) {
            const itemName = (unifiedDict[t.code] || t.code).toLowerCase();
            const accLabel = (accNames[t.account] || t.account).toLowerCase();
            const memo = (t.memo || '').toLowerCase();
            if (!itemName.includes(kw) && !t.code.toLowerCase().includes(kw) && !accLabel.includes(kw) && !memo.includes(kw)) {
                return false;
            }
        }
        return true;
    });

    filtered.sort((a, b) => {
        const dir = currentSort.direction;
        switch (currentSort.field) {
            case 'account':
                return (accNames[a.account] || a.account).localeCompare(accNames[b.account] || b.account, 'ko') * dir;
            case 'name':
                return (unifiedDict[a.code] || a.code).localeCompare(unifiedDict[b.code] || b.code, 'ko') * dir;
            case 'type':
                return a.type.localeCompare(b.type) * dir;
            case 'qty':
                return (a.qty - b.qty) * dir;
            case 'price':
                return (a.price - b.price) * dir;
            case 'tradeAmt':
                return (a.tradeAmt - b.tradeAmt) * dir;
            case 'realizedPnl': {
                const pa = a.realizedPnl === null ? -Infinity : a.realizedPnl;
                const pb = b.realizedPnl === null ? -Infinity : b.realizedPnl;
                return (pa - pb) * dir;
            }
            case 'date':
            default: {
                const cmp = String(a.date).localeCompare(String(b.date));
                if (cmp !== 0) return cmp * dir;
                return ((Number(a.createdAt) || 0) - (Number(b.createdAt) || 0)) * dir;
            }
        }
    });

    return filtered;
};

const renderTradesPage = () => {
    populateMonthFilter();
    const accNames = getAccountNames();
    const filtered = getFilteredEnrichedTrades();

    let buySum = 0;
    let buyCnt = 0;
    let sellSum = 0;
    let sellCnt = 0;
    let realizedSum = 0;
    let realizedCostSum = 0;

    filtered.forEach(t => {
        if (t.type === 'BUY') {
            buySum += t.tradeAmt;
            buyCnt++;
        } else {
            sellSum += t.tradeAmt;
            sellCnt++;
            realizedSum += (t.realizedPnl || 0);
            realizedCostSum += (t.realizedCost || 0);
        }
    });

    document.getElementById('kpiBuyCount').textContent = `(${buyCnt}건)`;
    document.getElementById('kpiBuyAmount').textContent = `${formatCurrency(buySum)}원`;
    document.getElementById('kpiSellCount').textContent = `(${sellCnt}건)`;
    document.getElementById('kpiSellAmount').textContent = `${formatCurrency(sellSum)}원`;

    const rEl = document.getElementById('kpiRealizedPnl');
    const rRate = realizedCostSum > 0 ? (realizedSum / realizedCostSum) * 100 : 0;
    const rSign = realizedSum > 0 ? '+' : '';
    rEl.className = realizedSum > 0 ? 'change-up' : (realizedSum < 0 ? 'change-down' : '');
    rEl.innerHTML = sellCnt > 0
        ? `${rSign}${formatCurrency(realizedSum)}원 <span style="font-size:14px;">(${rSign}${rRate.toFixed(2)}%)</span>`
        : '0원';

    const netBuy = buySum - sellSum;
    const netSign = netBuy > 0 ? '+' : '';
    document.getElementById('kpiNetBuy').textContent = `${netSign}${formatCurrency(netBuy)}원`;

    const tbody = document.getElementById('tradesTableBody');
    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="11" style="text-align: center; padding: 36px; color: var(--text-muted);">등록된 거래 내역이 없습니다. 상단 입력창에서 첫 거래를 기록해 보세요.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(t => {
        const isBuy = t.type === 'BUY';
        const typeBadge = isBuy
            ? `<span class="trade-badge-buy">매수</span>`
            : `<span class="trade-badge-sell">매도</span>`;

        const itemName = unifiedDict[t.code] || t.code;
        const accLabel = accNames[t.account] || t.account;

        const afterCell = t.afterQty > 0
            ? `${formatCurrency(t.afterQty)}주 <span style="color:var(--text-muted); font-size:12px;">(${formatCurrency(t.afterAvg)}원)</span>`
            : `<span style="color:var(--text-muted);">전량매도 (0주)</span>`;

        let realizedCell = `<span style="color:var(--text-muted);">-</span>`;
        if (!isBuy && t.realizedPnl !== null) {
            const sign = t.realizedPnl >= 0 ? '+' : '';
            const cls = t.realizedPnl >= 0 ? 'change-up' : 'change-down';
            realizedCell = `<span class="${cls}" style="font-weight:700;">${sign}${formatCurrency(t.realizedPnl)}원 (${sign}${(t.realizedRate || 0).toFixed(2)}%)</span>`;
        }

        const safeMemo = (t.memo || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        return `
            <tr>
                <td style="text-align: left;">${t.date}</td>
                <td style="text-align: left; font-weight: 600;">${accLabel}</td>
                <td style="text-align: left;">
                    <span style="font-weight: 600;">${itemName}</span>
                    <span style="font-size: 12px; color: var(--text-muted); margin-left: 4px;">${t.code}</span>
                </td>
                <td style="text-align: center;">${typeBadge}</td>
                <td>${formatCurrency(t.qty)}주</td>
                <td>${formatCurrency(t.price)}원</td>
                <td style="font-weight: 600;">${formatCurrency(t.tradeAmt)}원</td>
                <td>${afterCell}</td>
                <td>${realizedCell}</td>
                <td style="text-align: left; color: var(--text-secondary); max-width: 220px; overflow: hidden; text-overflow: ellipsis;" title="${safeMemo}">${safeMemo || '-'}</td>
                <td style="text-align: center;">
                    <button type="button" class="btn-xs edit-trade-btn" data-id="${t.id}" style="margin-right: 4px;">수정</button>
                    <button type="button" class="btn-xs danger del-trade-btn" data-id="${t.id}">삭제</button>
                </td>
            </tr>
        `;
    }).join('');

    tbody.querySelectorAll('.edit-trade-btn').forEach(btn => {
        btn.addEventListener('click', () => startEditTrade(btn.dataset.id));
    });

    tbody.querySelectorAll('.del-trade-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.id;
            if (!confirm('이 거래 내역을 삭제하시겠습니까?\n보유현황의 수량·평균단가 및 실현손익이 자동으로 원복됩니다.')) return;
            const res = deleteTradeRecord(id);
            if (!res.ok) {
                alert(res.error);
                return;
            }
            if (editingTradeId === id) resetTradeForm();
            renderTradesPage();
            updateLivePreview();
            showToast('거래 내역이 삭제되고 보유현황이 원복되었습니다.');
        });
    });
};

const startEditTrade = (tradeId) => {
    const trade = getTradeHistory().find(t => t.id === tradeId);
    if (!trade) return;

    editingTradeId = trade.id;
    formType = trade.type;
    isNewTickerMode = false;
    selectedTickerCode = trade.code;

    document.getElementById('newAccountBox').style.display = 'none';
    document.getElementById('newTickerBox').style.display = 'none';

    populateAccountSelectors(trade.account);
    document.getElementById('inpTradeDate').value = trade.date;
    document.getElementById('inpTickerSearch').value = `${unifiedDict[trade.code] || trade.code} (${trade.code})`;
    document.getElementById('selectedCodeLabel').textContent = trade.code;
    document.getElementById('inpTradeQty').value = trade.qty;
    document.getElementById('inpTradePrice').value = trade.price;
    document.getElementById('inpTradeMemo').value = trade.memo || '';

    document.getElementById('formModeBadge').textContent = '거래 내역 수정 중';
    document.getElementById('formModeBadge').style.background = '#f59e0b';
    document.getElementById('btnSubmitTrade').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> 수정 내용 저장';
    document.getElementById('btnCancelEdit').style.display = 'inline-block';

    updateTypeUI();
    document.getElementById('tradeFormCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const resetTradeForm = () => {
    editingTradeId = null;
    document.getElementById('inpTradeQty').value = '';
    document.getElementById('inpTradePrice').value = '';
    document.getElementById('inpTradeMemo').value = '';
    document.getElementById('inpNewAccountName').value = '';
    document.getElementById('inpNewAccountPrincipal').value = '';
    document.getElementById('inpNewTickerCode').value = '';
    document.getElementById('inpNewTickerName').value = '';
    document.getElementById('newTickerVerifyStatus').textContent = '';

    if (document.getElementById('selTradeAccount').value === '__NEW__') {
        populateAccountSelectors();
        document.getElementById('newAccountBox').style.display = 'none';
    }
    if (isNewTickerMode) {
        isNewTickerMode = false;
        document.getElementById('newTickerBox').style.display = 'none';
        document.getElementById('inpTickerSearch').value = '';
        document.getElementById('selectedCodeLabel').textContent = '';
    }

    document.getElementById('formModeBadge').textContent = '신규 거래 입력';
    document.getElementById('formModeBadge').style.background = 'var(--accent-primary)';
    document.getElementById('btnSubmitTrade').innerHTML = '<i class="fa-solid fa-check"></i> 거래 등록';
    document.getElementById('btnCancelEdit').style.display = 'none';
    updateLivePreview();
};

const exportTradesToExcel = () => {
    const filtered = getFilteredEnrichedTrades();
    if (filtered.length === 0) {
        alert('다운로드할 거래 내역이 없습니다.');
        return;
    }

    const accNames = getAccountNames();
    const headers = [
        '거래일', '계좌', '종목명', '종목코드', '구분',
        '거래수량', '거래단가', '거래금액',
        '거래후 보유수량', '거래후 평균단가',
        '실현손익', '실현수익률(%)', '메모'
    ];

    const rows = [headers];
    let totalBuyAmt = 0;
    let totalSellAmt = 0;
    let totalRealized = 0;

    filtered.forEach(t => {
        const isBuy = t.type === 'BUY';
        if (isBuy) totalBuyAmt += t.tradeAmt;
        else {
            totalSellAmt += t.tradeAmt;
            totalRealized += (t.realizedPnl || 0);
        }

        rows.push([
            t.date,
            accNames[t.account] || t.account,
            unifiedDict[t.code] || t.code,
            t.code,
            isBuy ? '매수' : '매도',
            t.qty,
            t.price,
            t.tradeAmt,
            t.afterQty,
            t.afterQty > 0 ? t.afterAvg : 0,
            isBuy ? '' : (t.realizedPnl || 0),
            isBuy ? '' : Number((t.realizedRate || 0).toFixed(2)),
            t.memo || ''
        ]);
    });

    rows.push([
        '합계', '', `매수합계: ${formatCurrency(totalBuyAmt)}원`, `매도합계: ${formatCurrency(totalSellAmt)}원`, '',
        '', '', totalBuyAmt - totalSellAmt,
        '', '',
        totalRealized, '', ''
    ]);

    const dateStr = getLocalDateStr();

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const range = XLSX.utils.decode_range(ws['!ref']);
        const currencyCols = [5, 6, 7, 8, 9, 10];
        for (let R = 1; R <= range.e.r; R++) {
            currencyCols.forEach(C => {
                const ref = XLSX.utils.encode_cell({ r: R, c: C });
                if (ws[ref] && typeof ws[ref].v === 'number') {
                    ws[ref].z = '#,##0';
                }
            });
        }
        ws['!cols'] = [
            { wch: 12 }, { wch: 12 }, { wch: 26 }, { wch: 10 }, { wch: 8 },
            { wch: 11 }, { wch: 13 }, { wch: 16 },
            { wch: 14 }, { wch: 14 },
            { wch: 15 }, { wch: 12 }, { wch: 30 }
        ];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, '일일거래내역');
        XLSX.writeFile(wb, `거래내역_${dateStr}.xlsx`);
        return;
    }

    const escapeCsv = (v) => {
        const s = v === null || v === undefined ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = '\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `거래내역_${dateStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('inpTradeDate').value = getLocalDateStr();
    populateAccountSelectors('shinhan');

    fetch('etf_list.json')
        .then(r => (r.ok ? r.json() : []))
        .then(list => {
            if (Array.isArray(list)) extraEtfCatalog = list;
        })
        .catch(() => {});

    document.getElementById('btnTypeBuy').addEventListener('click', () => {
        formType = 'BUY';
        updateTypeUI();
    });
    document.getElementById('btnTypeSell').addEventListener('click', () => {
        formType = 'SELL';
        updateTypeUI();
    });

    document.getElementById('selTradeAccount').addEventListener('change', (e) => {
        const isNew = e.target.value === '__NEW__';
        document.getElementById('newAccountBox').style.display = isNew ? 'grid' : 'none';
        if (isNew) document.getElementById('inpNewAccountName').focus();
        updateLivePreview();
    });

    const searchInp = document.getElementById('inpTickerSearch');
    const ddMenu = document.getElementById('tickerDropdownMenu');

    searchInp.addEventListener('focus', () => {
        renderTickerDropdown('');
        ddMenu.style.display = 'block';
    });

    searchInp.addEventListener('input', (e) => {
        const val = e.target.value;
        // Allow direct "Name (CODE)" or exact match typing
        const m = val.match(/^(.+?)\s*\(([A-Za-z0-9]{6})\)$/);
        if (m) {
            selectedTickerCode = m[2].toUpperCase();
            isNewTickerMode = false;
            document.getElementById('selectedCodeLabel').textContent = selectedTickerCode;
        } else {
            selectedTickerCode = '';
            document.getElementById('selectedCodeLabel').textContent = '';
        }
        renderTickerDropdown(val);
        ddMenu.style.display = 'block';
        updateLivePreview();
    });

    document.getElementById('btnToggleTickerDropdown').addEventListener('click', () => {
        if (ddMenu.style.display === 'block') {
            ddMenu.style.display = 'none';
        } else {
            renderTickerDropdown('');
            ddMenu.style.display = 'block';
        }
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('#inpTickerSearch') && !e.target.closest('#tickerDropdownMenu') && !e.target.closest('#btnToggleTickerDropdown')) {
            ddMenu.style.display = 'none';
        }
    });

    ['inpTradeDate', 'inpTradeQty', 'inpTradePrice', 'inpNewTickerCode'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', updateLivePreview);
        document.getElementById(id)?.addEventListener('change', updateLivePreview);
    });

    document.getElementById('btnFetchLatestPrice').addEventListener('click', async () => {
        const code = isNewTickerMode
            ? document.getElementById('inpNewTickerCode').value.trim().toUpperCase()
            : selectedTickerCode;
        if (!code || !/^[A-Z0-9]{6}$/.test(code)) {
            alert('먼저 종목을 선택하거나 6자리 종목코드를 입력해 주세요.');
            return;
        }
        const price = await fetchNaverLatestPrice(code);
        if (price && price > 0) {
            document.getElementById('inpTradePrice').value = price;
            updateLivePreview();
            showToast(`${unifiedDict[code] || code} 최근 시세(${formatCurrency(price)}원)를 불러왔습니다.`);
        } else {
            alert(`종목코드(${code})의 시세를 불러올 수 없습니다.`);
        }
    });

    document.getElementById('btnVerifyNewTicker').addEventListener('click', async () => {
        const code = document.getElementById('inpNewTickerCode').value.trim().toUpperCase();
        const statusEl = document.getElementById('newTickerVerifyStatus');
        if (!/^[A-Z0-9]{6}$/.test(code)) {
            statusEl.textContent = '6자리 종목코드를 입력해 주세요.';
            statusEl.className = 'change-down';
            return;
        }
        statusEl.textContent = '조회 중...';
        statusEl.className = '';
        const price = await fetchNaverLatestPrice(code);
        if (price && price > 0) {
            statusEl.textContent = `확인 완료 (현재가 ${formatCurrency(price)}원)`;
            statusEl.className = 'change-up';
            if (!document.getElementById('inpTradePrice').value) {
                document.getElementById('inpTradePrice').value = price;
            }
            if (unifiedDict[code] && !document.getElementById('inpNewTickerName').value) {
                document.getElementById('inpNewTickerName').value = unifiedDict[code];
            }
            updateLivePreview();
        } else {
            statusEl.textContent = '시세 미확인 (코드를 다시 확인하거나 수동 등록 가능)';
            statusEl.className = 'change-down';
        }
    });

    document.getElementById('btnCancelEdit').addEventListener('click', resetTradeForm);

    document.getElementById('btnSubmitTrade').addEventListener('click', async () => {
        const submitBtn = document.getElementById('btnSubmitTrade');
        const date = document.getElementById('inpTradeDate').value;
        let acc = document.getElementById('selTradeAccount').value;
        const qty = parseInt(document.getElementById('inpTradeQty').value, 10);
        const price = parseFloat(document.getElementById('inpTradePrice').value);
        const memo = document.getElementById('inpTradeMemo').value.trim();

        if (!date) {
            alert('거래일을 입력해 주세요.');
            return;
        }
        if (isNaN(qty) || qty <= 0) {
            alert('거래 수량을 1주 이상 입력해 주세요.');
            return;
        }
        if (isNaN(price) || price <= 0) {
            alert('거래 단가를 정확히 입력해 주세요.');
            return;
        }

        // Handle new account creation if selected
        if (acc === '__NEW__') {
            const newAccName = document.getElementById('inpNewAccountName').value.trim();
            const newAccPrinRaw = document.getElementById('inpNewAccountPrincipal').value.trim();
            if (!newAccName) {
                alert('신규 계좌명을 입력해 주세요.');
                document.getElementById('inpNewAccountName').focus();
                return;
            }
            const prinVal = newAccPrinRaw !== '' ? Number(newAccPrinRaw) : 0;
            const created = addCustomAccount(newAccName, prinVal);
            if (!created) {
                alert('신규 계좌 생성에 실패했습니다.');
                return;
            }
            acc = created.account.key;
            populateAccountSelectors(acc);
            document.getElementById('newAccountBox').style.display = 'none';
        }

        // Handle ticker selection or new ticker registration
        let code = selectedTickerCode;
        if (isNewTickerMode) {
            code = document.getElementById('inpNewTickerCode').value.trim().toUpperCase();
            const name = document.getElementById('inpNewTickerName').value.trim();
            if (!/^[A-Z0-9]{6}$/.test(code)) {
                alert('신규 종목의 6자리 종목코드(예: 069500)를 입력해 주세요.');
                document.getElementById('inpNewTickerCode').focus();
                return;
            }
            if (!name) {
                alert('신규 종목명을 입력해 주세요.');
                document.getElementById('inpNewTickerName').focus();
                return;
            }
            submitBtn.disabled = true;
            const probePrice = await fetchNaverLatestPrice(code);
            submitBtn.disabled = false;
            if (!probePrice) {
                const proceedAnyway = confirm(`네이버 금융에서 종목코드(${code}) 시세가 조회되지 않습니다.\n그래도 입력한 정보로 등록하시겠습니까?`);
                if (!proceedAnyway) return;
            }
            addCustomTicker(code, name);
            selectedTickerCode = code;
            isNewTickerMode = false;
            document.getElementById('inpTickerSearch').value = `${name} (${code})`;
            document.getElementById('selectedCodeLabel').textContent = code;
            document.getElementById('newTickerBox').style.display = 'none';
        }

        if (!code) {
            // Try matching typed text against unifiedDict
            const typed = document.getElementById('inpTickerSearch').value.trim();
            const foundKey = Object.keys(unifiedDict).find(
                k => k.toUpperCase() === typed.toUpperCase() || unifiedDict[k] === typed
            );
            if (foundKey) {
                code = foundKey;
                selectedTickerCode = foundKey;
            } else {
                alert('거래할 종목을 드롭다운에서 선택하거나 [+ 신규 종목 직접 등록하기]로 입력해 주세요.');
                return;
            }
        }

        const wasEditing = Boolean(editingTradeId);
        const result = saveTradeRecord({
            date,
            account: acc,
            code,
            type: formType,
            qty,
            price,
            memo
        }, editingTradeId);

        if (!result.ok) {
            alert(result.error);
            return;
        }

        resetTradeForm();
        renderTradesPage();
        showToast(wasEditing
            ? '거래 수정이 완료되어 보유현황 및 손익 데이터가 갱신되었습니다.'
            : `${unifiedDict[code] || code} ${formType === 'BUY' ? '매수' : '매도'} 내역이 등록되었습니다!`);
    });

    ['fltMonth', 'fltStartDate', 'fltEndDate', 'fltAccount', 'fltType', 'fltKeyword'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', renderTradesPage);
        document.getElementById(id)?.addEventListener('change', renderTradesPage);
    });

    document.getElementById('btnResetFilters').addEventListener('click', () => {
        document.getElementById('fltMonth').value = 'all';
        document.getElementById('fltStartDate').value = '';
        document.getElementById('fltEndDate').value = '';
        document.getElementById('fltAccount').value = 'all';
        document.getElementById('fltType').value = 'all';
        document.getElementById('fltKeyword').value = '';
        renderTradesPage();
    });

    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', (e) => {
            const field = e.currentTarget.dataset.sort;
            if (currentSort.field === field) {
                currentSort.direction *= -1;
            } else {
                currentSort.field = field;
                currentSort.direction = (field === 'account' || field === 'name') ? 1 : -1;
            }

            document.querySelectorAll('th.sortable .sort-arrow').forEach(el => {
                el.className = 'sort-arrow';
                el.innerHTML = '';
            });

            const arrow = e.currentTarget.querySelector('.sort-arrow');
            if (arrow) {
                arrow.className = currentSort.direction === 1 ? 'sort-arrow asc' : 'sort-arrow desc';
                arrow.innerHTML = currentSort.direction === 1 ? '▲' : '▼';
            }

            renderTradesPage();
        });
    });

    document.getElementById('exportTradesExcelBtn').addEventListener('click', exportTradesToExcel);

    renderTradesPage();
    updateLivePreview();
});
