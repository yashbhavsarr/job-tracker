'use strict';
const SUPABASE_URL = 'https://olhhrmwgocjjrusvchmt.supabase.co';
const SUPABASE_KEY = 'sb_publishable_qd-LyzYLH6UOXmJjjhyzcg_-8JVq1rL';
let db = null;
try { db = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY) || null; } catch (error) { console.warn("Account setup unavailable", error.message); }
const STATUSES = ['Applied', 'Interview', 'Offer', 'Rejected'];
const COLORS = { Applied:'#88a9d4', Interview:'#d5b671', Offer:'#7ba982', Rejected:'#d89b9b' };
const DEMO_KEY = 'jobtrack-demo-v2';
const DEMO_NAME = 'jobtrack-demo-name';
const $ = id => document.getElementById(id);
const state = { jobs: [], user: null, mode: 'landing', view:'overview', editingId:null, authMode:'login', page:1, loading:false, request:0, loaded:false, confirm:null };
const el = (tag, content, cls) => { const node=document.createElement(tag); if(content!==undefined&&content!==null)node.textContent=content; if(cls)node.className=cls; return node; };
const button = (label, handler, cls, title) => { const b=el('button',label,cls); b.type='button'; if(title) {b.title=title;b.setAttribute('aria-label',title);} b.addEventListener('click',handler);return b; };
const dateString = d => {const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return y+'-'+m+'-'+day;};
const dateAgo = n => {const d=new Date();d.setDate(d.getDate()-n);return dateString(d);};
const dateDisplay = s => {if(!s)return '—';const d=new Date(s+'T12:00:00');return isNaN(d)?s:d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});};
const getStorage=(k,fallback)=>{try{return localStorage.getItem(k)??fallback;}catch{return fallback;}};
const setStorage=(k,v)=>{try{localStorage.setItem(k,v);return true;}catch{return false;}};
const uid=()=>globalThis.crypto?.randomUUID?.() || 'demo-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const demoSeed=()=>[
 ['Studio North','Software Engineer','Interview',1],['Acme Labs','Frontend Developer','Applied',0],['Vertex Digital','Salesforce Developer','Applied',2],['Coastal Systems','Backend Engineer','Offer',4],['Northstar Tech','Associate Developer','Interview',5],['Orbit Studio','Junior Web Developer','Rejected',7],['Fieldwork Labs','Platform Developer','Applied',9],['Evergreen Software','Software Engineer','Applied',12],['Studio North','Developer Intern','Applied',16],['Cedar Systems','Full Stack Developer','Rejected',25]
].map(([company,role,status,days])=>({id:uid(),company,role,status,applied_on:dateAgo(days)}));
function readDemo(){try{const data=JSON.parse(getStorage(DEMO_KEY,'null'));if(Array.isArray(data))return data.filter(x=>x&&typeof x.company==='string'&&typeof x.role==='string'&&STATUSES.includes(x.status)&&typeof x.applied_on==='string');}catch{}const data=demoSeed();setStorage(DEMO_KEY,JSON.stringify(data));return data;}
function saveDemo(){if(!setStorage(DEMO_KEY,JSON.stringify(state.jobs)))toast('Browser storage is unavailable. Changes may not survive a reload.','error');}
let toastTimer;
function toast(message,type='success'){$('toast').hidden=false;$('toast').classList.toggle('error',type==='error');$('toast-icon').textContent=type==='error'?'!':'✓';$('toast-text').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500);}
$('dismiss-toast').onclick=()=>$('toast').hidden=true;
function message(id,text='',error=false){const node=$(id);node.hidden=!text;node.textContent=text;node.classList.toggle('error',error);}
function busy(b,loading,label){if(loading){b.dataset.previous=b.textContent;b.textContent=label;b.disabled=true;}else{b.textContent=b.dataset.previous||b.textContent;b.disabled=false;}}
function openDialog(id){const dialog=$(id);if(!dialog.open)dialog.showModal();}
function closeDialog(id){if($(id).open)$(id).close();}
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeDialog(b.dataset.close)));
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));

