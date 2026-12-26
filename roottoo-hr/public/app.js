const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const time = t => t ? new Date(t).toLocaleTimeString('en-IN', {timeZone:'Asia/Kolkata', hour:'2-digit', minute:'2-digit'}) : '';
let me, staff = [], tab = 'Attendance';
const who = ['Employee', r => r.profiles?.name];

// cols: what is listed; form: [field, label, type or options]; admin: who may add
const pages = {
 Attendance:{t:'attendance', cols:[who,['Date',r=>r.day],['In',r=>time(r.in_at)],['Out',r=>time(r.out_at)],['Location',r=>r.lat&&`${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}`]]},
 Leave:{t:'leaves', cols:[who,['Type',r=>r.type],['From',r=>r.from_date],['To',r=>r.to_date],['Reason',r=>r.reason],['Status',r=>r.status]],
  form:[['type','Leave type',['Casual','Sick','Earned','Comp off']],['from_date','From','date'],['to_date','To','date'],['reason','Reason','text']]},
 Payslips:{t:'payslips', admin:true, cols:[who,['Month',r=>r.month],['Gross ₹',r=>r.gross],['Deductions ₹',r=>r.deductions],['Net ₹',r=>r.net]],
  form:[['user_id','Employee','staff'],['month','Month','month'],['gross','Gross pay','number'],['deductions','Total deductions','number']]},
 Helpdesk:{t:'tickets', cols:[who,['Subject',r=>r.subject],['Details',r=>r.details],['Reply',r=>r.reply],['Status',r=>r.status]],
  form:[['subject','Subject','text'],['details','Details','text']]},
 News:{t:'announcements', admin:true, cols:[['Title',r=>r.title],['Message',r=>r.body]], form:[['title','Title','text'],['body','Message','text']]},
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

async function show(name) {
 tab = name; const p = pages[name], admin = me.role === 'admin';
 $('#title').textContent = name;
 [...$('#nav').children].forEach(b => b.toggleAttribute('aria-current', b.textContent === name));
 const join = p.t !== 'profiles' && p.t !== 'announcements';
 let q = db.from(p.t).select(join ? '*, profiles(name)' : '*');
 q = p.t === 'profiles' ? q.order('name') : q.order('id', {ascending:false});
 const {data, error} = await q.limit(200);
 if (tab !== name) return;
 if (error) return $('#view').textContent = error.message;
 if (p.t === 'profiles') staff = data;
 const action = r => !admin ? '' :
  name==='Leave' && r.status==='Pending' ? `<button data-id="${r.id}" data-a="Approved">Approve</button> <button data-id="${r.id}" data-a="Rejected">Reject</button>` :
  name==='Helpdesk' && r.status==='Open' ? `<button data-id="${r.id}" data-a="reply">Reply and close</button>` :
  name==='People' ? `<button data-id="${r.id}" data-a="edit">Edit</button> <button data-id="${r.id}" data-a="toggle">${r.active?'Deactivate':'Activate'}</button>` : '';
 $('#view').innerHTML =
  (name==='Attendance' ? '<p><button id="punch">Punch in / out</button></p>' : '') +
  (p.form && (!p.admin || admin) ? `<form id="add">${p.form.map(field).join('')}<button>Save</button></form>` : '') +
  (name==='Payslips' ? '<p><button onclick="print()">Print</button></p>' : '') +
  (data.length ? `<div class="scroll"><table><tr>${p.cols.map(c=>`<th>${c[0]}</th>`).join('')}<th></th></tr>${data.map(r=>`<tr>${p.cols.map(c=>`<td>${esc(c[1](r))}</td>`).join('')}<td>${action(r)}</td></tr>`).join('')}</table></div>` : '<p>No records yet.</p>');

 $('#add')?.addEventListener('submit', async e => { e.preventDefault(); done(await db.from(p.t).insert(Object.fromEntries(new FormData(e.target)))); });
 $('#punch')?.addEventListener('click', () => {
  const go = async c => done(await db.rpc('punch', {p_lat:c?.latitude ?? null, p_lng:c?.longitude ?? null}));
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

async function start() {
 const {data:{session}} = await db.auth.getSession();
 if (!session) return;
 const {data} = await db.from('profiles').select().eq('id', session.user.id).single();
 me = data;
 if (!me?.active) return $('#msg').textContent = 'Your account is waiting for HR to activate it.', $('#out').hidden = false;
 $('#land').hidden = true; $('#app').hidden = $('#out').hidden = false;
 staff = (await db.from('profiles').select().order('name')).data || [];
 $('#nav').innerHTML = Object.keys(pages).map(n=>`<button>${n}</button>`).join('');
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
