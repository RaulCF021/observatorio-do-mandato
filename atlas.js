// Todas as consultas usam o mesmo recorte reproduzível, gravado no fragmento da URL.
function atlasURL(params, changes, route="mapa") {
  const next=new URLSearchParams(params);
  for(const [key,value] of Object.entries(changes)){
    if(value)next.set(key,value);else next.delete(key);
  }
  return "#"+route+"?"+next;
}
function atlasSelect(key,label,values,current,all){
  const choices=values.map(v=>Array.isArray(v)?v:[v,v]);
  return selectBox(key,label,all?[["",all],...choices]:choices,current);
}
function grouped(rows,key){
  const counts=new Map();
  for(const row of rows)counts.set(row[key],(counts.get(row[key])||0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]),"pt-BR"));
}
function voteIntent(text){
  const m=text.match(/(?:votou|votaram|votos?)\s+(contra|a favor)(?:\s+(?:d[ao]|[ao]))?\s+(.+)/);
  return m?{vote:m[1]==="contra"?"Não":"Sim",term:m[2].replace(/[?!.]+$/,"").trim()}:null;
}
function geographicFigure(states,counts,title,unit,linkFor,enabled=()=>true,selectedUF=""){
  const peak=Math.max(0,...counts.values());
  const palette=["#293745","#43626b","#568181","#8da697","#d4ceb0","#f1bf75"];
  const paths=states.map(s=>{
    const n=counts.get(s.uf)||0;
    const shade=n?1+Math.min(4,Math.floor(4*Math.sqrt(n/peak))):0;
    const label=escapeHTML(s.name+" · "+n+" "+unit);
    const path='<path d="'+s.path+'" fill="'+palette[shade]+'" opacity="'+(enabled(s)?1:.28)+'" stroke="#152433" stroke-width=".7"><title>'+label+'</title></path>';
    return linkFor?'<a href="'+escapeHTML(linkFor(s))+'" aria-label="'+label+'"'+(s.uf===selectedUF?' aria-current="true"':'')+'>'+path+'</a>':path;
  }).join("");
  return '<section class="panel resultMap"><h2>'+escapeHTML(title)+'</h2><svg class="brMap" viewBox="0 0 415 410" aria-label="'+escapeHTML(title)+'">'+paths+'</svg><small>'+escapeHTML(unit)+' por UF · escala de 0 a '+peak+' · <a href="https://servicodados.ibge.gov.br/api/docs/malhas">IBGE ↗</a></small></section>';
}

function bancadaSplit(votes, chunks, uf) {
  return votes.flatMap(vote => {
    const bucket = Number.parseInt(vote.id,10) % 64;
    const records = chunks.get(bucket)?.[vote.id];
    if (!records) throw new Error("Uma votação do acervo está sem o arquivo de votos.");
    const counts = {sim:0, nao:0, outras:0};
    for (const [, , , state, position] of records) {
      if (state !== uf) continue;
      const key = fold(position).trim();
      if (key === "sim" || key === "nao") counts[key]++;
      else counts.outras++;
    }
    return counts.sim && counts.nao ? [{...vote,...counts}] : [];
  });
}

