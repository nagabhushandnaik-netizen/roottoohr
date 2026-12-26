const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const time = t => t ? new Date(t).toLocaleTimeString('en-IN', {timeZone:'Asia/Kolkata', hour:'2-digit', minute:'2-digit'}) : '';
let me, staff = [], tab = 'Home';
const who = ['Employee', r => r.profiles?.name || r.profiles?.email];
// Karnataka 2027: general holidays plus a few fixed or weekend dates. N = national holiday
const holidays = `01-15 Makara Sankranti
01-26 Republic Day N
03-06 Maha Shivaratri
03-10 Ramzan (Id-ul-Fitr)
03-26 Good Friday
04-07 Ugadi
04-14 Dr B.R. Ambedkar Jayanti
05-01 May Day
05-17 Bakrid
06-16 Last day of Muharram
08-15 Independence Day N
09-04 Varasiddhi Vinayaka Vrata
09-29 Mahalaya Amavasya
10-02 Gandhi Jayanti N
10-09 Mahanavami / Ayudha Puja
10-10 Vijayadashami
10-15 Valmiki Jayanti
10-28 Naraka Chaturdashi
10-30 Deepavali
11-01 Kannada Rajyotsava
11-16 Kanakadasa Jayanti
12-25 Christmas`.split('\n').map(l => ({date:'2027-'+l.slice(0,5), name:l.slice(6).replace(/ N$/,''), nat:l.endsWith(' N')}));

function showHolidays() {
 const today = new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Kolkata'});
 const f = (d,o) => new Date(d+'T00:00:00Z').toLocaleDateString('en-IN', {...o, timeZone:'UTC'});
 const next = holidays.find(h => h.date >= today);
 $('#view').innerHTML = (next ? `<div class="next">Next holiday<b>${next.name}</b>${f(next.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}, ${Math.round((Date.parse(next.date)-Date.parse(today))/864e5)} days to go</div>` : '') +
  `<div class="days">${holidays.map(h => `<div class="day ${h.nat?'nat':''} ${h.date<today?'past':''}"><time>${f(h.date,{day:'numeric',month:'short'})}</time><div>${h.name}<small>${f(h.date,{weekday:'long'})}${h.nat?', national holiday':''}</small></div></div>`).join('')}</div>
  <p>Based on the Karnataka government list for 2027. Festival dates tied to moon sighting can change, and HR decides which days the company observes.</p>`;
}

// Yearly leave days per type. Placeholders: change to your company policy.
const QUOTA = {Casual:8, Sick:12, Earned:18};

// Days of one leave that fall inside the year, counting both ends
const daysIn = (r, year) => {
 const from = Math.max(Date.parse(r.from_date), Date.parse(`${year}-01-01`));
 const to = Math.min(Date.parse(r.to_date), Date.parse(`${year}-12-31`));
 return to >= from ? (to - from) / 864e5 + 1 : 0;
};

