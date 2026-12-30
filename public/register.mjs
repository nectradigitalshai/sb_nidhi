export function renewalSchedule(p,date){
 const start=Date.parse(p.Date),end=Date.parse(date),day=86400000;
 function due(i){
  if(p.Category==='DD')return start+i*day;
  const d=new Date(start),m=d.getUTCMonth()+i,y=d.getUTCFullYear();
  return Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()))
 }
 let lo=p.paid,hi=+p.Count;
 while(lo<hi){const mid=Math.floor((lo+hi)/2);if(due(mid)<=end)lo=mid+1;else hi=mid}
 const next=due(p.paid);
 return {pending:lo-p.paid,next:new Date(next).toISOString().slice(0,10),late:Math.max(0,(end-next)/day)*(+p.Late||0)}
}
export function currentScope(records,today){
 const closed=new Set(records.filter(r=>['Close','Maturity'].includes(r.Type)).map(r=>r.Account));
 const accounts=new Set(),holders=new Set(),known=new Set();
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 for(const p of records){
  if(p.Type!=='Policy')continue;
  known.add(p.Member);
  if(!p.Account||closed.has(p.Account)||!valid(p.Date)||p.Date>today)continue;
  if(p.Category!=='Saving'&&(!valid(p.Due)||p.Due<today))continue;
  accounts.add(p.Account);holders.add(p.Member);
 }
 return {accounts,holders,known};
}
export function mount(root,data){
const businessDate=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
const scope=currentScope(data.records,businessDate);
const inScope=r=>!r.Account||scope.accounts.has(r.Account);

const {imported,records,version,token,rights,operator,members,register,loans}=data;
const log=records.filter(x=>x.Origin!=='Import');
root.innerHTML="\n<header><strong>ARYA MANGAL NIDHI LIMITED</strong><nav id=\"nav\"></nav><form method=\"post\"><button name=\"exit\" value=\"1\">Logout</button></form></header>\n<div class=\"bar\">\u2302 &nbsp; User / admin <span>SECURE PORTAL &nbsp;\u00b7&nbsp; Administrator</span></div>\n<div class=\"title\"><h1 id=\"title\"></h1><select id=\"branch\" aria-label=\"Branch\"></select><input type=\"date\" aria-label=\"Dashboard date\" id=\"asof\"><b id=\"today\"></b></div>\n<div role=\"status\" id=\"notice\"></div><main id=\"main\"></main>\n<center><a href=\"#emi\">EMI Calculator</a> &emsp; <a href=\"#birthday\">Today's Birthday</a></center>\n<footer><a href=\"#dashboard\">\u2302 &nbsp; HOME</a><a href=\"#Company\">\u2659 &nbsp; ADMIN</a><form id=\"find\"><input id=\"query\" placeholder=\"Member / Account\" aria-label=\"Member or account\"><button>GO</button></form></footer>\n";
root.querySelector('header form').onsubmit=async ev=>{
 ev.preventDefault();
 const response=await fetch('/api/portal',{method:'POST',body:new URLSearchParams({exit:'1'})});if(!response.ok){alert('Sign out failed. Please retry.');return}
 sessionStorage.clear();location.replace('/');
};
const hasImport=!!imported.Summary?.length;
const sources={Member:'Members',Advisor:'Advisors',Policy:'Plans',Renewal:'Collections',Deposit:'SavingLedger',Withdrawal:'SavingLedger',Head:'Heads',Group:'Groups',Receipt:'Receipts',Payment:'Payments',Search:'Members',Ledger:'Collections',Maturity:'Paid',Chart:'Plan'};
function sourceKey(){return sources[page]||page}
function importAvailable(){return hasImport&&(page==='dashboard'||Array.isArray(imported[sourceKey()]))}
const reference=data.reference;
const original=reference?structuredClone(imported):null;
const days=reference?.days||[];
const latestDay=days.at(-1)?.Date;
function referenceDashboard(){
 const date=$('asof').value;
 const row=days.find(r=>r.Date===date&&r.Branch===(branch.value||'All'));
 if(!row){main.innerHTML=box('Dashboard','No verified dashboard for this date and branch.');return}
 const money=v=>Number(v).toFixed(2);
 function balances(head,lines){
  const total=['TOTAL',...head.slice(1).map((_,i)=>money(sum(lines,r=>+r[i+1])))];
  return '<div class="sheet"><table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+[...lines,total].map(line=>'<tr>'+line.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 }
 const tile=(v,t)=>'<div class="card"><b>'+esc(v)+'</b>'+esc(t)+'</div>';
 const stamp=new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}).replaceAll(' ','-');
 $('today').textContent=stamp;
 main.innerHTML='<style>.refDash .sheet th{background:linear-gradient(180deg,#4c1d95 0%,#2e1065 55%,#1b083c 100%);color:#fef3c7;border-bottom:2.5px solid #f59e0b}.refDash .sheet :is(th,td):not(:first-child){text-align:right}.refDash .sheet tr:last-child{font-weight:800;background:#f5f3ff}.refDash .card b{border-bottom:3.5px solid transparent;border-image:linear-gradient(90deg,#6d28d9,#fbbf24,#b45309) 1;padding:9px 0;width:100%;font-size:clamp(16px,1.65vw,30px)}.refDash .cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}.refDash .cards.two{grid-template-columns:repeat(2,minmax(0,1fr))}@media(min-width:1050px){.grid.refDash{grid-template-columns:minmax(0,1.42fr) minmax(0,1fr)}}@media(max-width:600px){.refDash .cards:not(.two){grid-template-columns:1fr!important}}</style><div class="grid refDash">'+
 box('⌂ DEPOSIT & MEMBER & POLICIES SUMMARY','<div class="cards">'+tile(money(row.Deposit),'TOTAL DEPOSIT')+card(row.Members,'TOTAL MEMBERS','Members')+card(row.NewPolicies,'NEW POLICIES','Plans')+'</div>')+
 box('⌂ BANK & MATURITY SUMMARY','<div class="cards two">'+tile(money(row.Bank),'YES BANK B/L')+card(row.Upcoming,'UPCOMING MATURITY · 7 DAYS','Upcoming')+'</div>')+
 box('⌂ FRESH & RENEWAL SUMMARY','<p>Collection as on '+esc(stamp)+'</p>'+balances(['Branch Name','Fresh','Renewal'],row.Daily))+
 box('⌂ CASH BALANCE SUMMARY',balances(['BRANCH','CASH IN HAND'],row.Cash))+'</div>';

}
function importedDashboard(){
 if(usingReference)return referenceDashboard();

const b=branch.value,match=x=>!b||x.Branch===b,rows=k=>imported[k].filter(match),s=imported.Summary.find(x=>x.Branch===(b||'All'));

const plans=rows('Plans'),c=rows('Collections'),m=rows('Members'),a=rows('Advisors'),u=rows('Upcoming'),cashRows=rows('Cash'),fresh=rows('Daily');
const fmt=n=>'₹'+money(n),tile=(n,t)=>'<div class="card"><b>'+esc(n)+'</b>'+esc(t)+'</div>';
const totals=(rows,keys)=>[...rows,{Branch:'TOTAL',...Object.fromEntries(keys.map(k=>[k,money(sum(rows,x=>+x[k]))]))}];
const breakdown=imported.Cash.filter(match).map(x=>({Branch:x.Branch,Members:m.filter(y=>y.Branch===x.Branch).length,Accounts:plans.filter(y=>y.Branch===x.Branch).length,Collections:c.filter(y=>y.Branch===x.Branch).length}));
const savingsRows=rows('Savings');
const terms=plans.filter(x=>x.Category!=='Saving');
const review=savingsRows.filter(x=>x.Status!=='Matched');
const counts=['DD','RD','FD','MIS'].map(Category=>({Category,Accounts:terms.filter(x=>x.Category===Category).length}));
main.innerHTML='<div class="grid">'+
box('ACTIVE PORTFOLIO','<div class="cards">'+card(m.length,'MEMBERS','Members')+card(plans.length,'ACCOUNTS','Plans')+card(terms.length,'TERM POLICIES','Plans')+'</div>')+
box('SAVINGS','<div class="cards">'+card(savingsRows.length,'OPEN ACCOUNTS','Savings')+card(fmt(sum(savingsRows.filter(x=>x.Status==='Matched'),x=>+x.Balance)),'MATCHED BALANCE','Savings')+card(review.length,'REVIEW REQUIRED','Savings')+'</div><p>Balances under review are excluded from the matched total.</p>')+
box('TERM POLICIES',table(['Category','Accounts'],counts.filter(x=>x.Accounts)))+
box('FOLLOW UP','<div class="cards two">'+card(rows('Due').length,'DUES','Due')+card(u.length,'MATURING IN 7 DAYS','Upcoming')+'</div>')+
box('ACTIVE BY BRANCH',table(['Branch','Members','Accounts'],breakdown))+
'</div>'}
const printPages=['Card','Welcome','Bond','FreshPrint','RenewPrint','SavingPrint','MatPrint','Passbook'];
Object.assign(sources,{Chart:'Chart',Maturity:'Maturity',Rank:'Advisors',Introducer:'Advisors',PolicyAdvisor:'Plans',Transfer:'Plans',Close:'Plans',Reverse:'Collections',Card:'Members',Welcome:'Advisors',Passbook:'Plans',Bond:'Plans',MatPrint:'Paid',Ledger:'Collections',Opening:'Opening'});
function numberValue(v){return Number(String(v??'').replaceAll(',','').replaceAll('₹','').trim())}
function reportRows(k){
 let a=imported[k]||[];
 if(k==='Audit')return a.map(r=>/^https?:/.test(r.Source)?{...r,Source:'Imported report'}:r);
 const index=new Map(imported.Plans.map(p=>[p.Account,p]));
 const enrich=x=>{const p=index.get(x.Account);return {...x,Member:x.Member||p?.Member||'',Branch:x.Branch||p?.Branch||'',Name:x.Name||p?.Name||''}};
 if(['Deposit','Withdrawal'].includes(page))return a.filter(x=>x.Narration===(page==='Deposit'?'deposit':'withdraw'));
 if(['Renewal','Reverse'].includes(page))return a.filter(x=>+x.Renewal>0);
 if(page==='Introducer')return [...a.map(x=>({...x,Kind:'Advisor'})),...imported.Employee.map(x=>({...x,Kind:'Employee'}))];
 if(page==='MatPrint')return imported.Paid.map(enrich);
 if(page==='Maturity')return a.map(enrich);


 if(page==='SavingPrint')return imported.SavingLedger;
 if(['FreshPrint','RenewPrint'].includes(page))return a.map(enrich);
 if(page==='Books'&&!a.length)return [...imported.BookPostings,...imported.Receipts.map(x=>({...x,Kind:'Receipt'})),...imported.Payments.map(x=>({...x,Kind:'Payment'})),...imported.Fund.map(x=>({Voucher:x.Voucher,Kind:'Transfer',Narration:x.Origin+' → '+x.Destination,Amount:x.Amount,Branch:x.Origin,Destination:x.Destination}))];
 if(page==='Ledger')return [...a.map(x=>({Member:x.Member,Name:x.Name,Branch:x.Branch,Account:x.Account,Kind:+x.Renewal>0?'Renewal':'Fresh',Plan:x.Plan,Amount:x.Amount,Mode:x.Mode,Serial:x.Serial,Date:x.Date||'',Receipt:x.Receipt||''})),...imported.SavingLedger.map(x=>({...x,Kind:x.Narration,Plan:'Saving'}))];
 if(page==='Search')return imported.Plans.map(x=>({...x,Mobile:memberIndex.get(x.Member)?.Mobile||''})).concat(imported.Members.filter(m=>!indexByMember.has(m.Code)).map(x=>({...x,Member:x.Code})));
 return a
}
let memberIndex,indexByMember;
function panelFor(x){
 const imported=usingReference?original:data.imported;
 $('printOne').hidden=page==='MatPrint'&&usingReference;
 const paper=$('panelBody'),fmt=Object.entries(x).filter(([k,v])=>v!==''&&v!=null&&k!=='Select').map(([Field,Value])=>({Field:label(Field),Value}));
 let detail='',entries=[];
 if(page==='Company'){detail='<p>Company contact details as imported from the reference site.</p>'}
 else if(page==='Chain'){entries=imported.ChainDetail.filter(r=>r.SourceCode===x.Code);detail=table(['Account','Name','Plan','Amount','Kind'],entries)}
 else if(['Members','Member','Card'].includes(page)){
 entries=imported.Plans.filter(r=>r.Member===x.Code);if(page!=='Card')detail=table(['Account','Plan','Date','Amount','Due'],entries)
 }else if(x.Account&&(!printPages.includes(page)||page==='Passbook')){
 const a=imported.Collections.filter(r=>r.Account===x.Account),b=imported.SavingLedger.filter(r=>r.Account===x.Account);
 detail=(a.length?'<h3>Collection history</h3>'+table(['Serial','Plan','Fresh','Renewal','Late','Amount','Mode'],a):'')+(b.length?'<h3>Savings ledger</h3>'+table(['Date','Receipt','Narration','Amount','Balance','LedgerNet'],b):'');
 if(!detail)detail='<p>No matching transaction rows were supplied.</p>'
 }
 if(page==='Welcome')detail='<p>Welcome to '+esc(company.Name)+', '+esc(x.Name)+'. Your advisor registration details appear above.</p>';
 paper.innerHTML='<div class="paper"><h2>'+esc(company.Name)+'</h2><p>'+esc(company.Address)+'</p><h3>'+esc(page==='MatPrint'&&usingReference?'Maturity account lookup':title[page])+'</h3>'+table(['Field','Value'],fmt)+detail+'<p>Report copy</p></div>';
 $('detailPanel').showModal()
}
function importedReport(){
 const k=sourceKey(),rows=usingReference?referenceRows(page):reportRows(k);
 const heading=page==='Books'&&!imported.Books.length?'Cash vouchers and transfers':title[page];
 const cols=uniq(rows.flatMap(x=>Object.keys(x))).filter(c=>c!=='Select');
 branch.hidden=!cols.includes('Branch');
 const hint=({Users:'User creation is disabled.',Permissions:'Administrator access only.',MatPrint:'No payout verified. Printing disabled.',Savings:'Check available funds before withdrawal.',Paid:'No paid maturities recorded.',RP:'Check vouchers before reconciliation.'})[page]||'';
 main.innerHTML=hint?'<p role="status">'+esc(hint)+'</p>':'';
 if(usingReference&&fields[page]&&!['Users','Permissions'].includes(page)){
  const edit=document.createElement('button');edit.textContent='Open live form';edit.type='button';
  edit.onclick=()=>{mode.value='active';render()};
  main.prepend(edit)
 }
 if(!rows.length){main.insertAdjacentHTML('beforeend',box(heading,'<div class="emptyState"><h3>No entries</h3>'+link(page==='MIS'?'Plans':'Maturity','Review related accounts')+'</div>'));
if(page==='MIS'){
const products=imported.Plan.filter(p=>p.Code.startsWith('MIS'));
report(products,'Code Name Duration Rate','MIS plan options · no payouts posted')
}else if(k==='Paid'&&page!=='MatPrint'&&!usingReference){
branch.hidden=false;const candidates=reportRows('Maturity');report(candidates,'Account Name Branch Plan MaturityValue Due','Maturity review · not paid receipts')
}return}
 if(page==='Savings'&&!usingReference){
 const pending=rows.filter(x=>x.Gap&&(!branch.value||x.Branch===branch.value));
 main.insertAdjacentHTML('beforeend',box('Savings reconciliation','<p>'+pending.length+' accounts to check · ₹'+money(sum(pending,x=>x.Gap))+' net difference. Balance is available to withdraw. Receipt net assumes a zero starting point. Historical differences are excluded until verified.</p>'+link('Deposit','Deposit')+' · '+link('Withdrawal','Withdraw')+' · '+link('SavingLedger','Inspect receipts')));
 }
 const moneyColumn=({SavingLedger:'Amount',Upcoming:'Amount',Plans:'Amount',Fixed:'Amount',Renewal:'Renewal',Reverse:'Renewal',Due:'Amount',Maturity:'MaturityValue',Earnings:'Payable',Pay:'Payable',Voucher:'Payable',Salary:'Net',Advance:'Amount',Deduction:'Amount',Receipt:'Amount',Receipts:'Amount',Payment:'Amount',Payments:'Amount',Fund:'Amount',Deposit:'Amount',Withdrawal:'Amount',Savings:'Balance',Collections:'Amount',FreshPrint:'Amount',RenewPrint:'Amount',DD:'Payable',RD:'Payable',FD:'Payable',Employee:'Salary'})[page];
 const action=page==='MatPrint'?'View account':printPages.includes(page)?'Preview':'View';
 report(rows,cols.join(' '),page==='MatPrint'&&usingReference?'Maturity account lookup':heading,panelFor,action,moneyColumn);
 if(usingReference&&page==='MatPrint')$('print').remove();
 main.insertAdjacentHTML('beforeend','<dialog id="detailPanel"><div class="dialogActions"><button id="printOne">Print / PDF</button><button id="closeOne">Close</button></div><div id="panelBody"></div></dialog>');
 $('printOne').onclick=()=>window.print();$('closeOne').onclick=()=>$('detailPanel').close()
}

