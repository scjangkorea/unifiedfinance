const etfDict = {
    '0105E0': 'SOL 코리아고배당',
    '395160': 'KODEX AI반도체TOP2플러스',
    '453850': 'ACE 미국30년국채액티브(H)',
    '472870': 'RISE 미국30년국채엔화노출(합성H)',
    '487240': 'KODEX AI전력핵심설비',
    '434730': 'HANARO 원자력iSelect',
    '490490': 'SOL 미국배당미국채혼합50',
    '284430': 'KODEX 200미국채혼합',
    '484880': 'SOL 금융지주플러스고배당',
    '0162Z0': 'RISE 삼성전자SK하이닉스채권혼합50',
    '0152E0': 'SOL 배당성향탑픽액티브',
    '368590': 'RISE 미국나스닥100',
    '489250': 'KODEX 미국배당다우존스',
    '292190': 'KODEX Top5PlusTR',
    '460660': 'RISE 미국S&P배당킹',
    '0153K0': 'KODEX 주주환원고배당주',
    '379780': 'RISE 미국S&P500',
    '102970': 'KODEX 증권',
    '261140': 'TIGER 우선주',
    '0131V0': '1Q 미국우주항공테크',
    '0186S0': '1Q 코스닥150채권혼합50액티브',
    '462010': 'TIGER 2차전지소재Fn',
    '0193W0': 'KODEX 삼성전자단일종목레버리지',
    '0193T0': 'KODEX SK하이닉스단일종목레버리지'
};


try {
    const customEtfs = JSON.parse(localStorage.getItem('customEtfs')) || {};
    Object.assign(unifiedDict, customEtfs);
} catch (e) {}


