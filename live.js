const screen = document.querySelector("#screen");
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const currency = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const ufList = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const fields = {
  deputados:[["nome","Nome"],["uf","Estado",ufList],["partido","Sigla do partido"]],
  propostas:[["assunto","Palavra-chave"],["tipo","Tipo (PL, PEC…)"],["numero","Número","number"],["ano","Ano","number"],["inicio","Apresentada desde","date"],["fim","Até","date"]],
  votacoes:[["inicio","Votada desde","date"],["fim","Até","date"]],
  despesas:[["ano","Ano","number"],["mes","Mês (1–12)","number"]]
};
let controller;
function routeHref(path,params) {
  const query=params.toString();
  return "#"+path+(query?"?"+escapeHTML(query):"");
}
function source(response) {
  const stamp = new Date(response.consultadoEm).toLocaleString("pt-BR");
  return '<p class="source"><a href="'+escapeHTML(response.fonte)+'" target="_blank" rel="noopener">Registro oficial ↗</a> · Registro consultado em '+escapeHTML(stamp)+'</p>';
}
function form(path,params,controls) {
  return '<form class="filters" data-path="'+escapeHTML(path)+'">'+controls.map(([key,label,type])=>{
    const value=params.get(key)||"";
    const input=Array.isArray(type)?'<select name="'+key+'"><option value="">Todos</option>'+type.map(v=>'<option '+(v===value?'selected':'')+'>'+escapeHTML(v)+'</option>').join("")+'</select>':
      '<input name="'+key+'" type="'+(type||'text')+'" value="'+escapeHTML(value)+'">';
    return '<label>'+label+input+'</label>';
  }).join("")+(params.has("autor")?'<input type="hidden" name="autor" value="'+escapeHTML(params.get("autor"))+'">':'')+'<button>Aplicar filtros</button></form>';
}
function paginate(path,params,res) {
  const page=Number(params.get("pagina")||1);
  function link(n,label){const p=new URLSearchParams(params);p.set("pagina",n);return '<a href="'+routeHref(path,p)+'">'+label+'</a>';}
  return '<div class="row">'+(page>1?link(page-1,"← Anterior"):'<span></span>')+'<small>Página '+escapeHTML(page)+'</small>'+(res.temProxima?link(page+1,"Próxima →"):'<span></span>')+'</div>';
}
function row(href,title,detail) {
  return '<a class="voteLink" href="'+escapeHTML(href)+'"><strong>'+escapeHTML(title)+' ↗</strong><small>'+escapeHTML(detail)+'</small></a>';
}
const code = p => [p.siglaTipo,p.numero+"/"+p.ano].join(" ");
const deputyRow = d => row("#deputado/"+d.id,d.nome,[d.siglaPartido,d.siglaUf].join(" · "));
const propRow = p => row("#proposta/"+p.id,code(p),p.ementa);
const voteRow = v => row("#votacao/"+v.id,[v.data,v.siglaOrgao].join(" · "),v.descricao);
const empty = msg => '<p class="empty">'+msg+'</p>';
async function get(path,params,signal){
  if(document.documentElement.dataset.transport==="archive")return archived(path,params);
  const response=await fetch("/api/"+path+"?"+params,{signal});
  if(!response.ok)throw Error(response.status===422?"Confira os valores e o intervalo nos filtros.":"Consulta indisponível (HTTP "+response.status+").");
  return response.json();
}
function nominal(data) {
  const name = document.querySelector("#vName").value.toLocaleLowerCase("pt-BR");
  const uf=document.querySelector("#vUf").value, vote=document.querySelector("#vType").value;
  const matches=data.filter(r=>{
    const d=r.deputado_;
    return (!uf||d.siglaUf===uf)&&(!vote||r.tipoVoto===vote)&&d.nome.toLocaleLowerCase("pt-BR").includes(name);
  });
  document.querySelector("#nominal").innerHTML='<p>'+matches.length+' de '+data.length+' registros</p>'+matches.map(r=>row("#deputado/"+r.deputado_.id,r.deputado_.nome,r.deputado_.siglaPartido+" · "+r.deputado_.siglaUf+" · "+r.tipoVoto)).join("");
}
async function render(){
  controller?.abort();
  controller=new AbortController();
  const {signal}=controller;
  const [raw,query=""]=location.hash.slice(1).split("?");
  const path=raw||"pesquisa", [view,id]=path.split("/"), params=new URLSearchParams(query);
  const titles={confere:"Confere esse voto?",senadomateria:"Projeto no Senado",atividade:"Indicadores dos deputados",senadopropostas:"Propostas do Senado",pesquisa:"Pesquisa",mapa:"Mapa",senadopainel:"Raio-X dos senadores",senadocomparar:"Comparar senadores",senado:"Senadores",senador:"Perfil do senador",senadovotos:"Votações do Senado",senadovoto:"Votação do Senado",painel:"Raio-X dos deputados",comparar:"Comparar mandatos",deputados:"Explorar deputados",propostas:"Buscar propostas",votacoes:"Decisões da Câmara",deputado:"Ficha do mandato",proposta:"Ficha da proposta",votacao:"Votação nominal",despesas:"Despesas do mandato"};
  if(!Object.hasOwn(titles,view) || (id && !/^\d+(-\d+)?$/.test(id))){location.hash="deputados";return;}
  if(view==="despesas"&&!params.has("ano"))params.set("ano",new Date().getFullYear());
  if(view==="mapa"&&params.has("q")){location.replace("#pesquisa?"+params);return;}
  if(view==="painel"&&params.size){location.replace("#atividade?"+params);return;}
  const isSenate=view.startsWith("senad");
  const isHouse=!["mapa","pesquisa","confere"].includes(view);
  const active=isHouse?(isSenate?"senadopainel":"painel"):(view==="confere"?"pesquisa":view);
  document.querySelectorAll(".primaryNav a").forEach(a=>{
    if(a.hash==="#"+active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
  });
  const tabs=[
    ["Visão geral","painel","senadopainel"],["Parlamentares","deputados","senado"],
    ["Propostas","propostas","senadopropostas"],["Votações","votacoes","senadovotos"],
    ["Comparar","comparar","senadocomparar"]
  ].map(([label,chamber,senate])=>[isSenate?senate:chamber,label]);
  const section=({senadomateria:"senadopropostas",atividade:"deputados",deputado:"deputados",despesas:"deputados",proposta:"propostas",votacao:"votacoes",senador:"senado",senadovoto:"senadovotos"})[view]||view;
  const subnav=document.querySelector("#houseNav");
  subnav.hidden=!isHouse;
  subnav.innerHTML=isHouse?tabs.map(([id,label])=>'<a href="'+("#"+id)+'" '+(section===id?'aria-current="page"':'')+'>'+label+'</a>').join(""):"";
  document.title=titles[view]+" · Observatório";
  screen.innerHTML='<h1>'+titles[view]+'</h1>'+(view==="propostas"&&params.has("autor")?'<p>Autoria vinculada ao <a href="#deputado/'+encodeURIComponent(params.get("autor"))+'">deputado '+escapeHTML(params.get("autor"))+'</a></p>':'')+
    (fields[view]?form(path,params,fields[view]):"")+(view==="votacoes"?'<p><a href="#votacao/1228863-102">Explorar votação nominal de 10/06/2026 · CCJC ↗</a></p>':"")+'<section class="panel" id="result">Carregando…</section>';
  const result=document.querySelector("#result");
  if(document.documentElement.dataset.transport==="archive" && ["propostas","votacoes"].includes(view)){
    const coverage=document.createElement("p");coverage.className="source";
    coverage.textContent=view==="propostas"?"Acervo anual: proposições apresentadas no ano e matérias anteriores vinculadas às deliberações do período. Busca por texto da ementa.":"Deliberações registradas no arquivo anual até a coleta indicada.";
    result.before(coverage);
  }
  if(location.protocol==="file:"){result.innerHTML='Inicie a API conforme o README e abra <a href="http://127.0.0.1:8765/">o Observatório local</a>.';return;}
  const load=(p,q=new URLSearchParams())=>get(p,q,signal);
  try{
    if(view==="confere"){await renderConfere(params,signal);return;}
    if(!isHouse){await renderAtlas(params,signal,view);return;}
    if(view.startsWith("senad")){await senate(view,id,params,signal);return;}
    if(view==="painel"){await chamberOverview(signal);return;}
    if(view==="atividade"||view==="comparar"){await dashboard(view,params,signal);return;}
    if(fields[view]){
      const ledger=view==="despesas"?await expenseLedger(id,params,signal):null;
      const res=ledger??await load(view==="despesas"?"deputados/"+id+"/despesas":view,params);
      if(view==="despesas" && !ledger && res.archived){result.innerHTML=empty("Sem cobertura de despesas para este parlamentar e ano na edição publicada.")+source(res);return;}
      const rows=res.dados.map(r=>{
        if(view==="deputados")return deputyRow(r);
        if(view==="propostas")return propRow(r);
        if(view==="votacoes")return voteRow(r);
        const receipt=/^https:\/\/([a-z0-9-]+\.)*camara\.leg\.br\//i.test(r.urlDocumento)?' <a href="'+escapeHTML(r.urlDocumento)+'" target="_blank" rel="noopener">Documento ↗</a>':"";
        return '<div class="row"><div><b>'+escapeHTML(r.tipoDespesa)+'</b><small>'+escapeHTML(r.nomeFornecedor)+' · Competência '+escapeHTML(r.mes)+"/"+escapeHTML(r.ano)+receipt+'</small></div><strong>'+currency.format(r.valorLiquido)+'</strong></div>';
      });
      result.innerHTML=(view==="deputados"?'<p><a href="#atividade">Explorar indicadores dos deputados →</a></p>':"")+(ledger?'<h2>'+currency.format(ledger.totalPeriodo)+'</h2><p>Valor líquido de '+ledger.quantidade+' lançamentos no período selecionado.</p>':"")+(rows.join("")||empty("Nenhum registro retornado para os filtros."))+paginate(path,params,res)+source(res);
    } else if(view==="deputado"){
      const res=await load("deputados/"+id), d=res.dados.ultimoStatus;
      result.innerHTML='<h2>'+escapeHTML(d.nomeEleitoral||d.nome)+'</h2><p>'+escapeHTML([d.siglaPartido,d.siglaUf,d.situacao].filter(Boolean).join(" · "))+'</p>'+row("#propostas?autor="+id,"Propostas com autoria registrada","Consultar por parlamentar e período de apresentação")+row("#despesas/"+id,"Despesas parlamentares","Filtrar lançamentos por ano e mês")+source(res);
      const data=await dataset(); const m=data.members.find(m=>m.id===Number(id));if(m&&!signal.aborted)result.innerHTML+=evidence(m,data);
    } else if(view==="proposta"){
      const [res,votes]=await Promise.all([load("propostas/"+id),load("propostas/"+id+"/votacoes")]);
      const p=res.dados, status=p.statusProposicao||{};
      const inteiro=String(p.urlInteiroTeor||"");const doc=inteiro.startsWith("https://")?'<p><a target="_blank" rel="noopener" href="'+escapeHTML(inteiro)+'">Ler o texto integral ↗</a></p>':"";
      result.innerHTML='<h2>'+escapeHTML(code(p))+'</h2><p>'+escapeHTML(p.ementa)+'</p>'+doc+'<p>Último andamento · '+escapeHTML(status.descricaoSituacao||status.descricaoTramitacao||"Sem descrição")+'</p>'+source(res)+'<div class="historyMount"></div>';
      const mount=result.querySelector(".historyMount");
      try{await chamberHistory(mount,id,votes.dados,signal);}
      catch(error){if(!signal.aborted)mount.innerHTML='<p>Linha do tempo indisponível. '+officialDoc("Consultar a tramitação na Câmara",chamberLegislation+id+"/tramitacoes")+'</p>'+votes.dados.map(voteRow).join("");}
    } else {
      const [res,votes]=await Promise.all([load("votacoes/"+id),load("votacoes/"+id+"/votos")]);
      if(signal.aborted)return;
      const v=res.dados, data=votes.dados;
      const counts=new Map();for(const vote of data)counts.set(vote.tipoVoto,(counts.get(vote.tipoVoto)||0)+1);
      const tally=[...counts].map(([type,n])=>escapeHTML(type)+" · "+n).join("　/　");
      result.innerHTML='<h2>'+escapeHTML(v.data+" · "+v.siglaOrgao)+'</h2>'+decisionCard(v.descricao,"",res.fonte)+source(res)+(v.proposicoesAfetadas||[]).map(propRow).join("")+'<h3>Votos individuais</h3><p>'+tally+'</p>'+source(votes);
      if(params.has("mapa")){
        const back = document.createElement("a");
        back.className = "back bancadaBack";
        back.href = "#mapa?"+new URLSearchParams(params.get("mapa"));
        back.textContent = "← Voltar à minha bancada";
        result.prepend(back);
      }
      if(!data.length){result.innerHTML+=empty("A Câmara não retornou votos individuais para esta decisão.");return;}
      const options=values=>[...new Set(values)].sort().map(x=>'<option>'+escapeHTML(x)+'</option>').join("");
      result.innerHTML+='<div class="filters"><label>Nome<input id="vName"></label><label>Estado<select id="vUf"><option value="">Todos</option>'+options(data.map(r=>r.deputado_.siglaUf))+'</select></label><label>Voto<select id="vType"><option value="">Todos</option>'+options(data.map(r=>r.tipoVoto))+'</select></label></div><div id="nominal"></div>';
      const uf = params.get("uf");
      if(uf && data.some(record => record.deputado_.siglaUf===uf)) result.querySelector("#vUf").value = uf;
      if (uf && params.has("mapa")) {
        const local = data.filter(record=>record.deputado_.siglaUf===uf);
        const ballots = binaryBallots(local.map(r=>[r.deputado_.id,null,null,null,r.tipoVoto]));
        const yes = [...ballots].find(([,vote])=>vote==="sim");
        const no = [...ballots].find(([,vote])=>vote==="nao");
        const roster = await dataset();
        if (signal.aborted) return;
        if (yes && no && [yes,no].every(([id])=>roster.members.some(m=>String(m.id)===id))) {
          const link = document.createElement("a");
          link.className = "back";
          link.href = "#comparar?"+new URLSearchParams({a:yes[0],b:no[0],painel:"afinidade"});
          link.textContent = "Comparar um Sim e um Não de "+uf+" →";
          result.querySelector("#nominal").before(link);
        }
      }
      result.oninput=()=>nominal(data);nominal(data);
    }
  }catch(error){if(!signal.aborted)result.innerHTML='<p>'+escapeHTML(error.message)+'</p><button id="retry">Tentar novamente</button>';}
}
screen.addEventListener("submit",e=>{
  e.preventDefault();
  const params=new URLSearchParams();
  for(const [k,v] of new FormData(e.target))if(String(v).trim())params.set(k,String(v).trim());
  const hash="#"+e.target.dataset.path+"?"+params;
  if(location.hash===hash)render();else location.hash=hash;
});
screen.addEventListener("click",e=>{if(e.target.id==="retry")render();});
window.addEventListener("hashchange",render);render();