/* Account entry and recovery */
function openAuth(mode='login'){
 state.authMode=mode;const signup=mode==='signup', reset=mode==='reset',recover=mode==='recover';
 $('auth-title').textContent=signup?'Start your next chapter.':reset?'Reset your password.':recover?'Choose a new password.':'Welcome back.';
 $('auth-subtitle').textContent=signup?'Create a free account to track your opportunities.':reset?'We’ll send a password reset link to your email.':recover?'Enter your new password below.':'Log in to your career workspace.';
 $('auth-name-label').hidden=!signup;$('username').required=signup;
 $('auth-email-label').hidden=recover;$('email').required=!recover;
 $('auth-password-label').hidden=reset;$('password').required=!reset;
 $('password').autocomplete=signup||recover?'new-password':'current-password';$('password').type='password';$('toggle-password').textContent='Show';$('toggle-password').setAttribute('aria-label','Show password');
 $('forgot-password').hidden=mode!=='login';$('auth-submit').textContent=signup?'Create account':reset?'Send reset link':recover?'Update password':'Log in';
 $('auth-switch').replaceChildren(document.createTextNode(signup?'Already have an account? ':reset?'Remember your password? ':recover?'':'New to JobTrack? '));
 if(!recover)$('auth-switch').append(button(signup||reset?'Log in':'Create an account',()=>openAuth(signup||reset?'login':'signup'),'text-link'));
 $('auth-switch').hidden=recover;$('password').value='';message('auth-message');openDialog('auth-dialog');
}
document.querySelectorAll('[data-auth]').forEach(b=>b.onclick=()=>openAuth(b.dataset.auth));
$('forgot-password').onclick=()=>openAuth('reset');
$('toggle-password').onclick=()=>{const show=$('password').type==='password';$('password').type=show?'text':'password';$('toggle-password').textContent=show?'Hide':'Show';$('toggle-password').setAttribute('aria-label',show?'Hide password':'Show password');};
$('auth-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!db){message('auth-message','The account service is unavailable. Please check your internet connection, or try the local demo.',true);return;}
 const mode=state.authMode,email=$('email').value.trim(),password=$('password').value,username=$('username').value.trim(),b=$('auth-submit');
 if(mode==='signup'&&!username){message('auth-message','Enter your name.',true);return;}
 busy(b,true,mode==='reset'?'Sending…':'Please wait…');message('auth-message');
 try{
  let result;
  const redirectTo=location.origin+location.pathname;
  if(mode==='login')result=await db.auth.signInWithPassword({email,password});
  else if(mode==='signup')result=await db.auth.signUp({email,password,options:{data:{username},emailRedirectTo:redirectTo}});
  else if(mode==='reset')result=await db.auth.resetPasswordForEmail(email,{redirectTo});
  else result=await db.auth.updateUser({password});
  if(result.error)throw result.error;
  if(mode==='signup'&&!result.data.session){message('auth-message','Check your email to confirm your account, then log in.');}
  else if(mode==='reset'){message('auth-message','If an account exists, a password reset email has been sent.');}
  else {closeDialog('auth-dialog');$('password').value='';if(mode==='recover')toast('Password updated successfully.');}
 }catch(err){message('auth-message',err.message||'Unable to connect to the account service.',true);}finally{busy(b,false);}
});
function name(){return state.mode==='demo'?getStorage(DEMO_NAME,'Alex Morgan'):(state.user?.user_metadata?.username||state.user?.email?.split('@')[0]||'there');}
function updateProfile(){const n=name();$('profile-name').textContent=n;$('profile-avatar').textContent=n.slice(0,1).toUpperCase();$('profile-mode').textContent=state.mode==='demo'?'Local demo':'My account';$('display-name').value=n;$('profile-email').value=state.mode==='demo'?'Demo workspace — no email':state.user?.email||'';}
function enterWorkspace(mode,user=null){
 const changed=state.mode!==mode||state.user?.id!==user?.id;
 state.mode=mode;state.user=user;$('landing').hidden=true;$('workspace').hidden=false;$('demo-banner').hidden=mode!=='demo';$('demo-reset-row').hidden=mode!=='demo';$('password-row').hidden=mode==='demo';$('logout').textContent=mode==='demo'?'Leave demo':'Log out';$('signout-heading').textContent=mode==='demo'?'Leave workspace':'Sign out';$('signout-description').textContent=mode==='demo'?'Return to the JobTrack home page.':'Sign out of your account on this device.';$('connection-badge').innerHTML='';$('connection-badge').append(el('i'),document.createTextNode(mode==='demo'?' Local demo':' Cloud workspace'));$('connection-badge').classList.remove('error');$('load-error').hidden=true;updateProfile();
 if(changed){state.request++;state.jobs=mode==='demo'?readDemo():[];state.loaded=mode==='demo';state.loading=false;state.page=1;$('search').value='';$('filter').value='All';$('sort').value='newest';$('pipeline-search').value='';showView('overview');window.scrollTo(0,0);}
 if(mode==='account'&&changed)loadJobs();
}
function showHome(){state.request++;state.mode='landing';state.user=null;state.jobs=[];state.loaded=false;state.loading=false;state.editingId=null;$('workspace').hidden=true;$('landing').hidden=false;closeDialog('auth-dialog');closeDialog('job-dialog');closeDialog('confirm-dialog');closeSidebar();window.scrollTo(0,0);}
function startDemo(){if(state.user&&state.mode==='account'){closeDialog('auth-dialog');return;}closeDialog('auth-dialog');enterWorkspace('demo');}
document.querySelectorAll('[data-demo]').forEach(b=>b.onclick=startDemo);
$('home-brand').onclick=()=>{if(state.mode==='demo')showHome();else showView('overview');};
if(db)db.auth.onAuthStateChange((event,session)=>{
 setTimeout(()=>{
  if(session){enterWorkspace('account',session.user);if(event==='PASSWORD_RECOVERY')openAuth('recover');else if(event==='SIGNED_IN'||event==='INITIAL_SESSION')closeDialog('auth-dialog');}
  else if(state.mode==='account')showHome();
 },0);
});
$('logout').onclick=async()=>{if(state.mode==='demo'){showHome();return;}if(!db)return;busy($('logout'),true,'Signing out…');try{const {error}=await db.auth.signOut();if(error)throw error;showHome();}catch(err){toast(err.message||'Unable to sign out.','error');}finally{busy($('logout'),false);}};
$('profile-form').onsubmit=async e=>{e.preventDefault();const n=$('display-name').value.trim();if(!n){toast('Please enter a display name.','error');return;}const b=e.submitter;busy(b,true,'Saving…');try{if(state.mode==='demo'){setStorage(DEMO_NAME,n);}else{const {data,error}=await db.auth.updateUser({data:{username:n}});if(error)throw error;state.user=data.user;}updateProfile();render();toast('Profile updated.');}catch(err){toast(err.message||'Unable to update profile.','error');}finally{busy(b,false);}};
$('reset-password').onclick=()=>{const email=state.user?.email;openAuth('reset');$('email').value=email||'';};
$('reset-demo').onclick=()=>confirmAction('Reset demo data?','This replaces your local demo applications with the original examples.',()=>{state.jobs=demoSeed();saveDemo();render();toast('Demo data restored.');},'Reset demo');

