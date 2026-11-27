const screen = document.querySelector("#screen");
const state = {period:"all",uf:"",party:"",metric:"rate",theme:"",query:"",left:"a",right:"b"};
const metrics = {
  rate:["Maior percentual de faltas","Faltas injustificadas"],absent:["Mais faltas injustificadas","Faltas injustificadas"],
  justified:["Mais faltas justificadas","Faltas justificadas"], authored:["Menos projetos próprios","Projetos como primeiro autor"],
  co:["Menos coautorias","Coautorias"],reports:["Menos relatorias","Relatorias registradas"],
  votes:["Menos votos registrados","Votos nominais registrados"],expenses:["Maior despesa","Despesas registradas"]
};
const currency = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const ratio = new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1});
const colors = {Sim:"var(--lime)",Não:"var(--rose)",Abstenção:"var(--blue)"};
const names = {P:"Presença",F:"Falta injustificada",J:"Falta justificada"};
const periods = {all:"Março de 2026",early:"01 a 15 de março",late:"16 a 31 de março"};
const dayLabel = day => String(day).padStart(2,"0")+"/03";
const inPeriod = day => state.period==="all" || (state.period==="early" ? day<=15 : day>15);
const member = id => members.find(m=>m.id===id);
const project = id => proposals.find(p=>p.id===id);
const linkMember = id => '<a class="name" href="#perfil/'+id+'">'+member(id).name+'</a>';
const linkProject = p => '<a href="#proposta/'+p.id+'">'+p.title+'</a>';
const empty = msg => '<p class="empty">'+msg+'</p>';
function select(key,label,choices) {
  return '<label>'+label+'<select data-key="'+key+'">'+Object.entries(choices).map(([value,name])=>
    '<option value="'+value+'" '+(state[key]===value?'selected':'')+'>'+name+'</option>').join("")+'</select></label>';
}
function stats(m) {
  const attendance = sessions.map((day,i)=>({day,code:m.attendance[i]})).filter(r=>inPeriod(r.day)&&r.code!=="-");
  const count = code => attendance.filter(r=>r.code===code).length;
  const spending = expenses.filter(e=>e.member===m.id&&inPeriod(e.day));
  return {attendance,total:attendance.length,absent:count("F"),justified:count("J"),rate:attendance.length?count("F")/attendance.length:null,
    authored:proposals.filter(p=>p.author===m.id&&inPeriod(p.day)).length,
    co:proposals.filter(p=>p.co.includes(m.id)&&inPeriod(p.day)).length,
    reports:proposals.filter(p=>p.rapporteur===m.id&&inPeriod(p.reportDay)).length,
    votes:decisions.filter(d=>d.votes[m.id]&&inPeriod(d.day)).length,
    expenses:spending.reduce((sum,e)=>sum+e.value,0),spending};
}
function display(key,s) {
  if(key==="rate") return s.rate===null?"Sem sessões":ratio.format(s.rate);
  return key==="expenses"?currency.format(s.expenses):s[key];
}
function heading(title,summary) {
  return '<div class="title"><div><h1>'+title+'</h1><p class="sub">'+summary+'</p></div><div class="period">'+select("period","Período",periods)+'</div></div>';
}
function tiles(entries) {
  return '<div class="metrics">'+entries.map(([label,n,note])=>'<div class="metric"><small>'+label+'</small><strong>'+n+'</strong><small>'+note+'</small></div>').join("")+'</div>';
}
function roster() {
  const list = members.filter(m=>(!state.uf||state.uf===m.uf)&&(!state.party||state.party===m.party)).map(m=>({m,s:stats(m)}));
  const key=state.metric, ascending=["authored","co","reports","votes"].includes(key);
  list.sort((a,b)=> (a.s[key]===null)-(b.s[key]===null) || (ascending?1:-1)*(a.s[key]-b.s[key]) || a.m.name.localeCompare(b.m.name));
  const maximum=Math.max(1,...list.map(r=>r.s[key]));
  return '<section class="panel"><div class="sectionhead"><h2>Investigar mandatos</h2><a href="#comparar">Comparar ↗</a></div><div class="filters">'+
    select("metric","Ordenar por",Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,v[0]])))+
    select("uf","Estado",{"":"Todos",CE:"Ceará",SP:"São Paulo",BA:"Bahia"})+select("party","Partido",{"":"Todos",P1:"P1",P2:"P2"})+'</div>'+
    (list.map(({m,s})=>'<div class="row"><div>'+linkMember(m.id)+'<small>'+m.party+' · '+m.uf+' · '+s.total+' sessões esperadas</small></div><div class="value"><b>'+display(key,s)+'</b><div class="scale"><i style="width:'+100*s[key]/maximum+'%"></i></div></div></div>').join("")||empty("Nenhum mandato neste recorte de estado e partido."))+'</section>';
}
function voteBar(d) {
  const votes=Object.values(d.votes);
  return '<div class="bar" aria-hidden="true">'+Object.keys(colors).map(v=>votes.includes(v)?'<span style="flex:'+votes.filter(x=>x===v).length+';background:'+colors[v]+'"></span>':"").join("")+'</div><small>'+
    Object.keys(colors).map(v=>votes.filter(x=>x===v).length+' '+v.toLowerCase()).join(" · ")+'</small>';
}
function sessionMap() {
  const days=sessions.filter(inPeriod);
  const cells=members.map(m=>{
    const squares=days.map(day=>{
      const code=m.attendance[sessions.indexOf(day)];
      const label=names[code]||"Fora de exercício";
      return '<span class="cell" data-code="'+code+'" title="'+dayLabel(day)+' · '+label+'" aria-label="'+dayLabel(day)+' · '+label+'"></span>';
    }).join("");
    return linkMember(m.id)+squares;
  }).join("");
  return '<section class="panel"><div class="sectionhead"><h2>Frequência por sessão</h2><small>Março · 2026</small></div><div class="matrix" style="--days:'+days.length+'"><small>Mandato</small>'+days.map(d=>'<small>'+d+'</small>').join("")+cells+'</div><div class="legend">'+Object.entries({...names,"-":"Fora de exercício"}).map(([c,n])=>'<span><i class="cell" data-code="'+c+'"></i>'+n+'</span>').join("")+'</div></section>';
}
function overview() {
  const recent=decisions.filter(d=>inPeriod(d.day)).slice().reverse();
  return heading("Câmara em foco","Explore o trabalho parlamentar e as decisões do plenário.")+
    tiles([["Mandatos",members.length,"na amostra"],["Propostas",proposals.filter(p=>inPeriod(p.day)).length,"apresentadas no período"],["Votações",recent.length,"decisões nominais"],["Sessões",sessions.filter(inPeriod).length,"de plenário"]])+
    '<div class="columns">'+roster()+'<section class="panel"><div class="sectionhead"><h2>Plenário em pauta</h2></div>'+recent.map(d=>'<a class="voteLink" href="#proposta/'+d.proposal+'"><span class="tag">'+dayLabel(d.day)+' · '+d.kind+'</span><strong>'+project(d.proposal).title+' ↗</strong>'+voteBar(d)+'</a>').join("")+'</section></div>'+sessionMap();
}
function profile(m) {
  const s=stats(m);
  const papers=proposals.flatMap(p=>{
    const records=[];
    if(inPeriod(p.day)&&p.author===m.id) records.push([p.day,"Primeiro autor"]);
    if(inPeriod(p.day)&&p.co.includes(m.id)) records.push([p.day,"Coautoria"]);
    if(p.rapporteur===m.id&&inPeriod(p.reportDay)) records.push([p.reportDay,"Relatoria"]);
    return records.map(([day,role])=>'<p class="record">'+dayLabel(day)+' · '+role+' · '+linkProject(p)+'</p>');
  });
  return '<a class="back" href="#mandatos">← Mandatos</a>'+heading(m.name,m.party+" · "+m.uf+" · Câmara dos Deputados")+
    tiles([["Faltas injustificadas",s.absent,s.total+" sessões esperadas"],["Projetos próprios",s.authored,"primeira autoria"],["Relatorias",s.reports,"registradas"],["Despesas",currency.format(s.expenses),"no período"]])+
    '<section class="panel"><h2>Registros do mandato</h2><details open><summary>Participação em propostas</summary>'+ (papers.join("")||empty("Nenhuma participação no período."))+'</details><details><summary>Votos nominais · '+s.votes+'</summary>'+
    decisions.filter(d=>inPeriod(d.day)&&d.votes[m.id]).map(d=>'<p>'+dayLabel(d.day)+' · '+d.votes[m.id]+' · '+d.kind+' · '+linkProject(project(d.proposal))+'</p>').join("")+'</details><details><summary>Frequência por sessão</summary>'+
    s.attendance.map(r=>'<p>'+dayLabel(r.day)+' · '+names[r.code]+'</p>').join("")+'</details><details><summary>Despesas por lançamento</summary>'+
    (s.spending.map(e=>'<p>'+dayLabel(e.day)+' · '+e.category+' · '+currency.format(e.value)+'</p>').join("")||empty("Nenhuma despesa no período."))+'</details></section>';
}
function proposalRows() {
  const q=state.query.trim().toLocaleLowerCase("pt-BR");
  return proposals.filter(p=>inPeriod(p.day)&&(!state.theme||state.theme===p.theme)&&[p.title,p.code,p.change].join(" ").toLocaleLowerCase("pt-BR").includes(q)).map(p=>
    '<a class="voteLink" href="#proposta/'+p.id+'"><span class="tag">'+p.code+' · '+p.theme+' · '+dayLabel(p.day)+'</span><strong>'+p.title+' ↗</strong><small>'+p.status+'</small></a>').join("")||empty("Nenhuma proposta encontrada. Ajuste o período, o tema ou a busca.");
}
function catalog() {
  return heading("Propostas em análise","Filtre pela data de apresentação e consulte a tramitação de cada texto.")+'<section class="panel"><div class="filters"><label>Buscar por assunto ou código<input id="search" type="search" placeholder="Ex.: bibliotecas"></label>'+
    select("theme","Tema",{"":"Todos",Educação:"Educação",Infraestrutura:"Infraestrutura"})+'</div><div id="results">'+proposalRows()+'</div></section>';
}
function dossier(p) {
  const ds=decisions.filter(d=>d.proposal===p.id);
  return '<a class="back" href="#propostas">← Propostas</a><h1>'+p.title+'</h1><p class="sub">'+p.code+' · '+p.theme+' · Histórico completo da amostra</p><div class="columns"><section class="panel"><h2>O que a proposta muda?</h2><p>'+p.change+'</p><p><span class="pill">'+p.status+'</span></p></section><section class="panel"><h2>Participação</h2><p>Autoria · '+linkMember(p.author)+'</p><p>Coautoria · '+(p.co.map(linkMember).join(", ")||"Sem coautoria")+'</p><p>Relatoria · '+(p.rapporteur?linkMember(p.rapporteur):"A definir")+'</p></section></div>'+
    (ds.map(d=>'<section class="panel"><span class="tag">'+dayLabel(d.day)+' · '+d.kind+'</span><h2>'+d.question+'</h2><p>'+d.effect+'</p>'+voteBar(d)+Object.entries(d.votes).map(([id,v])=>'<div class="row"><div>'+linkMember(id)+'<small>'+member(id).party+' · '+member(id).uf+'</small></div><b><span class="dot" style="background:'+colors[v]+'"></span>'+v+'</b></div>').join("")+'</section>').join("")||'<section class="panel">A proposta ainda aguarda votação.</section>');
}
function compare() {
  const opts=Object.fromEntries(members.map(m=>[m.id,m.name+" · "+m.uf]));
  const pair=[member(state.left),member(state.right)],values=pair.map(stats);
  return heading("Mandatos lado a lado","Compare os mesmos critérios no período selecionado.")+'<section class="panel"><div class="pair">'+select("left","Primeiro mandato",opts)+select("right","Segundo mandato",opts)+'</div><table><thead><tr><th>Critério</th>'+pair.map(m=>'<th>'+linkMember(m.id)+'</th>').join("")+'</tr></thead><tbody>'+Object.entries(metrics).map(([k,v])=>'<tr><th>'+v[1]+(k==="rate"?" (%)":"")+'</th>'+values.map(s=>'<td>'+display(k,s)+'</td>').join("")+'</tr>').join("")+'</tbody></table></section><section class="panel"><h2>Votações em comum</h2>'+decisions.filter(d=>inPeriod(d.day)).map(d=>'<div class="voteLink"><span class="tag">'+d.kind+' · '+(d.votes[pair[0].id]===d.votes[pair[1].id]?"Votos iguais":"Votos diferentes")+'</span><strong>'+linkProject(project(d.proposal))+'</strong>'+pair.map(m=>m.name+' · '+d.votes[m.id]).join("　/　")+'</div>').join("")+'</section>';
}
function render() {
  const [route,id]=location.hash.slice(1).split("/");
  let active=route;
  if(route==="mandatos") screen.innerHTML=heading("Explorar mandatos","Ordene a atividade parlamentar pelo critério que deseja investigar.")+roster();
  else if(route==="perfil"&&member(id)){active="mandatos";screen.innerHTML=profile(member(id));}
  else if(route==="proposta"&&project(id)){active="propostas";screen.innerHTML=dossier(project(id));}
  else if(route==="propostas"){screen.innerHTML=catalog();document.querySelector("#search").value=state.query;}
  else if(route==="comparar") screen.innerHTML=compare();
  else {active="painel";screen.innerHTML=overview();}
  document.querySelectorAll("nav a").forEach(a=>{if(a.hash==="#"+active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
}
screen.addEventListener("change",e=>{
  const key=e.target.dataset.key;
  if(!key)return;
  const previous=state[key];
  state[key]=e.target.value;
  if((key==="left"||key==="right")&&state.left===state.right)state[key==="left"?"right":"left"]=previous;
  render();screen.querySelector('[data-key="'+key+'"]')?.focus();
});
screen.addEventListener("input",e=>{if(e.target.id==="search"){state.query=e.target.value;document.querySelector("#results").innerHTML=proposalRows();}});
window.addEventListener("hashchange",()=>{render();window.scrollTo(0,0);});
render();
