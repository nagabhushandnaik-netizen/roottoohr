// Rules as checked in December 2026 (tax year 2026-27, Karnataka). Review when the law changes.
function slabTax(x, slabs) { let t = 0, low = 0; for (const [up, r] of slabs) { if (x > low) t += (Math.min(x, up) - low) * r; low = up; } return t; }
function incomeTax(annual, regime, other) {
 const neu = regime === 'new';
 const x = Math.max(0, annual - (neu ? 75000 : 50000 + other));
 let t = slabTax(x, neu ? [[4e5,0],[8e5,.05],[12e5,.1],[16e5,.15],[2e6,.2],[24e5,.25],[Infinity,.3]] : [[25e4,0],[5e5,.05],[1e6,.2],[Infinity,.3]]);
 if (x <= (neu ? 12e5 : 5e5)) t = 0; else if (neu) t = Math.min(t, x - 12e5); // rebate and marginal relief
 return t * 1.04; // cess; surcharge above 50 lakh is not included
}
function calc(i) {
 const full = i.earn.reduce((s, e) => s + e.amt, 0);
 const factor = (i.days - Math.min(i.lop, i.days)) / i.days;
 const earn = i.earn.map(e => ({name:e.name, amt:Math.round(e.amt * factor)}));
 const gross = earn.reduce((s, e) => s + e.amt, 0);
 const hra = earn.find(e => e.name === 'HRA')?.amt || 0;
 const wages = Math.max(gross - hra, gross * .5); // Labour Code 50% rule
 const pf = i.pf ? Math.round(Math.min(wages, i.period >= '2026-10' ? 25000 : 15000) * .12) : 0;
 const esiOn = i.esi && Math.max(full - (i.earn.find(e => e.name === 'HRA')?.amt || 0), full * .5) <= 21000;
 const pt = gross >= 25000 ? (i.period.endsWith('-02') ? 300 : 200) : 0;
 const tds = Math.round(incomeTax(full * 12, i.regime, i.other + (i.regime === 'old' ? 2500 * (full >= 25000) : 0)) / 12);
 return {earn, gross, auto:{'Provident Fund':pf, 'ESI':esiOn ? Math.ceil(gross * .0075) : 0, 'Professional Tax':pt, 'Income Tax (TDS)':tds}, employer:{PF:pf, ESI:esiOn ? Math.ceil(gross * .0325) : 0}};
}
// Salary structure used to split CTC. Change these to match company policy.
const BASIC = 0.5;       // Basic as a share of monthly gross
const HRA = 0.4;         // HRA as a share of Basic
const GRATUITY = 0.0481; // share of Basic counted inside CTC; use 0 if CTC excludes gratuity

// Finds the highest monthly gross whose total employer cost fits within CTC / 12
function fromCtc(ctc, opts) {
 const split = g => { const b = Math.round(g * BASIC), h = Math.round(b * HRA); return [b, h, g - b - h]; };
 const cost = g => {
  const [b, h, sp] = split(g);
  const c = calc({...opts, lop:0, earn:[{name:'Basic', amt:b}, {name:'HRA', amt:h}, {name:'Special Allowance', amt:sp}]});
  return g + c.employer.PF + c.employer.ESI + b * GRATUITY;
 };
 let low = 0, high = Math.floor(ctc / 12);
 while (low < high) { const mid = Math.ceil((low + high) / 2); if (cost(mid) <= ctc / 12) low = mid; else high = mid - 1; }
 return split(low);
}
const rs = n => '₹' + Number(n).toLocaleString('en-IN');
const INFO = [['ename','Employee name'],['code','Employee code'],['uan','UAN'],['doj','Date of joining','date'],['pan','PAN number'],['dept','Department'],['bank','Bank name'],['acct','Bank account number'],['leave','Leave balance']];
const inp = (n, l, type = 'text', v = '') => `<label>${l}<input name="${n}" type="${type}" value="${esc(v)}" ${type === 'number' ? 'min="0" step="0.5"' : ''}></label>`;
const line = (kind, name = '', amt = '') => `<div class="line" data-k="${kind}"><input class="n" placeholder="Name" value="${esc(name)}"><input class="a" type="number" min="0" placeholder="₹" value="${amt}"></div>`;