/* Data */
function activeTable(){if(!db)throw new Error('Account service unavailable.');return db.from('applications');}
async function loadJobs(){
 if(state.mode!=='account')return;const token=++state.request;state.loading=true;$('load-error').hidden=true;render();
 try{
  const records=[];
  for(let offset=0;;offset+=500){const {data,error}=await activeTable().select('*').order('applied_on',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);if(error)throw error;if(token!==state.request||state.mode!=='account')return;records.push(...(data||[]));if(!data||data.length<500)break;}
  state.jobs=records;state.loaded=true;$('connection-badge').classList.remove('error');
 }catch(err){if(token!==state.request)return;$('load-error').hidden=false;$('load-error-message').textContent='Could not load applications: '+(err.message||'Please check the connection.');$('connection-badge').classList.add('error');}
 finally{if(token===state.request){state.loading=false;render();}}
}
$('retry-load').onclick=loadJobs;
function openJob(job=null,status='Applied'){
 $('job-form').reset();state.editingId=job?.id??null;
 $('job-dialog-title').textContent=job?'Edit application':'New application';$('job-dialog-subtitle').textContent=job?'Update the details of your opportunity.':'Add an opportunity to your workspace.';$('job-submit').textContent=job?'Save changes':'Save application';
 $('company').value=job?.company||'';$('role').value=job?.role||'';$('status').value=job?.status||status;$('applied_on').value=job?.applied_on||dateString(new Date());message('job-message');openDialog('job-dialog');
}
$('top-add').onclick=()=>openJob();
$('job-dialog').addEventListener('close',()=>{state.editingId=null;message('job-message');});
$('job-form').onsubmit=async e=>{
 e.preventDefault();const job={company:$('company').value.trim(),role:$('role').value.trim(),status:$('status').value,applied_on:$('applied_on').value};
 if(!job.company||!job.role||!job.applied_on||!STATUSES.includes(job.status)){message('job-message','Complete every required field.',true);return;}
 const editingId=state.editingId,mode=state.mode,userId=state.user?.id,b=$('job-submit');
 busy(b,true,'Saving…');message('job-message');
 try{
  if(mode==='demo'){
   if(editingId!==null)state.jobs=state.jobs.map(x=>x.id===editingId?{...x,...job}:x);else state.jobs.unshift({id:uid(),...job});saveDemo();
  }else if(mode==='account'){
   const result=editingId!==null?await activeTable().update(job).eq('id',editingId).select():await activeTable().insert(job).select();
   if(result.error)throw result.error;if(!result.data?.length)throw new Error('The application could not be saved. Check account permissions.');
   if(state.mode!==mode||state.user?.id!==userId)return;
   const saved=result.data[0];if(editingId!==null)state.jobs=state.jobs.map(x=>x.id===editingId?saved:x);else state.jobs.unshift(saved);
  }else throw new Error('Open a workspace first.');
  closeDialog('job-dialog');render();toast(editingId!==null?'Application updated.':'Application added.');
 }catch(err){message('job-message',err.message||'Could not save this application.',true);}finally{busy(b,false);}
};
function confirmAction(title,body,fn,label='Delete'){
 $('confirm-title').textContent=title;$('confirm-text').textContent=body;$('confirm-action').textContent=label;state.confirm=fn;openDialog('confirm-dialog');
}
$('confirm-dialog').addEventListener('close',()=>{state.confirm=null;});
$('confirm-action').onclick=async()=>{const fn=state.confirm;if(!fn)return;const b=$('confirm-action');busy(b,true,'Working…');try{await fn();closeDialog('confirm-dialog');}catch(err){toast(err.message||'Could not complete the action.','error');}finally{busy(b,false);}};
function requestDelete(job){confirmAction('Delete application?','Remove '+job.role+' at '+job.company+'? This cannot be undone.',async()=>{
 const mode=state.mode,userId=state.user?.id;
 if(mode==='account'){const {data,error}=await activeTable().delete().eq('id',job.id).select();if(error)throw error;if(!data?.length)throw new Error('Application was not deleted. Check account permissions.');}
 if(state.mode!==mode||state.user?.id!==userId)return;
 state.jobs=state.jobs.filter(x=>x.id!==job.id);if(mode==='demo')saveDemo();render();toast('Application deleted.');
},'Delete application');}
async function moveJob(job,status){
 if(!STATUSES.includes(status)||job.status===status)return;
 const mode=state.mode,userId=state.user?.id;
 try{
  if(mode==='demo'){job.status=status;saveDemo();}
  else if(mode==='account'){const {data,error}=await activeTable().update({status}).eq('id',job.id).select();if(error)throw error;if(!data?.length)throw new Error('Status update was not saved.');if(state.mode!==mode||state.user?.id!==userId)return;state.jobs=state.jobs.map(x=>x.id===job.id?data[0]:x);}
  render();toast('Moved to '+status+'.');
 }catch(err){toast(err.message||'Unable to update status.','error');}
}

