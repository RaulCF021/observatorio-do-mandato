function monthlySessions(data, records, title) {
  const counts = new Map();
  for (let month = Number(data.start.slice(5,7)); month <= Number(data.end.slice(5,7)); month++) {
    counts.set(month, 0);
  }
  for (const record of records) {
    const month = Number(record.date.slice(5,7));
    counts.set(month, (counts.get(month) || 0) + 1);
  }
  const max = Math.max(1,...counts.values());
  const labels = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
  const columns = [...counts].map(([month,n]) =>
    '<div class="month"><span>'+n+'</span><div class="shaft"><i style="height:'+100*n/max+'%"></i></div><small>'+labels[month-1]+'</small></div>');
  return '<section class="panel"><div class="sectionhead"><h2>'+title+'</h2></div><div class="months">'+columns.join("")+'</div></section>';
}

function senateMasthead(title,period) {
  return '<div class="masthead"><div class="mastCopy"><h1>'+title+'</h1>'+period+'</div><img class="model" alt="" src="congresso.svg"></div>';
}

function senateFacts(items) {
  return '<div class="factstrip">'+items.map(([label,n])=>'<div><strong>'+escapeHTML(n)+'</strong><span>'+label+'</span></div>').join("")+'</div>';
}
async function senate(view,id,params,signal) {
  const data=await archiveFile("senado");
  if(signal.aborted)return;
  const esc=escapeHTML;
  const base="https://legis.senado.leg.br/dadosabertos/";
  const day=s=>s.split("-").reverse().join("/");
  const voteRow=v=>row("#senadovoto/"+v.id,v.title||"Deliberação",day(v.date)+" · "+(v.subject||v.result||""));
  const period='<p class="source">Senado Federal · '+day(data.start)+' a '+day(data.end)+'</p>';
  const start=period;
  if(view==="senadomateria"){await senateHistory(id,data,signal);return;}
  if(view==="senadopainel"){
    houseOverview({title:"Raio-X dos senadores",house:"Senado Federal",members:data.members,
      period:data,votes:data.votes,profile:"senador",vote:"senadovoto",listing:"senadovotos",
      coverage:"O Senado inclui as deliberações retornadas pelo serviço de votação da Casa SF. O total de parlamentares reflete os registros da fonte na coleta, não o número de cadeiras."});
    return;
  }
  if(view==="senadopropostas"){
    const projects=new Map();
    for(const member of data.members){
      for(const project of member.projects||[]){
        if(!projects.has(project.id))projects.set(project.id,{...project,authors:[]});
        projects.get(project.id).authors.push(member);
      }
    }
    const query=fold(params.get("assunto"));
    const matches=[...projects.values()].filter(p=>fold([p.name,p.summary,...p.authors.map(a=>a.name)].join(" ")).includes(query));
    const page=Math.max(1,Math.min(Math.ceil(matches.length/20),parseInt(params.get("pagina"))||1));
    screen.innerHTML=start+'<h1>Propostas do Senado</h1><p class="sub">Projetos de lei com autoria registrada dos senadores em exercício na coleta.</p>'+form(view,params,[["assunto","Assunto, código ou autor"]])+'<section class="panel"><h2>'+matches.length+' projetos distintos</h2>'+
      matches.slice((page-1)*20,page*20).map(p=>'<article class="voteLink"><a href="'+("#senadomateria/"+Number(p.id))+'"><strong>'+esc(p.name)+' ↗</strong></a><p>'+esc(p.summary)+'</p><small>'+esc(p.stage)+'</small><p>'+p.authors.map(m=>'<a href="#senador/'+m.id+'">'+esc(m.name)+'</a>').join(", ")+'</p></article>').join("")+
      (matches.length?paginate(view,new URLSearchParams({...Object.fromEntries(params),pagina:page}),{temProxima:page*20<matches.length}):empty("Nenhum projeto encontrado neste recorte."))+'</section>';
    return;
  }
  if(view==="senadocomparar"){
    const a=data.members.find(m=>m.id===params.get("a"))||data.members[0];
    const b=data.members.find(m=>m.id===params.get("b")&&m.id!==a.id)||data.members.find(m=>m.id!==a.id);
    const choices=data.members.map(m=>[m.id,m.name+" · "+m.uf]);
    const lines=data.votes.flatMap(v=>{
      const first=v.rolls.find(r=>r[0]===a.id), second=v.rolls.find(r=>r[0]===b.id);
      return first&&second?['<tr><td><a href="#senadovoto/'+v.id+'">'+esc(v.title)+' · '+day(v.date)+'</a></td><td>'+esc(first[3])+'</td><td>'+esc(second[3])+'</td></tr>']:[];
    });
    screen.innerHTML=start+'<h1>Comparar senadores</h1><form class="filters" data-path="senadocomparar">'+selectBox("a","Primeiro mandato",choices,a.id)+selectBox("b","Segundo mandato",choices,b.id)+'<button>Comparar</button></form><section class="panel"><table><thead><tr><th>Indicador ou votação</th><th>'+esc(a.name)+'</th><th>'+esc(b.name)+'</th></tr></thead><tbody><tr><th>PLs com autoria registrada</th><td>'+(a.projects?.length??"Indisponível")+'</td><td>'+(b.projects?.length??"Indisponível")+'</td></tr>'+lines.join("")+'</tbody></table><p class="source">Exibimos as deliberações com registro público para os dois mandatos e preservamos as classificações oficiais.</p></section>';
    return;
  }
  if(view==="senadovoto"){
    const v=data.votes.find(r=>r.id===id);
    if(!v)throw Error("Votação fora deste acervo.");
    screen.innerHTML=start+'<h1>'+esc(v.title||"Deliberação")+'</h1><section class="panel">'+decisionCard(v.subject,({A:"Aprovado",R:"Rejeitado"})[v.result]||v.result,base+"votacao?codigoSessao="+Number(v.session))+'<p>'+day(v.date)+'</p><p><a href="'+("#senadomateria/"+Number(v.matter))+'">Linha do tempo da matéria →</a> · <a href="'+base+'votacao?codigoSessao='+Number(v.session)+'">Registro da sessão ↗</a></p></section><section class="panel"><h2>Registros nominais</h2>'+
      (v.secret?empty("Votação secreta."):v.rolls.length?v.rolls.map(([code,name,uf,vote])=>'<div class="row"><div>'+(data.members.some(m=>m.id===code)?'<a href="#senador/'+encodeURIComponent(code)+'">'+esc(name)+'</a>':esc(name))+' · '+esc(uf)+'</div><b>'+esc(vote)+'</b></div>').join(""):empty("Sem votos individuais no registro."))+'</section>';
    return;
  }
  if(view==="senador"){
    const m=data.members.find(r=>r.id===id);
    if(!m)throw Error("Senador fora do cadastro da coleta.");
    const cast=data.votes.flatMap(v=>v.rolls.filter(r=>r[0]===id).map(r=>row("#senadovoto/"+v.id,(v.title||"Deliberação")+" · "+r[3],day(v.date)+" · "+(v.subject||""))));
    screen.innerHTML=senateMasthead(esc(m.name),'<p class="mandateMeta">Raio-X individual · '+esc(m.party)+' · '+esc(m.uf)+'</p>'+period)+senateFacts([["PLs com autoria registrada",m.projects?.length??"Indisponível"],["Deliberações com registro individual",cast.length]])+monthlySessions(data,data.votes.filter(v=>v.rolls.some(r=>r[0]===id)),"Deliberações com registro individual por mês")+'<p class="sub">'+esc(m.party)+' · '+esc(m.uf)+' · <a href="https://www25.senado.leg.br/web/senadores/senador/-/perfil/'+encodeURIComponent(id)+'">Perfil oficial ↗</a></p><section class="panel"><h2>PLs com autoria registrada</h2>'+
      (m.projects===null?empty("Consulta de autoria indisponível na coleta."):m.projects.map(p=>'<a class="voteLink" href="'+("#senadomateria/"+Number(p.id))+'"><strong>'+esc(p.name)+' ↗</strong>'+esc(p.summary)+'<br><small>'+esc(p.stage)+'</small></a>').join("")||empty("Nenhum PL retornado para este recorte."))+'</section><section class="panel"><h2>Registros individuais em votações · '+cast.length+'</h2>'+(cast.join("")||empty("Sem votos individuais identificados neste recorte."))+'</section>';
    return;
  }
  if(view==="senadovotos"){
    const filtered=data.votes.filter(v=>fold([v.title,v.subject].join(" ")).includes(fold(params.get("assunto"))));
    screen.innerHTML=start+'<h1>Votações do Senado</h1>'+form(view,params,[["assunto","Assunto ou matéria"]])+'<section class="panel">'+(filtered.map(voteRow).join("")||empty("Nenhuma votação encontrada."))+'</section>';
    return;
  }
  const list=data.members.filter(m=>fold(m.name).includes(fold(params.get("nome")))&&(!params.get("uf")||m.uf===params.get("uf"))&&(!params.get("partido")||fold(m.party)===fold(params.get("partido"))));
  screen.innerHTML=start+'<h1>Cadastro de senadores</h1><p class="sub">Consulte PLs e votos individuais. O cadastro reflete a data da coleta.</p>'+form(view,params,fields.deputados)+'<section class="panel"><h2>'+list.length+' de '+data.members.length+' senadores</h2>'+list.map(m=>row("#senador/"+m.id,m.name,m.party+" · "+m.uf)).join("")+'<p><a href="'+base+'senador/lista/atual.json">Cadastro oficial ↗</a></p></section>';
}