function slip(d) {
 const rows = (a, n) => Array.from({length:n}, (_, i) => a[i] ? `<tr><td>${esc(a[i].name)}</td><td>${rs(a[i].amt)}</td></tr>` : '<tr><td>&nbsp;</td><td></td></tr>').join('');
 const n = Math.max(d.earn.length, d.ded.length);
 const table = (title, list, label, sum) => `<table><thead><tr><th>${title}</th><th>Amount</th></tr></thead><tbody>${rows(list, n)}</tbody><tfoot><tr><td>${label}</td><td>${rs(sum)}</td></tr></tfoot></table>`;
 const month = new Date(d.period + '-01T00:00:00Z').toLocaleDateString('en-IN', {month:'long', year:'numeric', timeZone:'UTC'});
 const info = [...INFO.map(([k, l]) => [l, d[k] || '-']), ['Payable days', `${d.days - d.lop} of ${d.days} (LOP ${d.lop})`], ['Tax regime', d.regime === 'old' ? 'Old' : 'New']];
 $('#slip').innerHTML = `<div class="sheet">
 <div class="ps-head"><img src="${esc(localStorage.getItem('logo') || 'icon-192.png')}" alt=""><div><h3>${esc(d.company)}</h3><p>${esc(d.address)}</p></div><div class="ps-month">Salary slip<b>${esc(month)}</b></div></div>
 <div class="ps-info">${info.map(([l, v]) => `<div><span>${l}</span><b>${esc(v)}</b></div>`).join('')}</div>
 <div class="ps-pay">${table('Earnings', d.earn, 'Gross pay', d.gross)}${table('Deductions', d.ded, 'Total deductions', d.total)}</div>
 <div class="ps-net"><span>Net pay</span><b>${rs(d.gross - d.total)}</b></div>
 <p class="ps-note">This is a computer-generated payslip.</p>
 </div><button onclick="print()">Print or save as PDF</button>`;
 $('#slip').scrollIntoView();
}