/* Workspace navigation */
const viewInfo={
 overview:['YOUR CAREER WORKSPACE',()=> 'Welcome back, '+name().split(' ')[0]+'.','Here’s what’s happening in your job search.'],
 applications:['MANAGE OPPORTUNITIES','Applications','Find, organize, and update every application.'],
 pipeline:['VISUALIZE PROGRESS','Pipeline','See where each opportunity stands in your job search.'],
 analytics:['MEASURE YOUR PROGRESS','Analytics','Get a clearer picture of your job search activity.'],
 settings:['YOUR WORKSPACE','Settings','Manage your account, preferences and data.']
};
function showView(view){
 if(!viewInfo[view])return;state.view=view;
 document.querySelectorAll('.view').forEach(s=>s.hidden=s.id!=='view-'+view);
 document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 $('breadcrumb').textContent=view[0].toUpperCase()+view.slice(1);const info=viewInfo[view];$('view-eyebrow').textContent=info[0];$('view-title').textContent=typeof info[1]==='function'?info[1]():info[1];$('view-subtitle').textContent=info[2];$('page-header-actions').replaceChildren();if(view==='settings')updateProfile();closeSidebar();render();window.scrollTo(0,0);
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>showView(b.dataset.view));document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>showView(b.dataset.go));$('profile-side').onclick=()=>showView('settings');
function closeSidebar(){$('sidebar').classList.remove('open');$('sidebar-overlay').hidden=true;}
$('mobile-menu').onclick=()=>{$('sidebar').classList.add('open');$('sidebar-overlay').hidden=false;};$('sidebar-overlay').onclick=closeSidebar;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSidebar();});
$('search').oninput=()=>{state.page=1;renderApplications();};$('filter').onchange=()=>{state.page=1;renderApplications();};$('sort').onchange=()=>{state.page=1;renderApplications();};$('pipeline-search').oninput=renderPipeline;$('activity-range').onchange=renderOverview;

