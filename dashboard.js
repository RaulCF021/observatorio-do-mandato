// A comparação usa o mesmo lote para todos os parlamentares.
let snapshot;
async function dataset() {
  if (!snapshot) {
    snapshot = archiveFile('mandatos').catch(error => { snapshot = null; throw error; });
  }
  return snapshot;
}
const indicators = {
  absent:["Ausências não justificadas","dias em plenário"],
  rate:["Percentual de ausências não justificadas","dos dias classificados"],
  present:["Presenças","dias em plenário"], justified:["Ausências justificadas","dias em plenário"],
  assinados:["PLs assinados (qualquer posição)","projetos distintos"],first:["PLs em primeira assinatura","projetos de lei"],
  co:["Demais assinaturas de PL","projetos de lei"],
  reports:["Propostas relatadas","propostas"],expense:["Despesas da cota","valor líquido"]
};
function valueFor(m,key) {
  if (key==="assinados") return new Set([...m.first,...m.co]).size;
  if (key==="first" || key==="co") return m[key].length;
  if (key==="rate") {const total=m.absent+m.present+m.justified;return total>0?100*m.absent/total:null;}
  return m[key]??null;
}
function formatted(m,key){
  const n=valueFor(m,key);
  if(n===null)return "Indisponível";
  if(key==="expense")return currency.format(n/100);
  return n.toLocaleString("pt-BR",{maximumFractionDigits:1})+(key==="rate"?"%":"");
}
const official = (id,year) => "https://www.camara.leg.br/deputados/"+id+"?ano="+year;
function selectBox(name,label,values,current){
  const options=values.map(([key,value])=>'<option value="'+escapeHTML(key)+'" '+(String(key)===String(current)?"selected":"")+'>'+escapeHTML(value)+'</option>');
  return '<label>'+label+'<select name="'+name+'">'+options.join("")+'</select></label>';
}
function memberOptions(members){return members.map(m=>[m.id,m.name+" · "+m.party+"/"+m.uf]);}
function auditLink(m,y){return '<a href="'+official(m.id,y)+'" target="_blank" rel="noopener">Perfil oficial ↗</a>';}
function auditStats(m,y){
  return '<p class="muted">Plenário · '+formatted(m,"present")+' presenças, '+formatted(m,"justified")+' ausências justificadas e '+formatted(m,"absent")+' não justificadas. '+auditLink(m,y)+' · <a href="https://www.camara.leg.br/deputados/'+m.id+'/presenca-plenario/'+y+'" target="_blank" rel="noopener">Datas no plenário ↗</a></p>';
}
async function dashboard(view,params,signal) {
  const data=await dataset();if(signal.aborted)return;
  const members=data.members.slice().sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
  const year=data.year;
  const stamp=new Date(data.collected).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  const meta='<p class="tag">CÂMARA DOS DEPUTADOS　/　'+year+'　·　Coleta de '+stamp+'</p>';
  if(view==="comparar"){
    let a=members.find(m=>m.id===Number(params.get("a")))||members[0];
    let b=members.find(m=>m.id===Number(params.get("b")))||members.find(m=>m.id!==a.id);
    if(a.id===b.id)b=members.find(m=>m.id!==a.id);
    screen.innerHTML=meta+'<h1>Mandatos lado a lado</h1><p class="sub">Compare registros do mesmo ano. Suplências e licenças podem alterar o tempo em exercício.</p><form class="filters" data-path="comparar">'+selectBox("a","Primeiro deputado",memberOptions(members),a.id)+selectBox("b","Segundo deputado",memberOptions(members.filter(m=>m.id!==a.id)),b.id)+'<button>Comparar</button></form><section class="panel"><table><thead><tr><th>Indicador</th>'+[a,b].map(m=>'<th><a href="#deputado/'+m.id+'">'+escapeHTML(m.name)+'</a></th>').join("")+'</tr></thead><tbody>'+Object.keys(indicators).map(key=>'<tr><th>'+indicators[key][0]+'</th><td>'+formatted(a,key)+'</td><td>'+formatted(b,key)+'</td></tr>').join("")+'</tbody></table><p class="source">'+auditLink(a,year)+' · '+auditLink(b,year)+'</p></section>';
    const memberForm = screen.querySelector('form[data-path="comparar"]');
    memberForm.noValidate = true;
    for (const key of ["inicio","fim","termo","min","ordem","painel"]) {
      if (!params.has(key)) continue;
      const field = document.createElement("input");
      field.type = "hidden";
      field.name = key;
      field.value = params.get(key);
      memberForm.append(field);
    }
    memberForm.elements.a.onchange = () => {
      const previous = memberForm.elements.b.value;
      const options = members.filter(m=>String(m.id)!==memberForm.elements.a.value);
      memberForm.elements.b.replaceChildren(...options.map(m=>new Option(m.name+" · "+m.party+"/"+m.uf,m.id)));
      if (options.some(m=>String(m.id)===previous)) memberForm.elements.b.value=previous;
    };
    const affinity = document.createElement("section");
    affinity.className = "panel affinityPanel";
    affinity.setAttribute("aria-label","Afinidade de voto");
    screen.append(affinity);
    await renderAffinity(affinity,a,b,members,params,signal,params.get("painel")==="afinidade");
    return;
  }
  const key=Object.hasOwn(indicators,params.get("criterio"))?params.get("criterio"):"absent";
  const direction=params.get("ordem")==="asc"?"asc":"desc";
  const name=(params.get("nome")||"").toLocaleLowerCase("pt-BR");
  const filtered=members.filter(m=>(!params.get("uf")||m.uf===params.get("uf"))&&(!params.get("partido")||m.party===params.get("partido"))&&m.name.toLocaleLowerCase("pt-BR").includes(name));
  const known=filtered.filter(m=>valueFor(m,key)!==null);
  known.sort((a,b)=>(direction==="asc"?1:-1)*(valueFor(a,key)-valueFor(b,key))||a.name.localeCompare(b.name,"pt-BR"));
  const page=Math.max(1,Math.min(Math.ceil(known.length/20),parseInt(params.get("pagina"))||1));
  const tile=(label,n,note)=>'<div class="metric"><small>'+label+'</small><strong>'+n.toLocaleString("pt-BR")+'</strong><small>'+note+'</small></div>';
  const options=values=>[...new Set(values)].sort().map(v=>[v,v]);
  const pager=(n,t)=>{const p=new URLSearchParams(params);p.set("pagina",n);return '<a href="'+routeHref("atividade",p)+'">'+t+'</a>';};
  screen.innerHTML=meta+'<h1>Indicadores dos deputados</h1><p class="sub">Investigue a atividade de cada deputado e abra os registros que explicam os números.</p><div class="metrics">'+tile("Deputados",members.length,"no cadastro da coleta")+tile("Projetos de lei",Object.keys(data.projects).length,"apresentados em "+year)+tile("Estados e DF",new Set(members.map(m=>m.uf)).size,"representados")+tile("Plenário",members.filter(m=>m.absent!=null).length,"perfis com frequência")+'</div><section class="panel"><div class="sectionhead"><h2>Explorar atividade</h2><a href="#comparar">Comparar dois ↗</a></div><form data-path="atividade" class="filters">'+selectBox("criterio","Indicador",Object.entries(indicators).map(([k,v])=>[k,v[0]]),key)+selectBox("ordem","Ordenação",[["desc","Maior primeiro"],["asc","Menor primeiro"]],direction)+selectBox("uf","UF",[["","Todas"],...options(members.map(m=>m.uf))],params.get("uf")||"")+selectBox("partido","Partido",[["","Todos"],...options(members.map(m=>m.party))],params.get("partido")||"")+'<label>Parlamentar<input name="nome" value="'+escapeHTML(params.get("nome")||"")+'"></label><button>Aplicar filtros</button></form><p class="source">'+known.length+' com registro · '+(filtered.length-known.length)+' sem dado para este indicador. '+indicators[key][0]+' · '+indicators[key][1]+'.</p>'+
  (known.slice((page-1)*20,page*20).map(m=>'<div class="row"><div><a class="name" href="#deputado/'+m.id+'">'+escapeHTML(m.name)+'</a><small>'+escapeHTML(m.party+" · "+m.uf)+'</small></div><div class="value"><strong>'+formatted(m,key)+'</strong></div></div>').join("")||empty("Nenhum registro neste recorte."))+
  '<div class="row">'+(page>1?pager(page-1,"← Anterior"):"<span></span>")+'<small>Página '+page+'</small>'+(page*20<known.length?pager(page+1,"Próxima →"):"<span></span>")+'</div></section><details class="panel"><summary>Como interpretar os dados</summary><p>Comparamos deputados do cadastro consultado na data da coleta. O perfil oficial informa frequência em dias e separa as justificativas. O percentual divide as ausências não justificadas pela soma das três categorias. As assinaturas vêm dos arquivos anuais de PLs. A cota soma os lançamentos líquidos, inclusive ajustes. Partidos e UFs refletem o cadastro da coleta. Um período menor de exercício pode reduzir contagens absolutas.</p><a href="https://dadosabertos.camara.leg.br/swagger/api.html#arquivos">Arquivos da Câmara ↗</a></details>';
}
function evidence(m,data){
  const list=key=>m[key].map(id=>'<a href="#proposta/'+id+'">PL '+escapeHTML(data.projects[id])+'/'+data.year+'</a>').join(" · ")||"Nenhum PL identificado no arquivo.";
  return '<section class="panel"><h3>Atividade em '+data.year+'</h3>'+auditStats(m,data.year)+'<details><summary>Primeira assinatura · '+m.first.length+'</summary>'+list("first")+'</details><details><summary>Demais assinaturas · '+m.co.length+'</summary>'+list("co")+'</details><p>Propostas relatadas · '+formatted(m,"reports")+'</p><p><a href="#comparar?a='+m.id+'">Comparar este mandato ↗</a></p></section>';
}
async function expenseLedger(id,params,signal){
  const data=await dataset();
  const m=data.members.find(m=>m.id===Number(id));
  if(!m||m.expense===null||Number(params.get("ano"))!==data.year)return null;
  const rows=(await archiveFile('ceap-'+m.id)).filter(r=>!params.get("mes")||r[0]===Number(params.get("mes")));
  const page=Math.max(1,Number(params.get("pagina"))||1);
  return {dados:rows.slice((page-1)*20,page*20).map(([mes,tipoDespesa,nomeFornecedor,cents,urlDocumento])=>({mes,ano:data.year,tipoDespesa,nomeFornecedor,valorLiquido:cents/100,urlDocumento})),
    totalPeriodo:rows.reduce((total,r)=>total+r[3],0)/100, quantidade:rows.length,
    temProxima:rows.length>20*page,fonte:"https://www.camara.leg.br/cotas/Ano-"+data.year+".csv.zip",consultadoEm:data.collected};
}

async function chamberOverview(signal){
  const [data,decisions]=await Promise.all([dataset(),archiveFile("decisoes")]);
  if(signal.aborted)return;
  const votes=Object.entries(decisions).map(([id,d])=>({id,date:d[0],title:d[1],subject:d[2]}))
    .sort((a,b)=>b.date.localeCompare(a.date));
  const end=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(new Date(data.collected));
  houseOverview({title:"Raio-X dos deputados",house:"Câmara dos Deputados",members:data.members,
    period:{start:data.year+"-01-01",end},votes,profile:"deputado",vote:"votacao",listing:"votacoes",
    coverage:"A Câmara inclui deliberações de plenário e de comissões."});
}