function balanceBox(rows) {
 const year = Number(new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Kolkata'}).slice(0,4));
 const sum = (type, status) => rows.filter(r => r.type === type && r.status === status).reduce((n, r) => n + daysIn(r, year), 0);
 const body = Object.entries(QUOTA).map(([type, quota]) => {
  const used = sum(type, 'Approved'), pending = sum(type, 'Pending');
  return `<tr><td>${type}</td><td>${quota}</td><td>${used}</td><td>${pending}</td><td>${quota - used}</td><td><b>${Math.max(quota - used - pending, 0)}</b></td></tr>`;
 }).join('');
 return `<h3>Your leave balance, ${year}</h3><div class="scroll"><table><tr><th>Type</th><th>Yearly</th><th>Used</th><th>Pending</th><th>Balance</th><th>Can avail</th></tr>${body}</table></div>`;
}

// cols: what is listed; form: [field, label, type or options]; admin: who may add
const pages = {
 Home:{},
 Attendance:{t:'attendance', cols:[who,['Date',r=>r.day],['Work type',r=>r.mode||'Not set'],['In',r=>time(r.in_at)],['Out',r=>time(r.out_at)],['Location',r=>r.lat&&`${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}`]]},
 Leave:{t:'leaves', cols:[who,['Type',r=>r.type],['From',r=>r.from_date],['To',r=>r.to_date],['Reason',r=>r.reason],['Status',r=>r.status]],
  form:[['type','Leave type',['Casual','Sick','Earned','Comp off']],['from_date','From','date'],['to_date','To','date'],['reason','Reason','text']]},
 Payslips:{t:'payslips', admin:true, cols:[who,['Month',r=>r.month],['Gross ₹',r=>r.gross],['Deductions ₹',r=>r.deductions],['Net ₹',r=>r.net]],
  form:[['user_id','Employee','staff'],['month','Month','month'],['gross','Gross pay','number'],['deductions','Total deductions','number']]},
 Helpdesk:{t:'tickets', cols:[who,['Subject',r=>r.subject],['Details',r=>r.details],['Reply',r=>r.reply],['Status',r=>r.status]],
  form:[['subject','Subject','text'],['details','Details','text']]},
 News:{t:'announcements', admin:true, cols:[['Title',r=>r.title],['Message',r=>r.body]], form:[['title','Title','text'],['body','Message','text']]},
 Holidays:{},
 People:{t:'profiles', cols:[['Code',r=>r.emp_code],['Name',r=>r.name],['Email',r=>r.email],['Department',r=>r.department],['Designation',r=>r.designation],['Phone',r=>r.phone],['Active',r=>r.active?'Yes':'No']]}
};

const field = ([n,label,type]) => {
 if (type === 'staff' || Array.isArray(type)) {
  const o = type === 'staff' ? staff.map(s=>[s.id, s.name||s.email]) : type.map(x=>[x,x]);
  return `<label>${label}<select name="${n}">${o.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
 }
 return `<label>${label}<input name="${n}" type="${type}" ${type==='number'?'min="0" step="0.01"':''} required></label>`;
};
const done = ({error}) => error ? alert(error.message) : show(tab);

function punchBox(data) {
 const today = new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Kolkata'});
 const mine = data.find(r => r.user_id === me.id && r.day === today);
 if (mine?.out_at) return '<p>You have punched in and out for today.</p>';
 if (mine) return `<p>Punched in at ${time(mine.in_at)} (${esc(mine.mode || 'work type not set')})</p><p><button id="punch">Punch out</button></p>`;
 return `<form><label>Work type<select id="mode">${['Work from office','Work from home','On duty','Client location','Leave'].map(m => `<option>${m}</option>`).join('')}</select></label><button type="button" id="punch">Punch in</button></form>`;
}

async function show(name) {
 tab = name; const p = pages[name], admin = me.role === 'admin';
 $('#title').textContent = name;
 [...$('#nav').children].forEach(b => b.toggleAttribute('aria-current', b.textContent === name));
 if (name === 'Holidays') return showHolidays();
 if (name === 'Home') return showHome();
 if (name === 'Payslips') return showPayslips();
 const join = p.t !== 'profiles' && p.t !== 'announcements';
 let q = db.from(p.t).select(join ? '*, profiles(name,email)' : '*');
 q = p.t === 'profiles' ? q.order('name') : q.order('id', {ascending:false});
 const {data, error} = await q.limit(200);
 if (tab !== name) return;
 if (error) return $('#view').textContent = error.message;
 let balance = '';
 if (name === 'Leave') {
  const own = await db.from('leaves').select('type,from_date,to_date,status').eq('user_id', me.id);
  if (tab !== name) return;
  balance = own.error ? `<p>Could not load leave balance: ${esc(own.error.message)}</p>` : balanceBox(own.data);
 }
 if (p.t === 'profiles') staff = data;
 const action = r => !admin ? '' :
  name==='Leave' && r.status==='Pending' ? `<button data-id="${r.id}" data-a="Approved">Approve</button> <button data-id="${r.id}" data-a="Rejected">Reject</button>` :
  name==='Helpdesk' && r.status==='Open' ? `<button data-id="${r.id}" data-a="reply">Reply and close</button>` :
  name==='People' ? `<button data-id="${r.id}" data-a="edit">Edit</button> <button data-id="${r.id}" data-a="toggle">${r.active?'Deactivate':'Activate'}</button>` : '';
 $('#view').innerHTML =
  balance +
  (name==='Attendance' ? punchBox(data) : '') +
  (p.form && (!p.admin || admin) ? `<form id="add">${p.form.map(field).join('')}<button>Save</button></form>` : '') +
  (name==='Payslips' ? '<p><button onclick="print()">Print</button></p>' : '') +
  (data.length ? `<div class="scroll"><table><tr>${p.cols.map(c=>`<th>${c[0]}</th>`).join('')}<th></th></tr>${data.map(r=>`<tr>${p.cols.map(c=>`<td>${esc(c[1](r))}</td>`).join('')}<td>${action(r)}</td></tr>`).join('')}</table></div>` : '<p>No records yet.</p>');

 $('#add')?.addEventListener('submit', async e => { e.preventDefault();
  const row = Object.fromEntries(new FormData(e.target));
  if (row.to_date < row.from_date) return alert('"To" date cannot be before "From" date.');
  done(await db.from(p.t).insert(row));
 });
 $('#mode')?.addEventListener('change', e => {
  $('#punch').textContent = e.target.value === 'Leave' ? 'Apply for leave' : 'Punch in';
 });
 $('#punch')?.addEventListener('click', e => {
  const mode = $('#mode')?.value;
  if (mode === 'Leave') return show('Leave');
  if (!mode && !confirm('Punch out for today?')) return;
  e.target.disabled = true;
  const go = async c => done(await db.rpc('punch', {p_lat:c?.latitude ?? null, p_lng:c?.longitude ?? null, p_mode:mode || null}));
  navigator.geolocation.getCurrentPosition(x => go(x.coords), () => go(), {timeout:8000});
 });
 $('#view').querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
  const {id, a} = b.dataset, r = data.find(x => String(x.id) === id); let change;
  if (a === 'reply') { const reply = prompt('Your reply'); if (!reply) return; change = {reply, status:'Closed'}; }
  else if (a === 'toggle') change = {active: !r.active};
  else if (a === 'edit') {
   change = {};
   for (const k of ['emp_code','name','department','designation','phone']) { const v = prompt(k.replace('_',' '), r[k] ?? ''); if (v === null) return; change[k] = v; }
  } else change = {status:a};
  done(await db.from(p.t).update(change).eq('id', id));
 });
}

async function showHome() {
 const today = new Date().toLocaleDateString('en-CA', {timeZone:'Asia/Kolkata'});
 const [att, leave, pay, news] = await Promise.all([
  db.from('attendance').select().eq('user_id', me.id).eq('day', today),
  db.from('leaves').select('id').eq('status', 'Pending'),
  db.from('payslips').select().eq('user_id', me.id).order('month', {ascending:false}).limit(1),
  db.from('announcements').select().order('id', {ascending:false}).limit(3)]);
 if (tab !== 'Home') return;
 const failed = [att, leave, pay, news].find(r => r.error);
 if (failed) return $('#view').textContent = failed.error.message;
 const a = att.data[0], p = pay.data[0];
 const card = (title, body, go) => `<div class="card"><h3>${title}</h3>${body}<button data-go="${go}">Open ${go.toLowerCase()}</button></div>`;
 $('#title').textContent = `Welcome, ${me.name || me.email}`;
 $('#view').innerHTML = `<div class="cards">
  ${card('Today', `<b>${a ? time(a.in_at) : 'Not punched in'}</b><p>${a?.out_at ? 'Punched out at ' + time(a.out_at) : a ? 'You are punched in' : 'Start your day from Attendance'}</p>`, 'Attendance')}
  ${card('Pending leave', `<b>${leave.data.length}</b><p>${me.role === 'admin' ? 'Requests waiting for approval' : 'Your requests awaiting approval'}</p>`, 'Leave')}
  ${card('Latest payslip', `<b>${p ? '₹' + Number(p.net).toLocaleString('en-IN') : 'None yet'}</b><p>${p ? 'Net pay for ' + esc(p.month) : 'HR has not added one'}</p>`, 'Payslips')}
  ${card('Upcoming holidays', holidays.filter(h => h.date >= today).slice(0,3).map(h => `<p>${h.date.split('-').reverse().join('-')}: ${h.name}</p>`).join('') || '<p>None listed</p>', 'Holidays')}
  ${card('Announcements', news.data.map(n => `<p>${esc(n.title)}</p>`).join('') || '<p>No announcements yet</p>', 'News')}
 </div>`;
 $('#view').querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
}

async function start() {
 const {data:{session}} = await db.auth.getSession();
 if (!session) return;
 const {data} = await db.from('profiles').select().eq('id', session.user.id).single();
 me = data;
 if (!me?.active) return $('#msg').textContent = 'Your account is waiting for HR to activate it.', $('#out').hidden = false;
 $('#land').hidden = true; $('#app').hidden = $('#out').hidden = false;
 staff = (await db.from('profiles').select().order('name')).data || [];
 $('#nav').innerHTML = Object.keys(pages).map(n=>`<button data-i="${{Home:'🏠',Attendance:'🕘',Leave:'🌴',Payslips:'💰',Helpdesk:'🎧',News:'📢',Holidays:'🎉',People:'👥'}[n]}">${n}</button>`).join('');
 [...$('#nav').children].forEach(b => b.onclick = () => show(b.textContent));
 show(tab);
}
$('#auth').onsubmit = async e => {
 e.preventDefault();
 const f = Object.fromEntries(new FormData(e.target)), up = e.submitter?.value === 'up';
 const {error} = up ? await db.auth.signUp({email:f.email, password:f.password, options:{data:{name:f.name}}}) : await db.auth.signInWithPassword(f);
 if (error) return $('#msg').textContent = error.message;
 $('#msg').textContent = up ? 'Account created. Ask HR to activate it.' : '';
 start();
};
$('#out').onclick = async () => { await db.auth.signOut(); location.reload(); };
start();
