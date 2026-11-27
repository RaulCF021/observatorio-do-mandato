const chamberLegislation = "https://dadosabertos.camara.leg.br/api/v2/proposicoes/";
function officialDoc(label,url) {
  try {
    const u=new URL(url);
    if(!["http:","https:"].includes(u.protocol)||!/\.(camara\.leg\.br|camara\.gov\.br|senado\.leg\.br|senado\.gov\.br|planalto\.gov\.br)$/.test("."+u.hostname))return "";
    return '<a href="'+escapeHTML(u.href)+'" target="_blank" rel="noopener">'+escapeHTML(label)+' ↗</a>';
  }catch{return "";}
}
function timelineItem(date,org,title,note,docs=[],kind="andamento"){
  return {date:String(date||"").replace(" ","T"),org,title,note,docs,kind};
}
function eventCategory(e){
  if(e.kind==="documento")return "texto";
  if(e.kind==="voto")return "votacao";
  const text=fold([e.title,e.note,...e.docs.map(d=>d[0])].join(" "));
  if(/\bemenda[s]?\b|substitutivo|redacao final|texto aprovado/.test(text))return "texto";
  return "andamento";
}
function chamberEvent([date,org,title,note,url,kind]){
  return timelineItem(date,org,title||"Andamento",note,url?[["Documento do andamento",url]]:[],kind);
}
function historyPanel(events,coverage,source,older){
  const list=events.filter(e=>/^\d{4}-\d{2}-\d{2}/.test(e.date)).sort((a,b)=>a.date.localeCompare(b.date));
  const days=Map.groupBy?Map.groupBy(list,e=>e.date.slice(0,10)):list.reduce((m,e)=>{
    const key=e.date.slice(0,10);if(!m.has(key))m.set(key,[]);m.get(key).push(e);return m;
  },new Map());
  const html=[...days].map(([day,entries])=>'<li><time datetime="'+day+'">'+day.split("-").reverse().join("/")+'</time><div>'+entries.map(e=>{
    const docs=e.docs.map(([name,url])=>officialDoc(name,url)).filter(Boolean).join(" · ");
    return '<article class="legEvent" data-category="'+eventCategory(e)+'"><small>'+escapeHTML(e.org||"Órgão não informado")+(e.kind==="voto"?" · Votação":"")+'</small><h3>'+escapeHTML(e.title)+'</h3>'+
      (e.note?'<p>'+escapeHTML(e.note)+'</p>':'')+(docs?'<p>'+docs+'</p>':'')+
      (e.voteHref?'<a href="'+escapeHTML(e.voteHref)+'">Ver decisão e registros de voto →</a>':'')+'</article>';
  }).join("")+'</div></li>').join("");
  return '<section class="legHistory"><h2>Linha do tempo</h2><p class="source">'+escapeHTML(coverage)+' · '+officialDoc("Histórico oficial",source)+'</p>'+
    (older?'<button type="button" class="loadHistory">Consultar andamentos de anos anteriores</button><p class="historyFeedback" role="status"></p>':'')+
    (html?'<label class="historyFilter">Mostrar etapas<select><option value="">Todas</option><option value="texto">Registros que mencionam emendas ou redações</option><option value="votacao">Deliberações vinculadas</option></select></label><p class="historyCount" role="status"></p><ol class="legDays">'+html+'</ol>':empty("O acervo não contém etapas datadas para esta matéria."))+'</section>';
}
document.addEventListener("change",event=>{
  if(!event.target.matches(".historyFilter select"))return;
  const history=event.target.closest(".legHistory");
  let count=0;
  for(const entry of history.querySelectorAll(".legEvent")){
    entry.hidden=Boolean(event.target.value)&&entry.dataset.category!==event.target.value;
    if(!entry.hidden)count++;
  }
  for(const day of history.querySelectorAll(".legDays>li"))day.hidden=!day.querySelector(".legEvent:not([hidden])");
  history.querySelector(".historyCount").textContent=count+" registro(s) exibido(s).";
});
async function chamberHistory(container,id,votes,signal){
  const [part,meta]=await Promise.all([archiveFile("andamentos-c-"+Number(id)%64),archiveFile("andamentos-meta")]);
  if(signal.aborted)return;
  const source=chamberLegislation+id+"/tramitacoes";
  const archivedVotes=new Set(votes.map(v=>String(v.id)));
  const toVote=v=>({...timelineItem(v.dataHoraRegistro||v.data,v.siglaOrgao,"Deliberação",v.descricao,[],"voto"),voteHref:archivedVotes.has(String(v.id))?"#votacao/"+v.id:"https://dadosabertos.camara.leg.br/api/v2/votacoes/"+encodeURIComponent(v.id)+"/votos"});
  function paint(steps,older,decisions=votes){
    const note=older?"Andamentos do arquivo de "+meta.year+".":"Andamentos consultados na API da Câmara.";
    container.innerHTML=historyPanel([...steps,...decisions.map(toVote)],note+(older?" Votações vinculadas conforme o acervo consultado.":" Votações vinculadas segundo a API."),source,older);
  }
  paint((part[id]||[]).map(chamberEvent),true);
  container.querySelector("button").onclick=async e=>{
    const button=e.currentTarget,feedback=container.querySelector(".historyFeedback");
    button.disabled=true;feedback.textContent="Consultando o histórico da Câmara…";
    try{
      const read=async url=>{
        const req=await fetch(url+"?formato=json",{headers:{Accept:"application/json"},signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])});
        if(!req.ok)throw Error();
        const result=await req.json();
        if(!Array.isArray(result.dados)||result.links?.some(l=>l.rel==="next"))throw Error();
        return result.dados;
      };
      const [history,decisions]=await Promise.all([read(source),read(chamberLegislation+id+"/votacoes")]);
      const steps=history.map(v=>chamberEvent([v.dataHora,v.siglaOrgao,v.descricaoTramitacao,v.despacho,v.url]));
      const documents=(part[id]||[]).filter(r=>r[5]==="documento").map(chamberEvent);
      if(!signal.aborted)paint([...steps,...documents],false,decisions);
    }catch{
      if(!signal.aborted){button.disabled=false;feedback.textContent="Não foi possível ampliar o período. O recorte anual segue abaixo; o histórico oficial está disponível no link acima.";}
    }
  };
}
async function senateHistory(id,data,signal){
  const part=await archiveFile("andamentos-s-"+Number(id)%64);
  if(signal.aborted)return;
  const p=part[id],votes=data.votes.filter(v=>String(v.matter)===id);
  const cached=data.members.flatMap(m=>m.projects||[]).find(item=>String(item.id)===id);
  if(!p&&!cached&&!votes.length)throw Error("Matéria fora desta edição.");
  const url="https://www25.senado.leg.br/web/atividade/materias/-/materia/"+id;
  const events=(p?.events||[]).map(([date,org,title,note,docs])=>timelineItem(date,org,title,note,docs));
  for(const v of votes){
    const result=({A:"Aprovado",R:"Rejeitado"})[v.result]||v.result||"Resultado não informado";
    events.push({...timelineItem(v.date,"Senado Federal",result,v.subject,[],"voto"),voteHref:"#senadovoto/"+v.id});
  }
  screen.innerHTML='<h1>'+escapeHTML(p?.title||cached?.name||votes[0]?.title)+'</h1><section class="panel"><p>'+escapeHTML(p?.summary||cached?.summary||"")+'</p><p>Último estado registrado · '+escapeHTML(p?.stage||cached?.stage||"Sem classificação")+'</p>'+
    historyPanel(events,(p?"Andamentos do processo do Senado.":"Histórico de andamentos indisponível nesta coleta.")+" Votações da edição de "+data.end.slice(0,4)+".",url,false)+'</section>';
}
