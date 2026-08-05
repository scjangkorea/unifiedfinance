const fs = require('fs');
let code = fs.readFileSync('dividend_history.js', 'utf8');
code = code.replace("document.addEventListener('DOMContentLoaded', () => {", "const exec = () => {");
code += '\nexec();';
let prefix = `
const localStorage = { getItem: () => null, setItem: () => {} };
const document = { 
    getElementById: () => ({ innerHTML: '' }), 
    querySelectorAll: () => [] 
};
const unifiedDict = {};
const seededDividends = {};
const dividendData = {};
const Intl = { NumberFormat: function() { this.format = (v)=>v; } };
`;
try {
    eval(prefix + code);
    console.log('SUCCESS');
} catch (e) {
    console.error('ERROR:', e.stack);
}