'use strict';
const $=id=>document.getElementById(id), main=$('main'),branch=$('branch'),today=businessDate,esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}),round=n=>Math.round((n+1e-8)*100)/100,sum=(a,f=x=>+x.Amount)=>round(a.reduce((v,x)=>v+f(x),0)),uniq=a=>[...new Set(a.filter(Boolean))],of=t=>records.filter(r=>r.Type===t),last=(a,f)=>a.findLast(f),latest=(t,k='Code')=>[...new Map(of(t).map(x=>[x[k],x])).values()],box=(h,b)=>'<section><h2>'+esc(h)+'</h2>'+b+'</section>';
const menu={
Master:'Company:Company|Branch:Branch|Designation:Designation|Plan:Plan|Backdate:Back Date Entries|Users:Users|Fees:Fees Master|Permissions:Assign Permission',
Entry:'Member:Member Registration|Advisor:Advisor Registration|Policy:Plan Purchase|Renewal:Collect Renewal|Deposit:Saving Deposit|Withdrawal:Saving Withdrawal',
Utilities:'Rank:Rank Promotion / Demotion|Introducer:Update Employee / Agent Introducer|PolicyAdvisor:Update Policy Introducer|Transfer:Account Branch Transfer|Reverse:Reverse Renewal|Close:Archive Account',
Payouts:'Voucher:Employee / Agent Voucher|Maturity:Maturity Payout|MIS:MIS Payout|Earnings:Advisor Payout Detail|Pay:Pay Payout|DD:DD Commission Payout Report|FD:FD / MIS Payout Report|RD:RD Payout Report|Chart:Commission Chart Report|Generate:Generate Payout',
'Document Prints':'Card:ID Card|Bond:Bond|FreshPrint:Fresh Receipt|RenewPrint:Renewal Receipt|MatPrint:Maturity Receipt|Passbook:Passbook Print|SavingPrint:Saving Receipt|Welcome:Welcome Letter',
Reports:'Members:Member Report|Advisors:Advisor Report|Collections:Fresh & Renewal Report|Plans:New Plan Report|Chain:Advisor Chain Business Summary|Savings:Saving Account Report|Day:Day End Report|Paid:Paid Maturity Report|Ledger:Member Account Ledger|SavingLedger:Saving Account Ledger|Due:Plan Due Report|Fixed:FD Report|Upcoming:Upcoming Maturity|Certificates:Share Certificates|Audit:Activity Log',
'HRM & Payroll':'Employee:General Employee Entry|Advance:Employee Advance Payment|Salary:Get Salary|Deduction:Sales Deduction',
Accounts:'Group:Account Group|Head:Account Head|Opening:Opening Balance|Receipt:Cash Receipt|Payment:Cash Payment|Groups:List of Account Groups|Heads:List of Account Heads|Receipts:Cash Receipt Voucher Report|Payments:Cash Payment Voucher Report|RP:Receipts & Payments|Books:Ledger|Fund:Branch to Branch Fund Transfer'};
const title={dashboard:'Dashboard',emi:'EMI Calculator',birthday:"Today’s Birthday",Search:'Member / Account Search'},link=(k,t)=>'<a href="#'+k+'">'+esc(t)+'</a>';
$('nav').innerHTML=link('dashboard','Dashboard')+Object.entries(menu).map(([g,l])=>'<details><summary>'+g+'</summary><div>'+l.split('|').map(p=>{let [k,t]=p.split(':');title[k]=t;return link(k,t)}).join('')+'</div></details>').join('');
document.addEventListener('click',e=>document.querySelectorAll('nav details[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('a'))d.open=false}));
const company=of('Company').at(-1)||imported.Company?.[0]||{Name:'ARYA MANGAL NIDHI LIMITED',Address:'SHATRUDHANPUR PHOTAHAWA INAR GORAKHPUR, UTTARPRADESH 273202',Contact:'9026554516'};
document.querySelector('header strong').textContent=company.Name;
const registeredMembers=[...new Map([...(hasImport?[]:members).map(x=>({...x,Id:'backup',Date:x.Registered})),...latest('Member').map(x=>({...x,Registered:x.Registered??x.Date}))].map(x=>[x.Code,x])).values()],allMembers=registeredMembers.filter(m=>scope.holders.has(m.Code)),branches=uniq([...allMembers.map(x=>x.Branch),'HEAD OFFICE','PARTAWAL BAZAR',...of('Branch').map(x=>x.Name)]).sort();
const advisors=latest('Advisor').map(x=>({...x,Designation:last(of('Rank'),y=>y.Advisor===x.Code)?.Designation||x.Designation,Introducer:last(of('Introducer'),y=>y.Person===x.Code)?.Introducer||x.Introducer})),employees=latest('Employee').map(x=>({...x,Introducer:last(of('Introducer'),y=>y.Person===x.Code)?.Introducer||x.Introducer})),plans=latest('Plan'),rev=new Set(of('Reverse').map(x=>x.Receipt));
const ledger=log.filter(x=>['Policy','Deposit','Withdrawal','Maturity','MIS','Renewal','Reverse'].includes(x.Type)),paidOut=['Withdrawal','Maturity','MIS','Reverse','Pay','Payment','Advance','Salary','Voucher'];
const policies=of('Policy').filter(inScope).map(p=>{
const a=log.filter(x=>x.Account===p.Account),r=a.filter(x=>x.Type==='Renewal'&&!rev.has(x.Id)),Paid=+(p.PaidBase??1)+sum(r,x=>+x.Count),Balance=round(+(p.PrincipalBase??p.Amount)+sum(r,x=>x.Count*p.Amount)+sum(a.filter(x=>x.Type==='Deposit'))-sum(a.filter(x=>x.Type==='Withdrawal'))),closed=a.some(x=>['Maturity','Close'].includes(x.Type));
let due=new Date(p.Date+'T12:00:00');if(p.Category==='RD'){let day=due.getDate();due.setDate(1);due.setMonth(due.getMonth()+Paid);due.setDate(Math.min(day,new Date(due.getFullYear(),due.getMonth()+1,0).getDate()))}else due.setDate(due.getDate()+Paid);
return {...p,Name:allMembers.find(m=>m.Code===p.Member)?.Name,Branch:last(a,x=>x.Type==='Transfer')?.Destination||p.Branch,Advisor:last(a,x=>x.Type==='PolicyAdvisor')?.Advisor||p.Advisor,Status:closed?'Closed':'Active',Balance:closed?0:Balance,Paid,Remaining:+p.Count-Paid,Next:Paid<+p.Count?due.toLocaleDateString('sv-SE'):'',Due:p.Category==='Saving'?'':p.Due}});
const active=policies.filter(x=>x.Status==='Active'),saving=active.filter(x=>x.Category==='Saving'),term=active.filter(x=>x.Category!=='Saving'),collections=log.filter(x=>x.Type==='Policy'||x.Type==='Renewal'&&!rev.has(x.Id));
function statement(rows){
let totals=new Map();return rows.map(x=>{
let net=round((totals.get(x.Account)||0)+(paidOut.includes(x.Type)?-1:1)*x.Amount);totals.set(x.Account,net);return {...x,Net:net,State:rev.has(x.Id)?'Reversed':x.Type==='Reverse'?'Reversal':'Posted'}})}
const cash=log.filter(x=>[...paidOut,'Policy','Deposit','Renewal','Receipt','Fund','Opening'].includes(x.Type)).flatMap(x=>x.Type==='Fund'?[{...x,Value:-x.Amount},{...x,Branch:x.Destination,Value:+x.Amount}]:[{...x,Value:paidOut.includes(x.Type)?-x.Amount:+x.Amount}]).map(x=>({...x,Credit:Math.max(0,x.Value),Debit:Math.max(0,-x.Value)}));
const batches=of('Generate').flatMap(b=>advisors.map(a=>{let rows=collections.filter(x=>x.Advisor===a.Code&&x.Category===b.Category&&+x.Id<+b.Id&&x.Date>=b.From&&x.Date<=b.To);return {Batch:b.Id,Category:b.Category,Advisor:a.Code,Name:a.Name,From:b.From,To:b.To,Amount:sum(rows,x=>round((+x.Amount-(x.Type==='Renewal'?+x.Late||0:0)+(+x.Discount||0))*x.Commission/100)),Status:of('Pay').some(x=>x.Batch===b.Id&&x.Advisor===a.Code)?'Paid':'Pending'}}).filter(x=>x.Amount>0));
branch.add(new Option('All branches',''));branches.forEach(b=>branch.add(new Option(b,b)));branch.value=sessionStorage.branch||'';if(branch.selectedIndex<0)branch.selectedIndex=0;
$('asof').value=today;
const table=(cols,rows,action)=>'<div class="sheet"><table><thead><tr>'+cols.map(c=>'<th>'+esc(label(c))+'</th>').join('')+(action?'<th>Action</th>':'')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr>'+cols.map(c=>'<td>'+esc(r[c]===0?'0':r[c]||'—')+'</td>').join('')+(action?'<td>'+action(r,i)+'</td>':'')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':'<p>No matching records. Check the selected branch, search and date range.</p>')+'</div>';
const label=k=>({LedgerNet:'Receipt net',Gap:'Unverified difference',MinNet:'Lowest receipt net',Confirmed:'Opening per source',Available:'Available to withdraw',SelfBusiness:'Self business',TeamBusiness:'Team business',MemberFee:'Member fee',ShareFee:'Share fee',AdvisorFee:'Advisor fee',SourceCode:'Advisor code',LastPayment:'Last payment',ClosesTo:'Closes to',SourceName:'Source name',Registered:'Registration date',Status:'Status',Contact:'Web contact',Id:'Ref',Category:'Type',MaturityValue:'Maturity amount',Date:'Posting date',DOB:'Date of birth',Rate:'Interest %',Commission:'Commission %',MISAmount:'Monthly MIS',Late:'Late fee',Days:'Days allowed',Code:'Code',Months:'Duration (months)',Count:'Instalments',Mode:'Cash / bank',Due:'Maturity date',Next:'Next due',From:'From date',To:'To date',Period:'Salary month',NewAdvisor:'New advisor',BM:'Month',BD:'Day',Father:'Father / spouse',OpeningBalance:'Opening balance'})[k]||k;
let usingReference=false;
const mode=document.createElement('select');
mode.setAttribute('aria-label','Data view');
mode.add(new Option('Reports · 24 Dec 2026','source'));
mode.add(new Option('Active accounts · live','active'));
branch.before(mode);
mode.value=sessionStorage.aryaView==='active'?'active':'source';
mode.onchange=()=>{if(!fields[page])sessionStorage.aryaView=mode.value;render()};
let searchText='',page;
function report(data,columns,heading=title[page],edit=null,actionLabel='Edit',sumKey=null){
if(!usingReference&&!['Audit','MatPrint','Paid'].includes(page))data=data.filter(inScope);
const cols=columns.split(' '),key=cols.find(c=>['Date','Registered','Disbursed','From','Due'].includes(c)&&data.some(x=>x[c])),dates=key?'<label>From<input type=date id="start"></label><label>To<input type=date id="end"></label>':'';
main.insertAdjacentHTML('beforeend',box(heading,'<div class="tools"><input type="search" id="filter" placeholder="Search all columns" aria-label="Search report">'+dates+'<span id="total"></span><button id="prev">Previous</button><button id="next">Next</button><button id="print">PDF / Print</button></div><div id="rows"></div>'));
if(usingReference&&key&&['Plans','Fixed','RD','DD','FD'].includes(page)){
 $('start').value=latestDay.slice(0,8)+'01';$('end').value=latestDay;
}
let i=0,rows=[],sortKey='',direction=1;const filter=$('filter');filter.value=searchText;searchText='';
const category=cols.find(c=>['Status','Kind','Role','Narration','Category','Mode','Plan'].includes(c)&&uniq(data.map(x=>x[c])).length>1&&uniq(data.map(x=>x[c])).length<40);
const pick=document.createElement('select');pick.setAttribute('aria-label','Filter by category');
if(category){pick.add(new Option('All · '+label(category),''));uniq(data.map(x=>x[category])).sort().forEach(v=>pick.add(new Option(v,v)));filter.after(pick);pick.onchange=()=>{i=0;show()}}
const reset=document.createElement('button');reset.type='button';reset.textContent='Clear filters';reset.className='subtle';$('total').before(reset);
reset.onclick=()=>{i=0;filter.value='';pick.value='';sortKey='';direction=1;if(key){$('start').value='';$('end').value=''}if(!branch.hidden){branch.value='';sessionStorage.branch=''}show()};
function show(full=false){rows=data.filter(r=>(!pick.value||r[category]===pick.value)).filter(r=>(!r.Branch||!branch.value||branch.hidden||r.Branch===branch.value)&&(!key||(!$('start').value||r[key]>=$('start').value)&&(!$('end').value||r[key]<=$('end').value))&&cols.some(c=>String(r[c]??'').toLowerCase().includes(filter.value.trim().toLowerCase())));
if($('ledgerTotals'))$('ledgerTotals').textContent='Receipts ₹'+money(sum(rows,x=>x.Credit))+' · Payments ₹'+money(sum(rows,x=>x.Debit))+' · Net ₹'+money(sum(rows,x=>x.Value));
if(sortKey){const cmp=new Intl.Collator('en-IN',{numeric:true,sensitivity:'base'});rows.sort((a,b)=>{let l=a[sortKey]??'',r=b[sortKey]??'';return direction*(l!==''&&r!==''&&Number.isFinite(numberValue(l))&&Number.isFinite(numberValue(r))?numberValue(l)-numberValue(r):cmp.compare(String(l),String(r)))})}
const view=full?rows:rows.slice(i,i+25);
const metric=usingReference&&['Renewal','MatPrint','Maturity','Policy','Deposit','Withdrawal','Member','Advisor'].includes(page)?null:sumKey||(!importAvailable()||fields[page]?cols.includes('Amount')?'Amount':null:null);
$('rows').innerHTML=table(cols,view,edit&&!full?(x,j)=>'<button data-row="'+j+'">'+esc(actionLabel)+'</button>':null);
if(!rows.length&&$('rows').querySelector('p'))$('rows').querySelector('p').textContent=data.length?'No matching records. Clear filters to see all rows.':'No entries recorded for this section.';
if(!full)$('rows').querySelectorAll('th').forEach((th,j)=>{if(!cols[j])return;const btn=document.createElement('button');btn.type='button';btn.textContent=th.textContent+(sortKey===cols[j]?(direction===1?' ↑':' ↓'):' ↕');btn.className='sortbtn';th.setAttribute('aria-sort',sortKey===cols[j]?(direction===1?'ascending':'descending'):'none');btn.onclick=()=>{direction=sortKey===cols[j]?-direction:1;sortKey=cols[j];i=0;show()};th.replaceChildren(btn)});
$('rows').querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>edit(view[+b.dataset.row]));
$('total').textContent=(rows.length?i+1:0)+'–'+Math.min(i+25,rows.length)+' of '+rows.length+(metric&&rows.length&&rows.every(x=>Number.isFinite(numberValue(x[metric])))?' · '+label(metric)+' ₹ '+money(sum(rows,x=>numberValue(x[metric]))):'');$('prev').disabled=!i;$('next').disabled=i+25>=rows.length}
for(let e of [filter,$('start'),$('end')])if(e)e.oninput=()=>{i=0;show()};$('prev').onclick=()=>{i-=25;show()};$('next').onclick=()=>{i+=25;show()};$('print').onclick=()=>{show(true);window.print();show()};show()}
const fields={
Company:'Name Address Contact',Branch:'Name Address? Contact?',Designation:'Name Rank?',Plan:'Category Code Name Months Rate Late Commission',Backdate:'Branch Days',Users:'Username Name Status Password?',Permissions:'Username Access',Fees:'Name Fee Remarks?',Group:'Name Nature',Head:'Group Name',Opening:'Branch Mode Amount Remarks?',
Member:'Code Branch Name Father? DOB? Mobile? Gender? Application? Certificate? Shares? Address? Introducer? Nominee?',Advisor:'Code Branch Name Designation Mobile? Introducer? Address?',Employee:'Code Branch Name Designation Salary Mobile? Introducer? Address?',
Policy:'Account Member Branch Plan Advisor? Amount MaturityValue? MISAmount? Mode Remarks?',Renewal:'Account Count Late Discount Amount Mode Collector? Remarks?',Deposit:'Account Amount Mode Remarks?',Withdrawal:'Account Amount Mode Remarks?',
Rank:'Advisor Designation Remarks?',Introducer:'Person Introducer Remarks?',PolicyAdvisor:'Account NewAdvisor Remarks?',Transfer:'Account Destination Remarks?',Reverse:'Receipt Remarks',Close:'Account Remarks',
Voucher:'Person Branch Amount Mode Remarks',Maturity:'Account Amount Mode Remarks?',MIS:'Account Amount Mode Remarks?',Generate:'Category From To',Pay:'Batch Advisor Branch Amount Mode Remarks?',
Advance:'Employee Period Branch Amount Mode Remarks?',Salary:'Employee Period Branch Amount Mode Remarks?',Deduction:'Employee Period Branch Amount Remarks',Receipt:'Branch Head Amount Mode Remarks',Payment:'Branch Head Amount Mode Remarks',Fund:'Branch Destination Amount Mode Remarks'};
const numeric='Days Months Shares Rate Late Commission Salary Fee Amount Discount Count MaturityValue MISAmount Rank'.split(' '),basic=['Code','Name'],bank=['Cash','Yes Bank','Other bank'],planTypes=['DD','RD','FD','MIS','Saving'];
const opts=(a,k='Code',v='Name')=>a.map(x=>[x[k],x[k]+' · '+(x[v]||'')+(x.Member?' · '+x.Member:'')]);
function choices(k){
return {Mode:bank,Status:['Active','Disabled'],Gender:['Female','Male','Other'],Nature:['Assets','Liabilities','Income','Expenses'],Access:['View','Operator','Accountant'],Branch:branches,Destination:branches,Category:k==='Generate'?planTypes.slice(0,4):planTypes,Designation:uniq(['Advisor','Cash Collector','Branch Manager',...of('Designation').map(x=>x.Name)]),Group:uniq(['Cash','Bank','Income','Expenses',...of('Group').map(x=>x.Name)]),Head:uniq(['General','Fees','Office expenses',...of('Head').map(x=>x.Name)]),Member:opts(k==='Policy'?registeredMembers:allMembers),Employee:opts(employees),Advisor:opts(advisors),NewAdvisor:opts(advisors),Person:opts([...employees,...advisors]),Plan:opts(plans),Receipt:of('Renewal').filter(x=>inScope(x)&&!rev.has(x.Id)).map(x=>[x.Id,'#'+x.Id+' · '+x.Account+' · ₹'+x.Amount]),Batch:uniq(batches.filter(x=>x.Status==='Pending').map(x=>x.Batch)),...(k==='Permissions'?{Username:uniq(of('Users').map(x=>x.Username))}:{}),...(k==='Policy'?{}:{Account:opts(({Renewal:term.filter(p=>!p.Review&&p.Remaining>0&&['DD','RD'].includes(p.Category)),Deposit:saving,Withdrawal:saving,Maturity:term,MIS:term.filter(x=>x.Category==='MIS'),Close:saving})[k]||active,'Account')})}}
function input(f,v,options,readonly=false){
let key=f.replace('?',''),attr=' name="'+key+'" '+(f.endsWith('?')?'':'required ')+(readonly?'readonly ':'');
let t=numeric.includes(key)?'number':({Date:'date',DOB:'date',From:'date',To:'date',Period:'month',Password:'password'})[key]||'text';
let control=options?'<select '+attr+'><option value="">Select…</option>'+options.map(o=>{let [a,b]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(a)+'" '+(a===v?'selected':'')+'>'+esc(b)+'</option>'}).join('')+'</select>':'<input '+attr+' type="'+t+'" value="'+esc(v)+'" '+(t==='number'?'min="0" step="'+(['Months','Count','Days','Shares'].includes(key)?1:0.01)+'"':t==='date'?'max="'+today+'"':'maxlength="500"')+'>';
return '<label>'+esc(label(key))+(f.endsWith('?')?'':' *')+control+'</label>'}
function form(k,row={}){
let list=fields[k].split(' '),options=choices(k),def={Date:today,Period:today.slice(0,7),Count:'1',Late:'0',Discount:'0',Commission:'0',Mode:'Cash',Branch:branch.value,Status:'Active',...row};for(const a of ['Gender','Designation','Introducer'])if(def[a]&&options[a]&&!options[a].includes(def[a]))options[a].push(def[a]);if(row.Id)def.Date=today;
const desc={Close:'Archive a zero-balance savings account. All financial history is retained.',Reverse:'Post a compensating entry. Original receipt remains in the audit log.',Policy:'Amount is the first instalment or opening deposit. Use contracted maturity and MIS values from the signed plan.',Permissions:'View reads reports. Operator records entries. Accountant posts vouchers and transfers. Local users can view the full register.',Users:'Use 12 or more characters. Leave password empty when editing to keep the current one.',Opening:'Enter only verified opening balances, once per branch and cash or bank ledger.',Generate:'Calculates commission on eligible local fresh and renewal principal. No external payments are sent.',Salary:'Salary less advances and sales deductions recorded for this period.',Pay:'Select a generated batch and advisor. Payment records a local ledger entry only.',Fees:'Fee schedule for reference. Posting fees requires a separate voucher.',Plan:'DD is daily, RD monthly. FD and MIS use one initial instalment. Saving accounts do not mature.'};
const editable=['Member','Advisor','Employee','Plan','Company','Users','Fees','Designation','Branch','Backdate','Permissions','Head','Group'].includes(k);
const can=rights==='*'||rights==='Operator'&&menu.Entry.includes(k+':')||rights==='Accountant'&&['Fund','Receipt','Payment'].includes(k);
main.innerHTML=can?box((row.Id?'Edit · ':'')+title[k],(desc[k]?'<p>'+desc[k]+'</p>':'')+'<form id="entry"><div class="fields">'+['Date',...list].map(f=>{let a=f.replace('?','');return input(f,def[a],options[a],row.Id&&['Code','Username'].includes(a)||a==='Amount'&&['Renewal','MIS','Maturity','Salary','Pay'].includes(k))}).join('')+'</div><p id="hint"></p><div class="tools"><button type="submit">'+(row.Id?'Save changes':'Submit')+'</button><button type="button" id="reset">Reset</button><span id="msg" role="alert"></span></div></form>'):'';
if(can&&['Member','Advisor','Employee','Policy'].includes(k)){
const first=main.querySelector('section');
first.insertAdjacentHTML('afterbegin','<div class="tools"><button type="button" id="newForm">New</button><button type="button" id="viewList">View register</button></div>');
$('newForm').onclick=()=>{form(k);$('entry').hidden=false;$('entry').querySelector('input').focus()};$('viewList').onclick=()=>{$('entry').hidden=true;$('filter').focus()};
if(!row.Id)$('entry').hidden=false;
}
let key={Users:'Username',Permissions:'Username',Branch:'Name',Designation:'Name',Fees:'Name',Head:'Name',Group:'Name',Backdate:'Branch'}[k]||'Code';
let data=k==='Member'?registeredMembers:k==='Company'?[company]:editable?latest(k,key):k==='Generate'?batches:of(k);
let columns='';
if(hasImport){
 if(k==='Policy')data=policies;
 else if(k==='Advisor')data=advisors;
 else if(k==='Employee')data=employees;
 else if(k==='Head')data=imported.Heads;
 else if(k==='Backdate')data=[...imported.Backdate,...data];
 else if(['Renewal','Deposit','Withdrawal','Receipt','Payment','Maturity'].includes(k))data=reportRows(sourceKey());
 else if(!editable&&k!=='Generate'&&imported[k])data=[...imported[k],...data];
 if(!editable&&data.length&&k!=='Generate')columns=uniq(data.flatMap(x=>Object.keys(x))).filter(c=>!['Origin','PrincipalBase','PaidBase','Revision','Select'].includes(c)).join(' ');
}
report(data.slice().reverse().map(x=>x.Origin==='Import'?{...x,Id:'Imported',SourceId:x.Id}:x),columns?columns:k==='Generate'?'Batch Category Advisor Name From To Amount Status':'Id Date '+list.filter(x=>x!=='Password?').map(x=>x.replace('?','')).join(' '),'Details',editable&&can?x=>{form(k,x.SourceId?{...x,Id:x.SourceId}:x);window.scrollTo(0,0)}:null);
if(hasImport&&['Fees','Users','Permissions','Generate'].includes(k)&&imported[k]?.length){
 const rows=imported[k];main.insertAdjacentHTML('beforeend',box('Reference settings & history',table(Object.keys(rows[0]),rows)));
}
if(!can)return;
const e=$('entry'),el=a=>e.elements.namedItem(a),values=()=>Object.fromEntries(new FormData(e));
function calc(ev){
let v=values(),p=active.find(x=>x.Account===v.Account),hint='';
if(['Withdrawal','Deposit'].includes(k)&&ev?.target===el('Account'))el('Amount').value='';if(k==='Member'&&row.Id)hint='Saving creates a revision. Original records and account history are retained.';if(k==='Renewal'&&!p)el('Amount').value='';if(k==='Withdrawal')el('Amount').max=p?p.Balance:0;if(k==='Member'&&row.Id==='backup')hint='Edits create a local revision. The backup stays unchanged.';
if(k==='Policy'){let plan=plans.find(x=>x.Code===v.Plan),m=registeredMembers.find(x=>x.Code===v.Member);
if(ev?.target===el('Member')&&m)el('Branch').value=m.Branch;
if(plan){hint=plan.Category+' · '+plan.Months+' months · '+plan.Rate+'% interest';for(let [key,need] of [['MaturityValue',plan.Category!=='Saving'],['MISAmount',plan.Category==='MIS']]){el(key).required=need;el(key).parentElement.hidden=!need;if(!need)el(key).value=''}}}
if(p){hint=p.Name+' · '+p.Branch+' · '+p.Category+' · Principal ₹'+money(p.Balance)+' · '+p.Remaining+' instalments remaining'+(p.Due?' · Maturity '+p.Due:'');
if(p.Category==='Saving')hint=p.Member+' · '+p.Name+' · '+p.Branch+' · Available ₹'+money(p.Balance)+(p.Gap?' · Historical difference ₹'+money(p.Gap)+' excluded pending confirmation.'+(p.MinNet<0?' Receipt history goes below zero. Check opening and dates.':''):'');
if(['Deposit','Withdrawal'].includes(k)&&p.Category==='Saving'){
 const amount=Number(v.Amount),after=round(p.Balance+(k==='Deposit'?amount:-amount));
 if(amount>0)hint+=after<0?' · Insufficient available funds.':' · Available after posting ₹'+money(after);
 if(hasImport){
  const filter=$('filter');
  if(filter&&ev?.target===el('Account')){filter.value=p.Account;filter.dispatchEvent(new Event('input'))}
 }
}
else hint=p.Member+' · '+hint+' · Paid '+p.Paid+' of '+p.Count+' · Instalment ₹'+money(p.Amount);
if(p.Review)hint=p.Review;
if(k==='Renewal'){el('Count').max=p.Remaining;if(ev?.target===el('Account')||ev?.target===el('Date'))el('Late').value=round(Math.max(0,(Date.parse(v.Date)-Date.parse(p.Next))/86400000)*p.Late)||0;el('Amount').value=round(v.Count*p.Amount+(+el('Late').value)-v.Discount)}
if(k==='Maturity'||k==='MIS')el('Amount').value=k==='MIS'?p.MISAmount:p.MaturityValue}
if(k==='Salary'||k==='Deduction'||k==='Advance'){let emp=employees.find(x=>x.Code===v.Employee);if(emp&&ev?.target===el('Employee'))el('Branch').value=emp.Branch;
if(emp&&k==='Salary'){let cut=sum(log.filter(x=>['Advance','Deduction'].includes(x.Type)&&x.Employee===v.Employee&&x.Period===v.Period));hint='Salary ₹'+money(emp.Salary)+' · Deductions ₹'+money(cut);el('Amount').value=round(emp.Salary-cut)}}
if(k==='Pay')el('Amount').value=batches.find(x=>x.Batch===v.Batch&&x.Advisor===v.Advisor&&x.Status==='Pending')?.Amount||'';
$('hint').textContent=hint||[...e.querySelectorAll('select[required]')].filter(s=>s.options.length===1).map(s=>'No eligible '+label(s.name).toLowerCase()+' records yet.').join(' ')}
if(k==='Member'&&!row.Id){
 const open=document.createElement('input');open.type='search';open.placeholder='Find existing member by code, name or mobile';open.style.width='min(440px,100%)';open.setAttribute('aria-label',open.placeholder);
 $('viewList').parentElement.append(open);
 open.oninput=()=>{$('filter').value=open.value;$('filter').dispatchEvent(new Event('input'))};
}
if(k==='Member'&&row.Id){
 const linked=policies.filter(p=>p.Member===row.Code);
 if(linked.length){
 const shortcuts=linked.map(p=>'<p>'+esc(p.Account)+' · '+esc(p.Category)+' · '+esc(p.Status)+' '+(p.Status!=='Active'?'':(p.Category==='Saving'?['Deposit','Withdrawal']:p.Remaining>0?['Renewal']:[]).map(k=>'<a href="#'+k+'" data-pick="'+esc(p.Account)+'">'+esc(title[k])+'</a>').join(' · '))+'</p>').join('');
 e.insertAdjacentHTML('afterend',box('Linked accounts',shortcuts));
 main.querySelectorAll('[data-pick]').forEach(a=>a.onclick=()=>sessionStorage.pick=a.dataset.pick)
 }}
if(el('Account')?.tagName==='SELECT'||el('Member')?.tagName==='SELECT'){
 const select=el('Account')?.tagName==='SELECT'?el('Account'):el('Member'),items=[...select.options];
 const find=document.createElement('input');find.type='search';find.placeholder='Find by code, name or account';find.setAttribute('aria-label',find.placeholder);
 select.parentElement.prepend(find);
 find.oninput=()=>{if(['Deposit','Withdrawal'].includes(k)&&$('filter')){$('filter').value='';$('filter').dispatchEvent(new Event('input'))}const q=find.value.trim().toLowerCase(),hits=items.slice(1).filter(o=>o.text.toLowerCase().includes(q));
 select.replaceChildren(items[0],...hits);select.selectedIndex=hits.length===1?1:0;calc({target:select})};
}
if(sessionStorage.pick&&el('Account')?.tagName==='SELECT'){
 el('Account').value=sessionStorage.pick;sessionStorage.removeItem('pick');calc({target:el('Account')})
}
calc();e.oninput=calc;$('reset').onclick=()=>form(k);
e.onsubmit=async ev=>{ev.preventDefault();const button=e.querySelector('button');button.disabled=true;
try{const payload={...values(),Type:k,Revision:row.Id||''};
if(k==='Renewal'||k==='MIS'||k==='Maturity'||k==='Pay'||k==='Salary')if(!payload.Amount)throw Error('Choose eligible records first.');
const res=await fetch('/api/portal',{method:'POST',body:new URLSearchParams({token,version,save:JSON.stringify(payload)})});if(res.status===401){location.reload();return}const reply=await res.json();if(!reply.ok)throw Error(reply.error);sessionStorage.saved=title[k]+' saved to the register.';location.reload()}catch(ex){$('msg').textContent=ex.message;button.disabled=false}}}