function houseOverview({title,house,members,period,votes,profile,vote,listing,coverage}){
  const day=d=>d.split("-").reverse().join("/");
  const options=[...members].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map(m=>[m.id,m.name+" · "+m.uf]);
  const picker='<div class="mandatePick">'+selectBox("mandato","Abrir o raio-X individual",[["","Selecione um parlamentar"],...options],"")+'</div>';
  screen.innerHTML=senateMasthead(title,'<p class="source">'+house+' · '+day(period.start)+' a '+day(period.end)+'</p>'+picker)+senateFacts([
    ["Parlamentares no cadastro",members.length],["UFs representadas",new Set(members.map(m=>m.uf)).size],
    ["Deliberações no acervo",votes.length]
  ])+'<div class="senateGrid">'+monthlySessions(period,votes,"Deliberações por mês")+
    '<section class="panel"><div class="sectionhead"><h2>Últimas deliberações</h2><a href="'+escapeHTML('#'+listing)+'">Ver todas →</a></div>'+
    votes.slice(0,3).map(v=>row("#"+vote+"/"+v.id,v.title||"Deliberação",day(v.date)+" · "+(v.subject||v.result||""))).join("")+'</section></div><p class="source">'+coverage+'</p>';
  screen.querySelector(".mandatePick select").onchange=e=>{if(e.target.value)location.hash=profile+"/"+e.target.value;};
}