/* Presentation of data — use textContent for all user-supplied values */
function count(s){return state.jobs.filter(j=>j.status===s).length;}
function matches(j,q){return (j.company+' '+j.role).toLowerCase().includes(q.toLowerCase().trim());}
function sorted(jobs=state.jobs,sort='newest'){return [...jobs].sort((a,b)=>sort==='oldest'?String(a.applied_on).localeCompare(String(b.applied_on)):sort==='company'?a.company.localeCompare(b.company):sort==='role'?a.role.localeCompare(b.role):String(b.applied_on).localeCompare(String(a.applied_on)));}
function stat(label,value,foot,icon,accent=''){const card=el('article',null,'stat-card'),top=el('div',null,'stat-label');top.append(el('span',label),el('span',icon,'stat-icon '+accent));card.append(top,el('strong',state.loading&&!state.loaded?'—':value),el('small',foot));return card;}
function companyAvatar(company){const letters=(company||'?').trim().split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();let h=0;for(const ch of company||'')h=(h+ch.charCodeAt(0))%4;return el('span',letters||'?', 'company-avatar '+['mint','purple','blue','peach'][h]);}
function chip(status){return el('span',status,'status-chip '+(STATUSES.includes(status)?status.toLowerCase():'unknown'));}
function empty(msg,detail,action){const box=el('div',null,'empty');box.append(el('span',state.loading?'…':'▤','empty-icon'),el('h3',msg),el('p',detail));if(action)box.append(button(action[0],action[1],'btn primary small'));return box;}
function renderTable(container,jobs,mode='full'){
 container.replaceChildren();if(state.loading&&!state.loaded){container.append(empty('Loading applications…','Your workspace is being loaded.'));return;}
 if(!jobs.length){const noJobs=!state.jobs.length;container.append(empty(noJobs?'No applications yet':'No matching applications',noJobs?'Add your first opportunity to start tracking your job search.':'Try another search or change your status filter.',noJobs?['+ Add application',()=>openJob()]:['Clear filters',()=>{$('search').value='';$('filter').value='All';state.page=1;renderApplications();}]));return;}
 const wrap=el('div',null,'table-wrap'),table=el('table',null,'job-table'),thead=el('thead'),tr=el('tr');
 ['Role / Company','Status','Date applied','Actions'].forEach(t=>{const th=el('th',t);th.scope='col';tr.append(th);});thead.append(tr);table.append(thead);const tbody=el('tbody');
 jobs.forEach(j=>{
  const row=el('tr'),cell=el('td'),role=el('div',null,'role-cell'),text=el('div');text.append(el('b',j.role),el('small',j.company));role.append(companyAvatar(j.company),text);cell.append(role);row.append(cell);
  const s=el('td');s.append(chip(j.status));row.append(s,el('td',dateDisplay(j.applied_on),'muted-cell'));
  const a=el('td'),actions=el('div',null,'row-actions');
  actions.append(button('Edit',()=>openJob(j),'icon-btn action-text','Edit '+j.role),button('Delete',()=>requestDelete(j),'icon-btn action-text delete','Delete '+j.role));a.append(actions);row.append(a);tbody.append(row);
 });
 table.append(tbody);wrap.append(table);container.append(wrap);
}
function stages(container){
 const total=state.jobs.length,block=el('div',null,'stage-block'),strip=el('div',null,'stage-strip');strip.setAttribute('aria-hidden','true');
 STATUSES.forEach(s=>{const n=count(s),piece=el('i');piece.style.setProperty('--color',COLORS[s]);piece.style.setProperty('--width',total?n/total*100+'%':'0%');strip.append(piece);});block.append(strip);
 STATUSES.forEach(s=>{const row=el('div',null,'stage-row'),lab=el('span'),dot=el('i');dot.style.setProperty('--color',COLORS[s]);lab.append(dot,document.createTextNode(s));const amount=el('span');amount.append(el('b',count(s)),el('em',total?Math.round(count(s)/total*100)+'%':'0%'));row.append(lab,amount);block.append(row);});container.replaceChildren(block);
}
function graph(container,entries,summary,descriptor){
 container.replaceChildren();const top=el('div',null,'chart-summary');top.append(el('strong',state.loading&&!state.loaded?'—':summary),el('span',descriptor));
 const plot=el('div',null,'chart-plot'),labels=el('div',null,'chart-labels'),max=Math.max(1,...entries.map(x=>x.value));plot.style.setProperty('--n',entries.length);labels.style.setProperty('--n',entries.length);
 entries.forEach(({label,value,full},i)=>{const column=el('div',null,'chart-column');column.title=(full||label)+': '+value+' application'+(value!==1?'s':'');column.setAttribute('aria-label',column.title);
 const bar=el('div',null,'chart-bar');const height=value/max*90+'%';column.style.setProperty('--h',height);bar.style.setProperty('--h',height);bar.style.setProperty('--min',value?'4px':'0');column.append(bar,el('span',value,'bar-value'));plot.append(column);labels.append(el('span',label));});
 container.append(top,plot,labels);
}
function lastDays(n){const entries=[];for(let i=n-1;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const key=dateString(d);entries.push({label:n>14?(i%5===0?String(d.getDate()):''):n>7?String(d.getDate()):d.toLocaleDateString(undefined,{weekday:'short'}),full:dateDisplay(key),value:state.jobs.filter(j=>j.applied_on===key).length});}return entries;}
function renderOverview(){
 if(state.view!=='overview')return;
 const total=state.jobs.length,last7=lastDays(7).reduce((s,x)=>s+x.value,0);
 $('view-title').textContent='Welcome back, '+name().split(' ')[0]+'.';
 $('overview-stats').replaceChildren(stat('Applications',total,last7+' submitted in last 7 days','▤'),stat('In interview',count('Interview'),'Currently interviewing','◷','amber'),stat('Offers',count('Offer'),'Current job offers','✓'),stat('Rejected',count('Rejected'),'Closed opportunities','×','rose'));
 const period=Number($('activity-range').value)||7,entries=lastDays(period);graph($('activity-chart'),entries,entries.reduce((s,x)=>s+x.value,0),'applications in this period');stages($('stage-chart'));renderTable($('recent-table'),sorted().slice(0,5),'recent');
}
function renderApplications(){
 if(state.view!=='applications')return;
 const query=$('search').value,filter=$('filter').value,sort=$('sort').value,list=sorted(state.jobs.filter(j=>matches(j,query)&&(filter==='All'||j.status===filter)),sort),size=10,pages=Math.max(1,Math.ceil(list.length/size));state.page=Math.min(Math.max(1,state.page),pages);
 $('table-meta').textContent=state.loading&&!state.loaded?'Loading applications…':list.length+' of '+state.jobs.length+' applications';
 const offset=(state.page-1)*size;renderTable($('applications-table'),list.slice(offset,offset+size));const pagination=$('pagination');pagination.replaceChildren();if(list.length>size){const controls=el('div');const prev=button('Previous',()=>{state.page--;renderApplications();},'btn outline small'),next=button('Next',()=>{state.page++;renderApplications();},'btn outline small');prev.disabled=state.page===1;next.disabled=state.page>=pages;controls.append(prev,next);pagination.append(el('span','Page '+state.page+' of '+pages),controls);}
}
function renderPipeline(){
 if(state.view!=='pipeline')return;
 const board=$('pipeline-board');board.replaceChildren();
 STATUSES.forEach(status=>{
   const filtered=sorted(state.jobs.filter(j=>j.status===status&&matches(j,$('pipeline-search').value)));
   const column=el('article',null,'pipeline-column'),header=el('div',null,'column-header'),label=el('div'),dot=el('i');dot.style.setProperty('--color',COLORS[status]);label.append(dot,document.createTextNode(status),el('small',filtered.length));
   header.append(label,button('+',()=>openJob(null,status),'icon-btn','Add '+status+' application'));column.append(header);
   const cards=el('div',null,'board-cards');
   if(!filtered.length)cards.append(el('div',state.loading?'Loading…':'No applications','board-empty'));
   filtered.forEach(job=>{
    const card=el('article',null,'board-card');card.draggable=true;card.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',String(job.id));e.dataTransfer.effectAllowed='move';});
    const top=el('div',null,'board-card-top');top.append(companyAvatar(job.company),button('Edit',()=>openJob(job),'icon-btn action-text','Edit '+job.role));card.append(top,el('h3',job.role),el('p',job.company),el('small',dateDisplay(job.applied_on)));cards.append(card);
   });
   column.append(cards);column.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='move';column.classList.add('dragover');});column.addEventListener('dragleave',e=>{if(!column.contains(e.relatedTarget))column.classList.remove('dragover');});column.addEventListener('drop',e=>{e.preventDefault();column.classList.remove('dragover');const job=state.jobs.find(j=>String(j.id)===e.dataTransfer.getData('text/plain'));if(job)moveJob(job,status);});board.append(column);
 });
}
function renderAnalytics(){
 if(state.view!=='analytics')return;
 const total=state.jobs.length,companies=new Map();state.jobs.forEach(j=>companies.set(j.company,(companies.get(j.company)||0)+1));
 $('analytics-stats').replaceChildren(stat('Total applications',total,'All tracked opportunities','▤'),stat('Companies',companies.size,'Distinct company names','▧','blue'),stat('Interview share',total?Math.round(count('Interview')/total*100)+'%':'0%','Currently in interview','◷','amber'),stat('Offer share',total?Math.round(count('Offer')/total*100)+'%':'0%','Currently marked as offer','✓'));
 const months=[];for(let i=5;i>=0;i--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);const prefix=dateString(d).slice(0,7);months.push({label:d.toLocaleDateString(undefined,{month:'short'}),full:d.toLocaleDateString(undefined,{month:'long',year:'numeric'}),value:state.jobs.filter(j=>String(j.applied_on).startsWith(prefix)).length});}
 graph($('monthly-chart'),months,months.reduce((s,x)=>s+x.value,0),'applications in 6 months');stages($('analytics-stages'));const breakdown=$('company-breakdown');breakdown.replaceChildren();
 if(!companies.size){breakdown.append(empty('No company data yet','Add some applications to see where you’ve applied.',['+ Add application',()=>openJob()]));return;}
 const ranks=[...companies.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,8);ranks.forEach(([company,n])=>{const row=el('div',null,'company-break-row'),track=el('div',null,'company-break-track'),bar=el('i');bar.style.setProperty('--width',n/ranks[0][1]*100+'%');track.append(bar);row.append(el('b',company),track,el('span',n));breakdown.append(row);});
}
function render(){if(state.mode==='landing')return;$('side-count').textContent=state.jobs.length;renderOverview();renderApplications();renderPipeline();renderAnalytics();}

/* CSV export with protection against spreadsheet formula injection */
function exportCSV(){
 if(!state.jobs.length){toast('There are no applications to export.','error');return;}
 const escapeCSV=value=>{let text=String(value??'');if(/^[\s]*[=+@-]/.test(text)||/^[\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
 const rows=[['Company','Role','Status','Application date'],...sorted().map(j=>[j.company,j.role,j.status,j.applied_on])];
 const csv='\uFEFF'+rows.map(row=>row.map(escapeCSV).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=el('a');a.href=url;a.download='jobtrack-applications-'+dateString(new Date())+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSV exported.');
}
['export-side','export-list','settings-export'].forEach(id=>$(id).onclick=exportCSV);