const card=(n,t,k)=>'<a class="card" href="#'+k+'"><b>'+esc(n)+'</b>'+esc(t)+'</a>';
function historyChart(rows){
const years=uniq(rows.map(x=>x.Registered?.slice(0,4))).sort().reverse(),counts=years.map(y=>rows.filter(x=>x.Registered?.startsWith(y)).length),max=Math.max(1,...counts);
return years.slice(0,5).map((y,i)=>'<div class="barrow"><span>'+esc(y)+'</span><div><i style="width:'+counts[i]*100/max+'%"></i></div><b>'+counts[i]+'</b></div>').join('')+'<p>'+link('Members','Registration dates')+' · '+rows.filter(x=>x.Registered<'2000').length+' before 2000</p>'}
function dashboard(){
const date=$('asof').value||today,b=branch.value,match=x=>!b||x.Branch===b,bs=b?[b]:branches,roster=allMembers.filter(match),tx=cash.filter(x=>x.Date<=date&&match(x)),day=collections.filter(x=>x.Date===date&&match(x)),bankTotal=sum(tx.filter(x=>x.Mode==='Yes Bank'),x=>x.Value),bal=(x,mode)=>sum(tx.filter(r=>r.Mode===mode&&r.Branch===x),r=>r.Value);
let fresh=bs.map(Branch=>({Branch,Fresh:money(sum(day.filter(x=>x.Branch===Branch&&x.Type==='Policy'))),Renewal:money(sum(day.filter(x=>x.Branch===Branch&&x.Type==='Renewal')))}));
fresh.push({Branch:'TOTAL',Fresh:money(sum(day.filter(x=>x.Type==='Policy'))),Renewal:money(sum(day.filter(x=>x.Type==='Renewal')))});
let amounts=bs.map(Branch=>({Branch,Cash:money(bal(Branch,'Cash')),Bank:money(bal(Branch,'Yes Bank')+bal(Branch,'Other bank'))}));
amounts.push({Branch:'TOTAL',Cash:money(sum(tx.filter(x=>x.Mode==='Cash'),x=>x.Value)),Bank:money(sum(tx.filter(x=>x.Mode!=='Cash'),x=>x.Value))});
let mat=upcoming(date).filter(match);
main.innerHTML='<div class="grid">'+box('⌂  DEPOSIT & MEMBER & POLICIES SUMMARY','<div class="cards">'+card('₹'+money(sum(active.filter(match),x=>x.Balance)),'TOTAL DEPOSIT · ACTIVE PRINCIPAL','Plans')+card(roster.length,'TOTAL MEMBERS','Members')+card(day.filter(x=>x.Type==='Policy').length,'NEW POLICIES · DAY','Policy')+'</div><p>Current principal and members · '+active.filter(match).length+' active accounts</p>')+
box('⌂  BANK & MATURITY SUMMARY','<div class="cards two">'+card('₹'+money(bankTotal),'YES BANK · LOCAL LEDGER','Books')+card(mat.length,'MATURITIES · NEXT 7 DAYS','Upcoming')+'</div><p>'+link('Opening','Opening balances')+' · '+link('Evidence','Backup coverage')+'</p>')+
box('⌂  FRESH & RENEWAL SUMMARY','<p>Local collections on '+date+'</p>'+table(['Branch','Fresh','Renewal'],fresh))+
box('⌂  CASH BALANCE SUMMARY','<p>Local ledger through '+date+'</p>'+table(['Branch','Cash','Bank'],amounts))+
box('⌂  MEMBER REGISTER',table(['Branch','Members','Certificates'],bs.map(Branch=>({Branch,Members:roster.filter(x=>x.Branch===Branch).length,Certificates:roster.filter(x=>x.Branch===Branch&&x.Certificate).length}))))+
box('⌂  REGISTRATION HISTORY',historyChart(roster))+
box('⌂  SAVINGS & POLICY REGISTER',table(['Category','Accounts','Principal'],planTypes.map(Category=>{const items=active.filter(x=>match(x)&&x.Category===Category);return {Category,Accounts:items.length,Principal:money(sum(items,x=>x.Balance))}})))+
box('⌂  RECENT ACTIVITY',log.length?table(['Date','Type','By'],log.slice(-6).reverse()):'<p>Local books are ready for entries.</p><div class="tools">'+link('Plan','Create plan')+link('Policy','Open account')+link('Members','Find member')+'</div>')+'</div>';
}
const upcoming=date=>term.filter(x=>Date.parse(x.Due)>=Date.parse(date)&&Date.parse(x.Due)-Date.parse(date)<=7*86400000);
// Project opening records and unreversed postings once, shared by forms and reports.
function projectRegister(){
 const db=imported,byAccount=new Map(policies.map(x=>[x.Account,x]));
 const clean=({Id,Origin,Type,Revision,PaidBase,PrincipalBase,...row})=>row;
 db.Members=allMembers.map(clean);db.Advisors=advisors.map(clean);db.Employee=employees.map(clean);
 memberIndex=new Map(db.Members.map(x=>[x.Code,x]));indexByMember=new Set(policies.map(x=>x.Member));
 db.Plans=policies.map(clean);db.Fixed=db.Plans.filter(x=>x.Category==='FD');
 db.Upcoming=upcoming(today).map(clean);
 // Receipts are evidence of movements, not authorization to release funds.
 const totals=new Map();
 for(const row of db.SavingLedger){
  const t=totals.get(row.Account)||{Deposits:0,Withdrawals:0,MinNet:0};
  const key=row.Narration==='deposit'?'Deposits':'Withdrawals';
  t[key]=round(t[key]+Number(row.Amount));
  row.LedgerNet=t.LedgerNet=round(t.Deposits-t.Withdrawals);
  t.MinNet=Math.min(t.MinNet,t.LedgerNet);
  totals.set(row.Account,t);
 }
 db.Savings=saving.map(p=>{
  const {Account,Member,Name,Branch,Balance}=p;
  const t=totals.get(Account)||{Deposits:0,Withdrawals:0,LedgerNet:0,MinNet:0};
  const Confirmed=Number(p.PrincipalBase??0),Gap=round(t.LedgerNet-Confirmed);
  const Status=p.Review?'Review':Gap?'Reconcile':'Matched';
  p.Gap=Gap;p.MinNet=t.MinNet;
  return {Account,Member,Name,Branch,Balance,Status,Gap,Confirmed,...t,Mobile:memberIndex.get(Member)?.Mobile};
 });
 const running=new Map();
 for(const p of policies)if(p.Category==='Saving')running.set(p.Account,+(p.PrincipalBase??0));
 for(const x of ledger){
  const p=byAccount.get(x.Account);if(!p||rev.has(x.Id)||x.Type==='Reverse')continue;
  const entry={Receipt:'L-'+x.Id,Date:x.Date,Account:x.Account,Member:p.Member,Name:p.Name,Branch:x.Branch,Amount:x.Amount,Mode:x.Mode,Remarks:x.Remarks||''};
  if(p.Category==='Saving'){
   if(!['Policy','Deposit','Withdrawal'].includes(x.Type))continue;
   const debit=x.Type==='Withdrawal',Balance=round(running.get(p.Account)+(debit?-1:1)*x.Amount);
   running.set(p.Account,Balance);
   db.SavingLedger.push({...entry,Narration:debit?'withdraw':'deposit',Balance,LedgerNet:round(Balance+(p.Gap||0))});
  }else if(x.Type==='Maturity')db.Paid.push(entry);
  else if(['Policy','Renewal'].includes(x.Type)){
   const fresh=x.Type==='Policy';
   const line={...entry,Serial:entry.Receipt,Plan:p.Plan,Fresh:fresh?+x.Amount:0,Renewal:fresh?0:round(x.Count*p.Amount),Late:fresh?0:x.Late,Discount:x.Discount||0,Collector:x.Collector,Advisor:x.Advisor};
   db.Collections.push(line);db[fresh?'FreshPrint':'RenewPrint'].unshift(entry);
   const day=db.Daily.find(y=>y.Branch===x.Branch);
   if(day&&x.Date==='2026-12-18'){day.Fresh=round(+day.Fresh+line.Fresh);day.Renewal=round(+day.Renewal+line.Renewal)}
  }
 }
 db.Due=db.Due.flatMap(x=>{
  const p=byAccount.get(x.Account);if(!p||p.Status==='Closed')return [];
  const added=p.Paid-Number(p.PaidBase??1),Remaining=Math.max(0,+x.Remaining-added);
  return Remaining?[{...x,Name:p.Name,Branch:p.Branch,Remaining,Amount:Math.max(0,+x.Amount-added*p.Amount)}]:[];
 });
 db.Maturity=db.Maturity.filter(x=>byAccount.get(x.Account)?.Status==='Active');
 for(const k of ['Receipt','Payment','Fund'])db[k==='Fund'?k:k+'s'].push(...of(k).map(x=>({...clean(x),Voucher:'L-'+x.Id})));
 db.Groups=latest('Group','Name').map(clean);
 for(const x of log.filter(x=>x.Type==='Head'))db.Heads.push(clean(x));
 db.Day.push(...cash.map(x=>({Date:x.Date,Branch:x.Branch,Kind:x.Type,Credit:x.Credit,Debit:x.Debit,Receipt:'L-'+x.Id})));
 db.Audit.push(...log.map(x=>({Report:x.Type,Imported:x.At,Source:x.By,Receipt:'L-'+x.Id,Account:x.Account,Member:x.Member||x.Code})));
 db.BookPostings=cash.filter(x=>!['Payment','Receipt','Fund'].includes(x.Type)).map(x=>({...clean(x),Kind:x.Type,Voucher:'L-'+x.Id}));
 for(const row of db.Cash)row.Cash=round(+row.Cash+sum(cash.filter(x=>x.Branch===row.Branch&&x.Mode==='Cash'),x=>x.Value));
 for(const row of db.Summary){
  const match=x=>row.Branch==='All'||x.Branch===row.Branch;
  row.Bank=round(+row.Bank+sum(cash.filter(x=>match(x)&&x.Mode==='Yes Bank'),x=>x.Value));
  row.Deposit=round(+row.Deposit+sum(ledger.filter(x=>byAccount.has(x.Account)&&match(x)&&!rev.has(x.Id)&&['Deposit','Withdrawal','Policy','Renewal'].includes(x.Type)),x=>x.Type==='Withdrawal'?-x.Amount:x.Type==='Renewal'?x.Count*byAccount.get(x.Account).Amount:+x.Amount));
 }
}
if(hasImport){
 projectRegister();
 for(const key of ['Collections','ChainDetail','FreshPrint','RenewPrint','SavingPrint','SavingLedger','Due','Fixed','Paid','Upcoming','Maturity','Savings','BookPostings']){
  imported[key]=imported[key].filter(r=>scope.accounts.has(r.Account));
 }
}
const policyCols='Account Member Name Branch Plan Category Amount Balance Paid Remaining Next MaturityValue Due Advisor Status',cashCols='Id Date Branch Type Head Mode Credit Debit Remarks',txCols='Id Date Branch Type Account Member Amount Mode Remarks';
function reports(k){
const r=(data,c)=>report(data,c),date=$('asof').value||today;
switch(k){
case 'Members':case 'Search':case 'birthday':case 'Certificates':{
let q=searchText.toLowerCase(),p=policies.find(x=>x.Account.toLowerCase()===q);
if(k==='Search'&&p)searchText=p.Member;
r(k==='birthday'?allMembers.filter(x=>x.DOB?.slice(5)===today.slice(5)):k==='Certificates'?allMembers.filter(x=>x.Certificate):allMembers,'Code Name Branch Registered Certificate Shares Application Father Gender Mobile DOB Introducer Address');break}
case 'Advisors':r(advisors,'Code Branch Name Mobile Designation Introducer Address');break;
case 'Collections':r(collections,'Id Date Branch Type Account Member Category Advisor Amount Late Discount Mode Collector Remarks');break;
case 'Plans':case 'Fixed':case 'Upcoming':case 'Due':case 'Savings':r(({Plans:policies,Fixed:policies.filter(x=>x.Category==='FD'),Upcoming:upcoming(date),Due:term.filter(p=>p.Next&&p.Next<=date),Savings:policies.filter(p=>p.Category==='Saving')})[k],policyCols);break;
case 'Paid':r(of('Maturity'),txCols);break;
case 'Ledger':case 'SavingLedger':r(statement(ledger.filter(x=>k==='Ledger'||x.Category==='Saving')),txCols+' Net State');break;
case 'Chain':r(advisors.map(x=>{const chain=new Set([x.Code]);for(let i=0;i<advisors.length;i++)advisors.forEach(a=>{if(chain.has(a.Introducer))chain.add(a.Code)});return {...x,Team:chain.size,Direct:money(sum(collections.filter(p=>p.Advisor===x.Code))),Business:money(sum(collections.filter(p=>chain.has(p.Advisor))))}}),'Code Name Branch Team Direct Business');break;
case 'Earnings':case 'DD':case 'RD':case 'FD':r(batches.filter(x=>k==='Earnings'||x.Category===k||k==='FD'&&x.Category==='MIS'),'Batch Category From To Advisor Name Amount Status');break;
case 'Chart':r(plans,'Code Name Category Months Rate Commission Late');break;
case 'Groups':r(latest('Group','Name'),'Name Nature Date');break;
case 'Heads':r(latest('Head','Name'),'Group Name Date');break;
case 'Receipts':case 'Payments':r(of(k==='Receipts'?'Receipt':'Payment'),'Id Date Branch Head Mode Amount Remarks By');break;
case 'RP':case 'Day':case 'Books':{const a=cash.filter(x=>(k!=='Day'||x.Date===date)&&(!branch.value||branch.value===x.Branch));main.innerHTML=box('Local ledger','<span id="ledgerTotals"></span>');r(a,cashCols);break}
case 'Archive':r(register,'Code Name Registered Application Status');break;
case 'Loans':r(loans,'Code Loan Product Disbursed Status Receipts Paid LastPayment');break;
case 'Audit':r(log.slice().reverse(),'Id At By Type Date Branch Account Code Member Revision');break;
case 'Evidence':main.innerHTML=box('Backup reconciliation · 18 December 2026','<p>Arya0013Local_before_superadmin_20261218.bak · 435 tables. The 562 Nidhi IDs are separate from 51 distinct microfinance branch IDs. 25 IDs overlap. No original deposit account numbers are populated in the Nidhi register.</p>'+table(['Source','Rows','Classification'],[{Source:'NidhiMemberDetail',Rows:members.length,Classification:'Nidhi member register'},{Source:'MemberDetails · 0013',Rows:register.length,Classification:'Microfinance registrations'},{Source:'Purchase_Details · 0013',Rows:loans.length,Classification:'Loans, not deposits'},{Source:'Cash receipts · 0013',Rows:66,Classification:'EMI collection ₹3,73,250'},{Source:'Bank receipts · 0013',Rows:10674,Classification:'EMI collection ₹26,05,700'}])+'<p>Three day-end procedures use the name RenewalAmt. They read loan repayments from LoanCardUser or payment_det. All 6,034 payments for branch 0013 match loan IDs and total ₹15,60,450. This matches the paid column across 19,588 loan schedule rows. Counting both would duplicate receipts.</p><p>SQL reports contain 745 members, 828 accounts and 1,744 collections. The source dashboard counts 414 members and 36 maturities, while the detail reports show 745 members and 6 upcoming maturities. Imported rows are separated from backup records and local postings. Local books start with posted entries only.</p><p>'+link('Archive','Branch register')+' · '+link('Loans','Loan records')+'</p>');break;
default:documents(k)}}
function documents(k){
let data=({Card:allMembers,Welcome:allMembers,Bond:policies,Passbook:policies,FreshPrint:policies,RenewPrint:of('Renewal').filter(inScope),SavingPrint:ledger.filter(x=>inScope(x)&&x.Category==='Saving'),MatPrint:of('Maturity').filter(inScope)})[k]||[];
main.innerHTML=box(title[k],'<div class="tools"><select aria-label="Choose document" id="doc"><option value="">Select a record</option>'+data.map((x,i)=>'<option value="'+i+'">'+esc([x.Code,x.Account,x.Name,x.Id?'#'+x.Id:'',x.Date].filter(Boolean).join(' · '))+'</option>').join('')+'</select><button disabled id="pdf">PDF / Print</button></div><article id="paper">'+(data.length?'':'No eligible entries yet.')+'</article>');
$('doc').onchange=()=>{let x=data[$('doc').value];$('pdf').disabled=!x;if(!x){$('paper').innerHTML='';return}
let m=allMembers.find(a=>a.Code===(x.Member||x.Code));
$('paper').innerHTML='<h2>'+esc(company.Name)+'</h2><p>'+esc(company.Address)+'</p><h3>'+esc(title[k])+' · Local copy</h3>'+(k==='Welcome'?'<p>Dear '+esc(m.Name)+', welcome to '+esc(company.Name)+'. Your membership details are listed below.</p>':'')+table(['Field','Value'],Object.entries({Name:m?.Name,...x}).filter(([a,v])=>v&&'Name Date Registered Branch Code Certificate Member Account Plan Amount Status Due MaturityValue Id Mode Remarks'.split(' ').includes(a)).map(([Field,Value])=>({Field,Value})))+(k==='Passbook'?table(['Date','Type','Amount','Mode','Net','State'],statement(ledger.filter(t=>t.Account===x.Account))):'')+(k==='RenewPrint'&&rev.has(x.Id)?'<strong>REVERSED</strong>':'')+'<p>For reconciliation only · Not an issued financial instrument</p>'};$('pdf').onclick=()=>window.print()}
const mirrorPages=new Set(['Card','Welcome','Passbook','Bond','FreshPrint','RenewPrint','SavingPrint','MatPrint','Search','Ledger','Permissions','Renewal','Member','Policy','Deposit','Withdrawal','Advisor']);
function referenceRows(k){
 const byAccount=new Map(original.Plans.map(x=>[x.Account,x]));
 const selected=reference.selectors?.[k];
 if(selected)return selected.map(id=>byAccount.get(id)).filter(Boolean).map(x=>k==='MatPrint'?{...x,Status:'Account lookup only · payout not verified'}:x);
 if(k==='Card'||k==='Member')return original.Members;
 if(k==='Welcome'||k==='Advisor')return original.Advisors;
 if(k==='Bond'||k==='Policy')return original.Plans;
 if(k==='Permissions')return original.Permissions;
 if(k==='Deposit'||k==='Withdrawal')return original.SavingLedger.filter(x=>x.Narration===(k==='Deposit'?'deposit':'withdraw'));
 if(k==='FreshPrint'||k==='RenewPrint')return original[k].map(x=>{
  const p=byAccount.get(x.Account);return {...x,Member:p?.Member,Name:p?.Name,Branch:p?.Branch}
 });
 if(k==='SavingPrint'){
  const byReceipt=new Map(original.SavingLedger.map(x=>[x.Receipt,x]));
  return original.SavingPrint.flatMap(x=>{const r=byReceipt.get(x.Receipt);return r&&r.Amount===x.Amount?[r]:[]})
 }
 if(k==='Ledger')return [...original.Collections.map(x=>({Member:x.Member,Name:x.Name,Branch:x.Branch,Account:x.Account,Kind:+x.Renewal>0?'Renewal':'Fresh',Plan:x.Plan,Amount:x.Amount,Mode:x.Mode,Serial:x.Serial,Date:x.Date||'',Receipt:x.Receipt||''})),...original.SavingLedger.map(x=>({...x,Kind:x.Narration,Plan:'Saving'}))];
 if(k==='Search'){
  const people=new Map(original.Members.map(m=>[m.Code,m]));
  const holders=new Set(original.Plans.map(x=>x.Member));
  return original.Plans.map(x=>({...x,Mobile:people.get(x.Member)?.Mobile})).concat(original.Members.filter(m=>!holders.has(m.Code)).map(m=>({...m,Member:m.Code})))
 }

 const v=reference.reports[k];
 return v===true?original[k]:v;
}
function renewalCollection(){
 mode.hidden=true;
 const people=new Map(registeredMembers.map(x=>[x.Code,x]));
 const accounts=of('Policy').filter(p=>['DD','RD'].includes(p.Category)).map(p=>{
  const updates=log.filter(x=>x.Account===p.Account);
  const paid=Number(p.PaidBase??1)+sum(updates.filter(x=>x.Type==='Renewal'&&!rev.has(x.Id)),x=>+x.Count);
  const name=people.get(p.Member)?.Name||p.Name||'';
  return {...p,name,paid,branch:last(updates,x=>x.Type==='Transfer')?.Destination||p.Branch,
   label:[p.Account,p.Member,name].join(' / '),open:scope.accounts.has(p.Account)&&!p.Review};
 });
 const field=(name,id)=>'<label>'+name+'<input readonly id="'+id+'"></label>';
 main.innerHTML=`<style>
 #renew{position:relative;overflow:hidden;padding:clamp(20px,2.5vw,34px);border:2px solid rgba(255,255,255,0.95);border-radius:20px;background:linear-gradient(160deg,rgba(255,255,255,0.99) 0%,rgba(248,242,255,0.96) 62%,rgba(255,249,235,0.95) 100%);box-shadow:0 8px 0 rgba(76,29,149,0.2),0 14px 0 rgba(180,83,9,0.16),0 30px 58px -18px rgba(46,16,101,0.38),inset 0 2px 0 #fff;animation:fadeSlideUp3D .58s cubic-bezier(.22,1,.36,1) both}
 #renew::before{content:'';position:absolute;top:0;left:0;right:0;height:6px;background:linear-gradient(90deg,#3b0764 0%,#7c3aed 40%,#fbbf24 72%,#b45309 100%)}
 #renew .rcgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px 24px}
 #renew label{display:flex;flex-direction:column;gap:7px;color:#2e1065;font-size:13px;font-weight:750;min-width:0;margin:0}
 #renew input:not([type=checkbox]),#renew select{width:100%;box-sizing:border-box;border:1.5px solid #c4b5fd;border-radius:10px;font:inherit;font-weight:550;padding:10px 13px;height:44px;color:#1e0a3c;background:linear-gradient(180deg,#f8f5ff 0%,#fff 42%);box-shadow:inset 0 3px 7px rgba(46,16,101,.12),0 2px 0 #fff;transition:border-color .2s,box-shadow .2s}
 #renew input:not([type=checkbox]):focus,#renew select:focus{outline:none;border-color:#d97706;background:#fff;box-shadow:0 0 0 4px rgba(251,191,36,.34),0 0 16px -2px rgba(109,40,217,.3)}
 #renew input[readonly]{background:linear-gradient(180deg,#ede9fe 0%,#f5f3ff 100%);color:#4c1d95;border-style:dashed;border-color:#a78bfa}
 #renew .rcdate,#renew .rcfoot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
 #renew .rcdate label{flex-direction:row;align-items:center;font-weight:650;font-size:12.5px}
 #renew .rcdate input{width:auto;margin:0;accent-color:#6d28d9}
 #renew .rcfoot{border-top:2px solid #ede9fe;margin-top:24px;padding-top:18px}
 #rcinfo{flex:1;line-height:1.65;color:#4c3b6b;font-size:13.5px;min-width:200px}
 #renew button:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
 #renew [role=alert]{color:#be123c;font-weight:800;margin-top:8px}
 #renew .lookup{position:relative}
 #rcmatches{position:absolute;top:100%;left:0;right:0;z-index:12;background:rgba(255,255,255,.98);backdrop-filter:blur(12px);border:1.5px solid #c4b5fd;border-radius:12px;box-shadow:0 6px 0 rgba(76,29,149,.16),0 20px 40px -10px rgba(46,16,101,.34);max-height:260px;overflow:auto;margin-top:6px}
 #rcmatches button{display:block;width:100%;text-align:left;color:#2e1065;text-shadow:none;background:transparent;border:0;border-radius:0;box-shadow:none;white-space:normal;padding:11px 14px;border-bottom:1px solid #ede9fe;font-weight:650}
 #rcmatches button:hover,#rcmatches button:focus{background:linear-gradient(90deg,#fef3c7 0%,#f3e8ff 100%);color:#3b0764;transform:none;box-shadow:inset 4px 0 0 #d97706}
 @media(max-width:950px){#renew .rcgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:620px){#renew .rcgrid{grid-template-columns:1fr;gap:15px}}
 </style>
 <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:16px">
 <strong>Nidhi · DD / RD</strong>
 <a href="https://aryanexplus.io/arya-renewal/" target="_blank" rel="noopener noreferrer">Micro · Collect PRD renewal ↗</a>
 </div>
 <form id="renew" autocomplete="off"><div class="rcgrid">
 <label>Branch<select id="rcbranch" required><option value="">Select branch</option></select></label>
 <div class="lookup"><label>Loan ID<input type="search" required id="rcloan" placeholder="Account no. / Member ID / Name" aria-controls="rcmatches"></label><div id="rcmatches" hidden></div></div>
 <label>Payment Type<select id="rctype"><option>Renewal Collect</option></select></label>
 ${field('Plan Name','rcplan')}${field('Opening Amount','rcopening')}${field('Outstanding Amount','rcout')}
 <label>Paid Amount<input id="rcpaid" type="number" required min="0.01" step="0.01" inputmode="decimal"></label>
 ${field('Current Renewal Due','rcdue')}
 <div><div class="rcdate"><label for="rcdate">Date</label><label><input type="checkbox" id="rcback">Back-date entry</label></div><input id="rcdate" style="margin-top:7px" type="date" required readonly></div>
 <label>Payment Mode<select id="rcmode"><option>Cash Accounts</option><option>Bank Accounts</option></select></label>
 <label>Account Head<select required id="rchead"></select></label>
 <label>Remarks<input id="rcremarks" maxlength="500"></label>
 </div><div class="rcfoot"><div id="rcinfo" role="status"></div><button id="rcsubmit" disabled>Submit</button></div><div role="alert" id="rcmsg"></div></form>`;
 const get=id=>$('rc'+id),loan=get('loan'),matches=get('matches'),br=get('branch'),date=get('date'),back=get('back'),paid=get('paid'),submit=get('submit'),head=get('head'),form=$('renew');
 const iso=t=>new Date(t).toISOString().slice(0,10),display=v=>v?.split('-').reverse().join('-'),fixed=n=>(n/100).toFixed(2);
 let selected=null,busy=false;
 for(const b of uniq([...branches,...accounts.map(x=>x.branch)]).sort())br.add(new Option(b,b));
 br.value=branch.value||'';
 function heads(){
  head.replaceChildren();
  for(const h of get('mode').selectedIndex?['Yes Bank','Other bank']:['Cash'])head.add(new Option(h,h))
 }
 function reset(){
  selected=null;submit.disabled=true;paid.disabled=true;
  for(const k of ['plan','opening','out','due','paid','remarks'])get(k).value='';
  get('mode').selectedIndex=0;heads();back.checked=false;back.disabled=true;date.readOnly=true;date.value=date.max=today;
  get('msg').textContent='';get('info').textContent='Select a branch or search for a customer.';
  matches.hidden=true;matches.replaceChildren()
 }
 function refresh(){
  submit.disabled=true;get('msg').textContent='';
  const p=selected;if(!p)return;
  const remaining=Math.max(0,+p.Count-p.paid),unit=Math.round(+p.Amount*100);
  const source=p.Origin==='Import';
  const outstanding=source?Math.round(Number(p.NidhiOutstanding)*100)-(p.paid-Number(p.PaidBase))*unit:remaining*unit;
  if(!Number.isSafeInteger(outstanding)||outstanding<0){paid.disabled=true;get('info').textContent='Nidhi balance requires verification.';return}
  const allowed=p.open&&outstanding>=unit&&remaining>0&&unit>0&&Number.isInteger(remaining);
  paid.disabled=!allowed;
  get('out').value=fixed(outstanding);
  get('due').value='';
  if(!date.value||date.value<date.min||date.value>today){get('info').textContent='Choose a date within the branch limit.';return}
  const q=renewalSchedule(p,date.value);
  get('due').value=fixed(Math.min(outstanding,unit*q.pending));
  const late=Math.round(q.late*100),max=Math.min(remaining,Math.floor(outstanding/unit))*unit+late;
  paid.max=fixed(max);
  const daysLate=p.Category==='DD'?q.pending:Math.max(0,(Date.parse(date.value)-Date.parse(q.next))/86400000);
  const details=' · Due instalments '+q.pending+(source?' · Late days '+daysLate:'');
  get('info').textContent='Paid '+p.paid+' of '+p.Count+details+' · Due till '+display(date.value)+' · ₹'+fixed(unit)+' each'+(remaining?' · Next #'+(p.paid+1)+' due '+display(q.next):'')+' · Opened '+display(p.Date)+' · Max payable ₹'+fixed(max)+(late?' · Late fee ₹'+fixed(late):'');
  if(!allowed){get('msg').textContent=outstanding===0?'No outstanding balance.':outstanding<unit?'Partial balance requires review.':remaining?'Account unavailable for renewal. Check maturity or account status.':'All instalments paid.';return}
  if(!paid.value)return;
  const amount=Math.round(+paid.value*100),count=(amount-late)/unit;
  if(amount>max||!paid.validity.valid||!Number.isInteger(count)||count<1||count>remaining){get('msg').textContent='Enter whole instalments of ₹'+fixed(unit)+(late?' plus ₹'+fixed(late)+' late fee':'')+' within the maximum payable.';return}
  submit.disabled=busy;
  return {Type:'Renewal',Date:date.value,Account:p.Account,Count:String(count),Amount:fixed(amount),Late:fixed(late),Discount:'0',Mode:head.value,Remarks:get('remarks').value.trim(),Collector:'',Revision:''}
 }
 function choose(p){
  reset();selected=p;loan.value=p.label;br.value=p.branch;
  get('plan').value=p.PlanName||p.Plan;get('opening').value=(+p.Amount).toFixed(2);
  const rule=last(of('Backdate'),x=>x.Branch===p.branch)||(original||imported).Backdate.find(x=>x.Branch===p.branch);
  const days=rule&&rule.Enabled!=='No'?Math.max(0,+rule.Days||0):0;
  date.min=[p.Date,'2026-12-18',iso(Date.parse(today)-86400000*days)].sort().at(-1);
  back.disabled=!p.open||date.min>=today;refresh()
 }
 function search(){
  reset();
  const query=loan.value.toLowerCase().trim();
  if(/^prd\d{1,15}$/.test(query)){
   const id=query.toUpperCase();
   const open=document.createElement('button');
   open.type='button';open.textContent='Open '+id+' in Micro · Verify branch ↗';
   open.onclick=()=>window.open('https://aryanexplus.io/arya-renewal/#'+id,'_blank','noopener,noreferrer');
   matches.replaceChildren(open);matches.hidden=false;return
  }
  const pool=accounts.filter(p=>!br.value||p.branch===br.value);
  const exact=pool.find(p=>[p.Account,p.label].some(v=>v.toLowerCase()===query));
  if(exact&&query){choose(exact);return}
  if(!query&&!br.value)return;
  const found=pool.filter(p=>p.label.toLowerCase().includes(query));
  matches.hidden=false;
  for(const p of found){
   const b=document.createElement('button');b.type='button';b.textContent=p.label;b.onclick=()=>choose(p);matches.append(b)
  }
  get('info').textContent=found.length?'Select an account to view details.':'No matching account.'
 }
 br.onchange=()=>{loan.value='';reset()};
 loan.oninput=search;loan.onfocus=()=>{if(!selected)search();else loan.select()};
 loan.onkeydown=e=>{if(e.key==='Escape')matches.hidden=true;if(['ArrowDown','Enter'].includes(e.key)){e.preventDefault();if(!matches.hidden)matches.firstElementChild?.focus()}};
 matches.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();(e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling)?.focus()}};
 loan.parentElement.parentElement.onfocusout=e=>{if(!e.currentTarget.contains(e.relatedTarget))matches.hidden=true};
 get('mode').onchange=heads;paid.oninput=refresh;date.oninput=refresh;
 back.onchange=()=>{date.readOnly=!back.checked;if(!back.checked)date.value=today;refresh()};
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const payload=refresh();if(!payload||loan.value!==selected.label||br.value!==selected.branch)return;
  if(!confirm('Collect ₹'+payload.Amount+' for '+selected.label+' via '+payload.Mode+' on '+display(payload.Date)+'?'))return;
  busy=true;for(const el of form.elements)el.disabled=true;
  try{
   const res=await fetch('/api/portal',{method:'POST',body:new URLSearchParams({token,version,save:JSON.stringify(payload)})});
   if(res.status===401){location.reload();return}
   const reply=await res.json();
   if(!reply.ok){busy=false;for(const el of form.elements)el.disabled=false;back.disabled=date.min>=today;refresh();get('msg').textContent=reply.error||'Entry rejected.';return}
   sessionStorage.saved='Renewal saved for '+payload.Account;location.reload()
  }catch{get('msg').textContent='Could not verify payment. Check the ledger before retrying.'}
 };
 reset()
}
function render(){
 const nextPage=location.hash.slice(1);
 if(page!==nextPage)mode.value=['Member','Advisor','Policy','Renewal','Deposit','Withdrawal'].includes(nextPage)||sessionStorage.aryaView==='active'?'active':'source';
 page=nextPage;

document.querySelectorAll('nav details').forEach(d=>d.classList.toggle('current',!![...d.querySelectorAll('a')].find(a=>a.hash===location.hash)));
if(['Archive','Loans','Evidence'].includes(page)||!Object.hasOwn(title,page))page='dashboard';main.innerHTML='';$('title').textContent=title[page];branch.hidden=!!fields[page]||['Evidence','Archive','Loans','Audit'].includes(page);$('asof').hidden=!['dashboard','Day','Due','Upcoming'].includes(page);$('today').textContent=new Date().toLocaleDateString('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric'});
document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+page));
const eligible=!!reference&&(page==='dashboard'||Object.hasOwn(reference.reports,page)||(reference.selectors&&mirrorPages.has(page)));
 const locked=['Users','Permissions'].includes(page);
 mode.hidden=!eligible||locked;
 if(locked)mode.value='source';
 usingReference=eligible&&mode.value==='source';
 if(fields[page])mode.options[1].text='Live entry & edits';
 else mode.options[1].text='Active accounts · live';