async function showPayslips() {
 const admin = me.role === 'admin';
 const {data, error} = await db.from('payslips').select('*, profiles(name,email)').order('month', {ascending:false}).limit(200);
 if (tab !== 'Payslips') return;
 if (error) return $('#view').textContent = error.message;
 const now = new Date().toISOString().slice(0, 7);
 $('#view').innerHTML = (admin ? `<form id="gen">
  <h3>Employer</h3>${inp('company','Company name','text',localStorage.getItem('company') || 'Roottoo Innovation')}${inp('address','Company address','text',localStorage.getItem('address') || '')}<label>Company logo (optional, max 2 MB)<input id="logo" type="file" accept="image/png,image/svg+xml,image/jpeg"></label>
  <h3>Employee</h3><label>Employee<select name="user_id">${staff.map(s => `<option value="${s.id}">${esc(s.name || s.email)}</option>`).join('')}</select></label>${INFO.map(f => inp(...f)).join('')}
  <h3>Pay period</h3>${inp('period','Month','month',now)}${inp('lop','Loss of pay days','number',0)}
  <label>Tax regime<select name="regime"><option value="new">New regime</option><option value="old">Old regime</option></select></label>${inp('other','Old regime only: yearly exemptions and deductions (₹)','number',0)}
  <label><input type="checkbox" name="pf" checked style="width:auto"> Provident Fund applies</label><label><input type="checkbox" name="esi" checked style="width:auto"> ESI applies (within wage limit)</label>
  <h3>Salary</h3>${inp('ctc','Annual CTC (₹). Fills earnings and deductions automatically','number')}<h3>Monthly earnings (full month)</h3><div id="earns">${line('e','Basic')}${line('e','HRA')}${line('e','Special Allowance')}</div><button type="button" data-add="e">+ Add earning</button>
  <h3>Deductions (auto-calculated, editable)</h3><div id="deds">${['Provident Fund','ESI','Professional Tax','Income Tax (TDS)'].map(n => line('auto', n, 0)).join('')}</div><button type="button" data-add="d">+ Add deduction</button>
  <div class="next" id="sum"></div><button>Generate and save payslip</button> <button type="reset">Reset</button></form>` : '') +
  (data.length ? `<div class="scroll"><table><tr><th>Employee</th><th>Month</th><th>Net pay</th><th></th></tr>${data.map((r, i) => `<tr><td>${esc(r.profiles?.name || r.profiles?.email)}</td><td>${esc(r.month)}</td><td>${rs(r.net)}</td><td>${r.details ? `<button data-slip="${i}">View slip</button>` : ''}</td></tr>`).join('')}</table></div>` : '<p>No payslips yet.</p>') + '<div id="slip"></div>';
 $('#view').querySelectorAll('[data-slip]').forEach(b => b.onclick = () => slip(data[b.dataset.slip].details));
 if (!admin) return;
 const form = $('#gen'); let out;
 const update = e => {
  if (e?.target.closest('[data-k="auto"]')) e.target.dataset.edited = 1;
  const f = Object.fromEntries(new FormData(form)), period = f.period || now;
  const read = sel => [...form.querySelectorAll(sel)].map(l => ({name:l.querySelector('.n').value, amt:+l.querySelector('.a').value || 0, el:l.querySelector('.a')}));
  const [y, m] = period.split('-');
  const ctc = +f.ctc || 0, boxes = [...form.querySelectorAll('#earns .line .a')].slice(0, 3);
  boxes.forEach(x => x.readOnly = ctc > 0);
  if (ctc > 0) {
   const parts = fromCtc(ctc, {period, days:new Date(y, m, 0).getDate(), pf:!!f.pf, esi:!!f.esi, regime:f.regime, other:+f.other || 0});
   boxes.forEach((x, n) => x.value = parts[n]);
  }
  if (e?.target.name === 'ctc') form.querySelectorAll('[data-edited]').forEach(x => delete x.dataset.edited);
  const i = {...f, period, days:new Date(y, m, 0).getDate(), lop:+f.lop || 0, other:+f.other || 0, pf:!!f.pf, esi:!!f.esi, earn:read('#earns .line')};
  const c = calc(i);
  read('[data-k="auto"]').forEach(d => { if (!d.el.dataset.edited) d.el.value = c.auto[d.name]; });
  const ded = read('#deds .line').filter(d => d.name).map(({name, amt}) => ({name, amt}));
  const total = ded.reduce((s, d) => s + d.amt, 0);
  out = {...i, earn:c.earn.filter(x => x.name), ded, gross:c.gross, total};
  const basic = i.earn[0].amt, full = i.earn.reduce((s, x) => s + x.amt, 0);
  $('#sum').innerHTML = `Gross ${rs(c.gross)}, deductions ${rs(total)}<b>Net pay ${rs(c.gross - total)}</b>Employer also pays PF ${rs(c.employer.PF)} and ESI ${rs(c.employer.ESI)}${basic < full / 2 ? '<br>Note: Basic is below 50% of pay. Review the salary structure.' : ''}`;
 };
 const prefill = () => {
  const s = staff.find(x => x.id === form.user_id.value), old = data.find(r => r.user_id === s?.id && r.details)?.details;
  INFO.forEach(([k]) => form[k].value = old?.[k] || ({ename:s?.name, code:s?.emp_code, dept:s?.department})[k] || '');
  form.ctc.value = old?.ctc || '';
  update();
 };
 form.addEventListener('input', update);
 form.user_id.onchange = prefill;
 form.onreset = () => setTimeout(() => { form.querySelectorAll('[data-edited]').forEach(x => delete x.dataset.edited); prefill(); });
 form.querySelectorAll('[data-add]').forEach(b => b.onclick = () => $(b.dataset.add === 'e' ? '#earns' : '#deds').insertAdjacentHTML('beforeend', line(b.dataset.add)));
 $('#logo').onchange = e => {
  const file = e.target.files[0]; if (!file) return;
  if (file.size > 2e6) return alert('Choose a logo under 2 MB');
  const r = new FileReader(); r.onload = () => { try { localStorage.setItem('logo', r.result); } catch { alert('Logo too large to remember'); } }; r.readAsDataURL(file);
 };
 form.onsubmit = async e => {
  e.preventDefault(); update();
  localStorage.setItem('company', out.company); localStorage.setItem('address', out.address);
  const {user_id, ...details} = out; details.earn = out.earn.map(({name, amt}) => ({name, amt}));
  const res = await db.from('payslips').upsert({user_id, month:out.period, gross:out.gross, deductions:out.total, details}, {onConflict:'user_id,month'});
  if (res.error) return alert(res.error.message);
  await showPayslips(); slip(details);
 };
 prefill();
}