async function renderBancada(panel, state, votes, params, signal) {
  const start = params.get("inicio") || "";
  const end = params.get("fim") || "";
  const esc = escapeHTML;
  panel.innerHTML = '<div class="bancadaIntro"><p class="bancadaLabel">Minha bancada · Câmara</p><h2>'+esc(state.name)+'</h2><p>Veja as votações nominais em que a bancada registrou pelo menos um Sim e um Não.</p></div>'+
    '<form class="bancadaFilters" novalidate><label>De <input type="date" name="inicio" value="'+esc(start)+'"></label><label>Até <input type="date" name="fim" value="'+esc(end)+'"></label><button type="submit">Filtrar</button></form>'+
    '<div class="bancadaResults" aria-live="polite"></div>';
  const form = panel.querySelector("form");
  const target = panel.querySelector(".bancadaResults");
  form.onsubmit = event => {
    event.preventDefault();
    event.stopPropagation();
    const fields = new FormData(form);
    const href = atlasURL(params,{inicio:fields.get("inicio"),fim:fields.get("fim"),pagina:""});
    if (location.hash !== href) location.hash = href;
  };
  const validDate = value => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value);
  if (!validDate(start) || !validDate(end) || (start && end && start > end)) {
    target.textContent = "Confira as datas. O início deve ser anterior ou igual ao fim.";
    return;
  }
  target.textContent = "Conferindo os votos registrados…";
  try {
    const candidates = votes.filter(vote => {
      const day = vote.date.slice(0,10);
      return (!start || day >= start) && (!end || day <= end);
    });
    const chunks = await loadNominalChunks(candidates,signal);
    if (signal.aborted) return;
    const splits = bancadaSplit(candidates,chunks,state.uf);
    const pageSize = 8;
    const pages = Math.max(1,Math.ceil(splits.length/pageSize));
    const page = Math.min(pages,Math.max(1,Number.parseInt(params.get("pagina"),10)||1));
    const result = splits.slice((page-1)*pageSize,page*pageSize);
    const back = new URLSearchParams(params);
    back.delete("casa");
    const voteHref = vote => "#votacao/"+vote.id+"?"+new URLSearchParams({uf:state.uf,mapa:back.toString()});
    const pageLink = (n,label) => '<a href="'+esc(atlasURL(params,{pagina:String(n)}))+'">'+label+'</a>';
    target.innerHTML = '<div class="bancadaCount"><strong>'+splits.length+'</strong><span>'+ (splits.length===1?'votação dividida':'votações divididas')+'<small>'+candidates.length+' votações nominais da Câmara analisadas no recorte</small></span></div>'+
      (result.length ? '<ul class="bancadaVotes">'+result.map(v => {
        const day = v.date.slice(0,10).split("-").reverse().join("/");
        const yes = 100*v.sim/(v.sim+v.nao);
        return '<li><a class="bancadaVote" href="'+esc(voteHref(v))+'"><strong>'+esc(v.code||"Deliberação")+' <span aria-hidden="true">↗</span></strong><small>'+esc([day,v.org].filter(Boolean).join(" · "))+'</small><p>'+esc(v.subject||"Descrição disponível no registro da votação.")+'</p><div class="bancadaBar" aria-hidden="true"><i style="width:'+yes+'%"></i></div><div class="bancadaTally"><span>'+v.sim+' Sim</span><span>'+v.nao+' Não</span>'+(v.outras?'<span>'+v.outras+' outros registros</span>':'')+'</div></a></li>';
      }).join("")+'</ul>' : '<p>Nenhuma divisão encontrada nas votações nominais disponíveis neste recorte.</p>')+
      (pages>1?'<div class="row bancadaPages">'+(page>1?pageLink(page-1,"← Anterior"):"<span></span>")+'<small>Página '+page+' de '+pages+'</small>'+(page<pages?pageLink(page+1,"Próxima →"):"<span></span>")+'</div>':"")+
      '<p class="source">Usa a UF registrada em cada voto e considera todo o estado, inclusive quando o mapa está filtrado por partido. Ausência de voto registrado e falta em plenário são medidas distintas.</p>';
  } catch (error) {
    if (!signal.aborted) target.innerHTML = '<p>Não foi possível conferir os votos deste recorte.</p><button type="button" id="retry">Tentar novamente</button>';
  }
}
async function renderAtlas(params,signal,route){
  if(route==="pesquisa") return renderPesquisa(params,signal);
  const search=route==="pesquisa";
  const [atlas,chamber,senate]=await Promise.all([archiveFile("atlas"),dataset(),archiveFile("senado")]);
  const esc=escapeHTML,upper=s=>fold(s).toUpperCase();
  const parsed=interpretNominalQuestion(params.get("q")||"",atlas.states);
  if(signal.aborted)return;
  if(parsed?.error){
    screen.innerHTML='<h1>Pesquisa</h1><section class="panel"><p>'+escapeHTML(parsed.error)+'</p><p><a href="#pesquisa">Reformular pergunta</a></p></section>';
    return;
  }
  const house=parsed?.house||(params.get("casa")==="senado"?"senado":"camara");
  const senators=house==="senado", roster=senators?senate.members:chamber.members;
  const question=params.get("q")||"",normalized=fold(question).trim();
  const askVote=parsed||voteIntent(normalized);
  const asksAbsence=/^(?:(?:qual partido|qual bancada) (?:faltou mais sem justificativa|(?:teve|registrou) mais (?:faltas|ausencias) (?:injustificadas|nao justificadas))|(?:faltas|ausencias) (?:injustificadas|nao justificadas) por partido)\??$/.test(normalized);
  const asksDeviation=/^(?:qual (?:politico|deputado) (?:votou mais diferente da sua sigla|mais divergiu (?:do seu partido|da orientacao partidaria))|quem (?:mais divergiu da orientacao do partido|votou mais contra o proprio partido)|divergencias com a orientacao partidaria)\??$/.test(normalized);
  const intent=asksAbsence?"faltas":asksDeviation?"orientacao":askVote?"votos":"";
  const mode=askVote||params.get("modo")==="votos"?"votos":"representacao";
  const voting=mode==="votos", region=parsed?.region||params.get("regiao")||"",uf=parsed?.uf||params.get("uf")||"";
  const byUF=new Map(atlas.states.map(s=>[s.uf,s]));
  const areaOk=m=>(!uf||m.uf===uf)&&(!region||byUF.get(m.uf)?.region===region);
  const choices=senators?senate.votes.filter(v=>!v.secret&&v.rolls.length).map(v=>({...v,code:v.title,org:"SF"})):atlas.choices;
  const normalizedCode=s=>fold(s).replace(/[^a-z0-9]/g,"");
  const found=askVote?choices.filter(v=>{
    if(parsed){
      const identifiers=String(v.code).match(/\b(?:PEC|PLP|PL|MPV|PDL|REQ|RQS)\s*\d+\/\d{4}/gi)||[];
      return identifiers.some(code=>normalizedCode(code)===normalizedCode(parsed.term)) && (!parsed.stage||fold(v.subject).includes(parsed.stage));
    }
    return normalizedCode([v.code,v.subject].join(" ")).includes(normalizedCode(askVote.term));
  }):choices;
  const selected=found.find(v=>v.id===params.get("decisao"))||(askVote?(found.length===1?found[0]:null):found[0]);
  let rows=roster,available=roster;
  if(voting){
    let list=[];
    if(selected){
      if(senators)list=selected.rolls.map(([id,name,uf,vote])=>({id,name,uf,vote,party:""}));
      else {
        const chunk=await archiveFile("votos-"+(parseInt(selected.id)%64));
        list=chunk[selected.id].map(([id,name,party,uf,vote])=>({id,name,party,uf,vote}));
      }
    }
    rows=list;available=list;
  }
  const allowParty=!(senators&&voting);
  const party=allowParty?params.get("partido")||"":"";
  const parties=grouped(available,"party").map(([p])=>p).filter(Boolean).sort();
  const vote=askVote?.vote||params.get("voto")||"";
  const matchesParty=m=>!party||upper(m.party)===upper(party);
  const regionalRows=rows.filter(matchesParty);
  const counted=regionalRows.filter(m=>!voting||!vote||upper(m.vote)===upper(vote));
  const visible=counted.filter(areaOk);
  const counts=new Map(grouped(counted,"uf"));
  const tallies=regionalRows.filter(areaOk);
  const regionNames=[...new Set(atlas.states.map(s=>s.region))].filter(r=>!region||region===r);
  const regionVotes=voting&&selected?'<section class="panel"><h2>Como cada região votou</h2><p class="source">Registros da deliberação no recorte de partido e território. Outras posições incluem as demais classificações da Casa.</p><table><thead><tr><th>Região</th><th>Sim</th><th>Não</th><th>Abstenção</th><th>Outras</th></tr></thead><tbody>'+regionNames.filter(r=>!uf||byUF.get(uf)?.region===r).map(r=>{
    const group=tallies.filter(m=>byUF.get(m.uf)?.region===r);
    const counts=new Map(grouped(group,"vote").map(([v,n])=>[fold(v),n]));
    const columns=["sim","nao","abstencao"].map(k=>counts.get(k)||0);
    columns.push(group.length-columns.reduce((a,b)=>a+b,0));
    return '<tr><th>'+esc(r)+'</th>'+columns.map(n=>'<td>'+n+'</td>').join("")+'</tr>';
  }).join("")+'</tbody></table></section>':"";
  const displayVote=v=>v.date+" · "+(v.code||v.org)+" · "+(v.subject||"").slice(0,90);
  const evidence=v=>"#"+(senators?"senadovoto/":"votacao/")+v.id;
  const dname=senators?"senador":"deputado";
  const link=m=>'<a href="'+("#"+dname+"/"+encodeURIComponent(m.id))+'">'+esc(m.name)+'</a>';
  let underlying;
  let answer="",mapLabel="",mapUnit="";
  const resultCounts=new Map();
  const accumulate=(uf,n)=>resultCounts.set(uf,(resultCounts.get(uf)||0)+n);
  if(question){
    if(!intent)answer=empty("Não reconheci a consulta. Experimente uma das perguntas sugeridas.");
    else if(askVote)answer='<p>Interpretação: registros “'+esc(askVote.vote||"todos os registros nominais")+'” em deliberações sobre “'+esc(askVote.term)+'”. '+found.length+' deliberação(ões) encontrada(s).</p>'+(selected?'<p>'+visible.length+' registro(s) no recorte. <a href="'+evidence(selected)+'">Conferir decisão ↗</a></p>':found.length?'Escolha a deliberação no filtro abaixo.':'Tente o código da proposta ou um termo da descrição da votação.');
    if(askVote&&selected){
      mapLabel="Votos por estado";mapUnit=askVote.vote?"registros "+askVote.vote:"registros nominais";
      visible.forEach(m=>accumulate(m.uf,1));
      answer+='<table><thead><tr><th>Parlamentar</th><th>UF</th><th>Voto</th></tr></thead><tbody>'+visible.map(m=>'<tr><td>'+link(m)+'</td><td>'+esc(m.uf)+'</td><td>'+esc(m.vote)+'</td></tr>').join("")+'</tbody></table>';
    }
    else if(intent&&!askVote&&senators)answer=empty("Este cálculo requer dados de frequência ou orientação da bancada. Nesta edição, ele está disponível na Câmara.");
    else if(asksAbsence){
      mapLabel="Ausências não justificadas por estado";mapUnit="dias de ausência";
      underlying={headers:["Deputado","ID","Partido do cadastro","UF","Dias de ausência não justificada","Dias classificados","Fonte"],rows:[]};
      const groups=new Map();
      for(const m of roster.filter(areaOk).filter(matchesParty)){
        if(m.absent==null)continue;
        accumulate(m.uf,m.absent);
        underlying.rows.push([m.name,m.id,m.party,m.uf,m.absent,m.absent+m.present+m.justified,"https://www.camara.leg.br/deputados/"+m.id+"/presenca-plenario/"+chamber.year]);
        const g=groups.get(m.party)||{total:0,n:0,days:0};
        g.total+=m.absent;g.n++;g.days+=m.absent+m.present+m.justified;groups.set(m.party,g);
      }
      answer='<p>Total de dias de ausência não justificada, por partido do cadastro. Bancadas maiores podem acumular mais dias. A taxa usa todos os dias classificados dos perfis incluídos.</p><table><thead><tr><th>Partido</th><th>Deputados</th><th>Dias de ausência</th><th>Taxa</th></tr></thead><tbody>'+[...groups].sort((a,b)=>b[1].total-a[1].total).map(([p,g])=>'<tr><td>'+esc(p)+'</td><td>'+g.n+'</td><td>'+g.total+'</td><td>'+(g.days?(100*g.total/g.days).toFixed(1).replace(".",",")+"%":"—")+'</td></tr>').join("")+'</tbody></table>';
    }else if(asksDeviation){
      const dataset=await archiveFile("orientacao-atlas");
      const candidates=Object.entries(dataset).map(([id,all])=>{
        const pairs=all.filter(r=>areaOk({uf:r[3]})&&matchesParty({party:r[2]}));
        return {id,name:pairs[0]?.[1],pairs,diff:pairs.filter(r=>r[4]!==r[5])};
      }).filter(m=>m.pairs.length).sort((a,b)=>b.diff.length-a.diff.length||a.name.localeCompare(b.name,"pt-BR"));
      mapLabel="Divergências dos nomes da tabela por estado";mapUnit="divergências";
      const top=candidates.slice(0,10);
      underlying={headers:["Deputado","ID","Partido na votação","UF","Votação","Voto","Orientação","Divergência","Fonte do voto","Fonte da orientação"],rows:top.flatMap(m=>m.pairs.map(([vid,name,party,uf,vote,position])=>[name,m.id,party,uf,vid,vote,position,vote!==position?"Sim":"Não","https://dadosabertos.camara.leg.br/api/v2/votacoes/"+vid+"/votos","https://dadosabertos.camara.leg.br/api/v2/votacoes/"+vid+"/orientacoes"]))};
      top.forEach(m=>m.diff.forEach(r=>accumulate(r[3],1)));
      answer='<p>Dez maiores contagens na Câmara. Cada par exige voto e orientação Sim/Não da própria sigla.</p><table><thead><tr><th>Deputado</th><th>Divergências</th><th>Pares comparáveis</th></tr></thead><tbody>'+top.map(m=>'<tr><td><details><summary>'+esc(m.name)+'</summary>'+m.diff.map(r=>'<p><a href="#votacao/'+r[0]+'">'+esc(r[0])+'</a> · '+esc(r[2])+' orientou '+esc(r[5])+' · voto '+esc(r[4])+'</p>').join("")+'</details></td><td>'+m.diff.length+'</td><td>'+m.pairs.length+'</td></tr>').join("")+'</tbody></table><a href="https://dadosabertos.camara.leg.br/arquivos/votacoesOrientacoes/csv/votacoesOrientacoes-'+chamber.year+'.csv">Orientações oficiais ↗</a>';

    }
  }
  if(signal.aborted)return;
  const examples=["Qual partido faltou mais sem justificativa?","Quem votou contra "+(senators?(choices[0]?.code||"PL"):"PEC 32/2015")+"?","Quem mais divergiu da orientação do partido?"];
  const exampleLink=q=>'<a href="'+esc(atlasURL(params,{q,decisao:"",modo:"",voto:""},"pesquisa"))+'">'+esc(q)+'</a>';
  const filters=atlasSelect("casa","Casa",[["camara","Câmara"],["senado","Senado"]],house)+atlasSelect("modo","Camada",[["representacao","Representação"],["votos","Votação nominal"]],mode)+atlasSelect("regiao","Região",[...new Set(atlas.states.map(s=>s.region))].sort(),region,"Brasil")+atlasSelect("uf","Estado",atlas.states.filter(s=>!region||s.region===region).map(s=>[s.uf,s.name]),uf,"Todos")+(allowParty?atlasSelect("partido","Partido",parties,party,"Todos"):"");
  const voteFilters=voting?'<div class="filters">'+atlasSelect("decisao","Deliberação",found.map(v=>[v.id,displayVote(v)]),selected?.id||"",selected?null:"Escolha a deliberação")+(!askVote?atlasSelect("voto","Registro nominal",grouped(rows,"vote").map(([v])=>v),vote,"Todos"):"")+'</div>':"";
  const regional=grouped(counted.filter(areaOk).map(m=>({region:byUF.get(m.uf)?.region||"Sem UF"})),"region");
  const update=changes=>{location.hash=atlasURL(params,changes,route);};
  if(search){
    const houseSelect=atlasSelect("casa","Casa",[[ "camara","Câmara"],["senado","Senado"]],house);
    const disambiguate=askVote&&found.length>1?atlasSelect("decisao","Qual deliberação?",found.map(v=>[v.id,displayVote(v)]),selected?.id||"","Selecione uma decisão"):"";
    const scope=[senators?"Senado":"Câmara",region,uf,party,parsed?.stage].filter(Boolean).join(" · ");
    const result=question?'<div class="searchResults"><section class="panel"><h2>Resultado da pesquisa</h2>'+ (scope?'<p>Recorte: '+esc(scope)+'</p>':'')+answer+disambiguate+'</section>'+(mapLabel?geographicFigure(atlas.states,resultCounts,mapLabel,mapUnit,null):'')+'</div>':'';
    const daily=!question?todayInCongress(await archiveFile("hoje").catch(()=>null)):"";
    if(signal.aborted)return;
    screen.innerHTML=daily+'<h1>Pesquisa</h1><section class="panel searchDesk"><form id="atlasQuery">'+houseSelect+'<label>Pergunte ao acervo<input type="search" name="q" value="'+esc(question)+'" placeholder="Quem votou contra a PEC 32/2015?"></label><button>Pesquisar</button></form><div class="examples">'+examples.map(exampleLink).join("")+'</div></section>'+result;
    screen.querySelector("#atlasQuery").onsubmit=e=>{
      e.preventDefault();e.stopPropagation();const form=new FormData(e.target);
      location.hash=atlasURL(new URLSearchParams(),{q:form.get("q").trim(),casa:form.get("casa")},"pesquisa");
    };
    screen.querySelector("#atlasQuery select").onchange=e=>{
      const current=screen.querySelector("#atlasQuery input").value.trim();
      location.hash=atlasURL(new URLSearchParams(),{q:current,casa:e.target.value},"pesquisa");
    };
    const table=screen.querySelector(".searchResults table");
    if(table){
      const controls=document.createElement("div");controls.className="exportActions";
      const source=askVote&&selected?(senators?"https://legis.senado.leg.br/dadosabertos/votacao?codigoSessao="+selected.session:"https://dadosabertos.camara.leg.br/api/v2/votacoes/"+selected.id+"/votos"):
        asksDeviation?"https://dadosabertos.camara.leg.br/arquivos/votacoesOrientacoes/csv/votacoesOrientacoes-"+chamber.year+".csv":"https://www.camara.leg.br/deputados/";
      const context=[question,scope,chamber.year,senators?senate.collected:chamber.collected,askVote&&selected?selected.id:"",source,location.href];
      const attach=(title,suffix,extract)=>{
        const button=document.createElement("button");button.type="button";button.textContent=title;
        button.onclick=()=>{
          const {headers,rows}=extract();
          saveEvidenceCsv("observatorio-"+house+"-"+intent+"-"+suffix+".csv",
            [...headers,"Consulta","Recorte","Ano do acervo","Coleta","ID da decisão","Fonte da consulta","Link da consulta"],
            rows.map(r=>[...r,...context]));
        };
        controls.append(button);
      };
      attach("Baixar tabela (CSV)","tabela",()=>({
        headers:Array.from(table.tHead.rows[0].cells,c=>c.textContent),
        rows:Array.from(table.tBodies[0].rows,r=>Array.from(r.cells,c=>(c.querySelector("summary")||c).textContent))
      }));
      if(underlying)attach("Baixar registros do cálculo (CSV)","registros",()=>underlying);
      table.before(controls);
    }
    const decision=screen.querySelector("select[name=decisao]");
    if(decision)decision.onchange=e=>update({decisao:e.target.value});
    return;
  }
  screen.innerHTML='<h1>Mapa</h1><p class="sub">Representação parlamentar e votações por território · Coleta de '+esc(new Date(senators?senate.collected:chamber.collected).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}))+'</p><div id="atlasControls" class="panel"><div class="filters">'+filters+'</div>'+voteFilters+(selected&&voting?'<a href="'+evidence(selected)+'">'+esc(displayVote(selected))+' ↗</a>':"")+'</div><div class="atlasGrid">'+geographicFigure(atlas.states,counts,voting?"Registros nominais por UF":"Parlamentares por UF",voting?"registros":"parlamentares",state=>atlasURL(params,{uf:state.uf===uf?"":state.uf,regiao:region===state.region?region:"",pagina:""}),areaOk,uf)+'<section class="panel"><h2>'+esc(uf||region||"Brasil")+' · '+visible.length+'</h2><p class="source">'+(voting?"Registros da decisão selecionada":"Parlamentares do cadastro")+'</p>'+regional.map(([r,n])=>'<p>'+esc(r)+' · '+n+'</p>').join("")+(voting?'<hr>'+grouped(regionalRows.filter(areaOk),"vote").map(([v,n])=>'<p>'+esc(v)+' · '+n+'</p>').join(""):"")+'<details '+(uf?"open":"")+'><summary>Ver nomes ('+visible.length+')</summary>'+visible.map(m=>'<p>'+link(m)+' · '+esc([m.party,m.uf,voting?m.vote:""].filter(Boolean).join(" / "))+'</p>').join("")+'</details></section></div>'+regionVotes;
  if (!voting && !senators) {
    const map = screen.querySelector(".atlasGrid");
    const representation = map.lastElementChild;
    const bancada = document.createElement("section");
    bancada.className = "panel bancadaPanel";
    bancada.setAttribute("aria-label","Minha bancada");
    const state = byUF.get(uf);
    if (state) {
      representation.querySelector("h2").textContent = state.name+" · "+visible.length;
      representation.querySelector("details").open = false;
      const column = document.createElement("div");
      representation.before(column);
      column.append(bancada,representation);
      void renderBancada(bancada,state,atlas.choices,params,signal);
    } else {
      representation.prepend(bancada);
      bancada.classList.remove("panel");
      bancada.innerHTML = '<h2>Minha bancada</h2><p>Selecione uma UF no mapa ou no filtro Estado para ver onde seus deputados votaram de formas diferentes.</p>';
    }
  }
  document.querySelector("#atlasControls").onchange=e=>{
    const key=e.target.name,value=e.target.value;
    const changes={[key]:value,pagina:""};
    if(key==="casa")Object.assign(changes,{decisao:"",partido:"",voto:""});
    if(key==="regiao")changes.uf="";
    if(key==="modo")Object.assign(changes,{q:"",decisao:"",voto:""});
    if(key==="decisao")changes.voto="";
    update(changes);
  };
}