if(page==='Renewal'){renewalCollection()}else if(importAvailable()&&(!fields[page]||usingReference)){
 const date=$('asof');
 date.hidden=!(usingReference&&page==='dashboard');
 if(!date.hidden){
  date.min=days[0].Date;date.max=latestDay;
  if(!days.some(x=>x.Date===date.value))date.value=latestDay;
 }
 if(page==='dashboard')importedDashboard();else importedReport();
}else if(page==='dashboard')dashboard();else if(fields[page])form(page,page==='Company'?company:{});else if(page==='emi'){main.innerHTML=box('Monthly reducing balance','<form id="calc"><div class="fields"><label>Principal (₹)<input required type="number" min="1" step="0.01"></label><label>Annual interest (%)<input type="number" required min="0" max="100" step="0.01"></label><label>Months<input required type="number" min="1" max="600"></label></div><button>Calculate EMI</button> <output id="result"></output></form>');$('calc').onsubmit=e=>{e.preventDefault();let [p,r,n]=Array.from(e.target.querySelectorAll('input'),i=>+i.value);r/=1200;$('result').textContent=' Monthly EMI ₹ '+money(r?p*r/(1-(1+r)**-n):p/n)}}else reports(page);


window.scrollTo(0,0)}
$('find').onsubmit=e=>{e.preventDefault();searchText=$('query').value.trim();branch.value='';sessionStorage.branch='';if(location.hash==='#Search')render();else location.hash='Search'};
branch.onchange=()=>{sessionStorage.branch=branch.value;render()};$('asof').onchange=render;window.onhashchange=render;
if(sessionStorage.saved){$('notice').textContent=sessionStorage.saved;sessionStorage.removeItem('saved');setTimeout(()=>$('notice').textContent='',5000)}render();




}
