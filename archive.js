// Consultas reproduzíveis aos arquivos anuais da Câmara distribuídos no lançamento.
const archiveCache = new Map();
async function loadNominalChunks(choices,signal) {
  const buckets = [...new Set(choices.map(vote => Number.parseInt(vote.id,10) % 64))];
  const chunks = new Map();
  for (let i=0;i<buckets.length && !signal.aborted;i+=8) {
    await Promise.all(buckets.slice(i,i+8).map(async key => chunks.set(key,await archiveFile("votos-"+key))));
  }
  return chunks;
}
const dataOrigin = document.querySelector('meta[name="observatorio-api"]')?.content || '';
let editionPromise;
function archiveRoot() {
  if (!dataOrigin) return Promise.resolve('public-data/');
  if (!editionPromise) editionPromise = fetch(dataOrigin+'/datasets/current.json', {cache:'no-store'}).then(async response => {
    if (!response.ok) throw Error('Não foi possível consultar a edição atual dos dados. Tente recarregar.');
    const manifest = await response.json();
    if (!/^\d{8}T\d{12}Z$/.test(manifest.release)) throw Error('Identificador da edição inválido.');
    return dataOrigin+'/datasets/releases/'+manifest.release+'/';
  }).catch(error => { editionPromise = null; throw error; });
  return editionPromise;
}
function archiveFile(name) {
  if(!archiveCache.has(name))archiveCache.set(name,archiveRoot().then(root=>fetch(root+name+".json",{cache:"no-cache"})).then(r=>{
    if(!r.ok)throw Error("Falha ao carregar o acervo da edição.");
    return r.json();
  }).catch(e=>{archiveCache.delete(name);throw e;}));
  return archiveCache.get(name);
}
const fold = s => String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function proposition(id,parts) {
  const [siglaTipo,numero,ano,ementa,data,stage,urlInteiroTeor]=parts;
  return {id,siglaTipo,numero,ano,ementa,data,statusProposicao:{descricaoSituacao:stage},urlInteiroTeor};
}
function decision(id,parts){
  return {id,data:parts[0],siglaOrgao:parts[1],descricao:parts[2]};
}
async function archived(path,params) {
  const [resource,id,sub]=path.split("/"), meta=await archiveFile("acervo");
  const base="https://dadosabertos.camara.leg.br";
  const annual=n=>base+"/arquivos/"+n+"/csv/"+n+"-"+meta.year+".csv";
  const detail=base+"/api/v2/"+path.replace(/^propostas/,"proposicoes");
  const answer=(dados,fonte,paged=false)=>{
    const page=Math.max(1,parseInt(params.get("pagina"))||1),offset=(page-1)*20;
    return {dados:paged?dados.slice(offset,offset+20):dados,fonte,consultadoEm:meta.date,
      temProxima:paged&&dados.length>offset+20,archived:true};
  };
  const start=params.get("inicio"), end=params.get("fim");
  if(start&&end&&start>end)throw Error("Confira o intervalo entre as datas.");
  const within=day=>(!start||(day&&day>=start))&&(!end||(day&&day<=end));
  if(resource==="deputados"){
    const data=await dataset();
    if(sub==="despesas"){
      return answer([], "https://www.camara.leg.br/cotas/Ano-"+meta.year+".csv.zip");
    }
    if(id){
      const m=data.members.find(m=>String(m.id)===id);
      if(!m)return answer({ultimoStatus:{nome:"Deputado "+id,situacao:"Fora do cadastro da coleta anual. O registro oficial identifica o parlamentar."}},detail);
      return answer({ultimoStatus:{nome:m.name,siglaUf:m.uf,siglaPartido:m.party}},detail);
    }
    const rows=data.members.filter(m=>(!params.get("uf")||m.uf===params.get("uf"))&&(!params.get("partido")||fold(m.party)===fold(params.get("partido")))&&fold(m.name).includes(fold(params.get("nome")))).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
    return answer(rows.map(m=>({id:m.id,nome:m.name,siglaUf:m.uf,siglaPartido:m.party})),base+"/api/v2/deputados",true);
  }
  if(resource==="propostas"){
    if(id&&sub==="votacoes"){
      const all=await archiveFile("decisoes");
      return answer(Object.entries(all).filter(([,v])=>v[3].includes(id)).map(([k,v])=>decision(k,v)).sort((a,b)=>b.data.localeCompare(a.data)),detail);
    }
    if(id){
      const parts=(await archiveFile("props-"+(Number(id)%32)))[id];
      if(!parts)throw Error("Proposição fora do acervo desta edição.");
      return answer(proposition(id,parts),detail);
    }
    const authored=params.get("autor")?new Set((await archiveFile("autorias"))[params.get("autor")]||[]):null;
    const chunks=await Promise.all(Array.from({length:32},(_,i)=>archiveFile("props-"+i)));
    const list=chunks.flatMap(chunk=>Object.entries(chunk).filter(([k,p])=>
      (!authored||authored.has(Number(k)))&&(!params.get("tipo")||p[0]===params.get("tipo").toUpperCase())&&
      (!params.get("numero")||p[1]===params.get("numero"))&&(!params.get("ano")||p[2]===params.get("ano"))&&within(p[4])&&
      fold(p[3]).includes(fold(params.get("assunto")))).map(([k,p])=>proposition(k,p)));
    list.sort((a,b)=>Number(b.id)-Number(a.id));return answer(list,annual("proposicoes"),true);
  }
  const decisions=await archiveFile("decisoes");
  if(!id)return answer(Object.entries(decisions).filter(([,v])=>within(v[0])).map(([k,v])=>decision(k,v)).sort((a,b)=>b.data.localeCompare(a.data)),annual("votacoes"),true);
  if(!decisions[id])throw Error("Votação fora do acervo desta edição.");
  if(sub==="votos"){
    const rows=(await archiveFile("votos-"+(parseInt(id)%64)))[id]||[];
    return answer(rows.map(([id,nome,siglaPartido,siglaUf,tipoVoto])=>({deputado_:{id,nome,siglaPartido,siglaUf},tipoVoto})),detail);
  }
  const v=decision(id,decisions[id]);
  v.proposicoesAfetadas=await Promise.all(decisions[id][3].map(async k=>proposition(k,(await archiveFile("props-"+(Number(k)%32)))[k])));
  return answer(v,detail);
}

const freshness = document.querySelector("#freshness");
if (freshness) {
  const stamp = new Intl.DateTimeFormat("pt-BR", {
    timeZone:"America/Sao_Paulo", day:"2-digit", month:"2-digit", year:"numeric",
    hour:"2-digit", minute:"2-digit", hour12:false
  });
  archiveFile("atualizacao").then(status => {
    const title=document.createElement("strong");
    title.textContent="Última atualização · Brasília";
    const items=[["Câmara",status.camara],["Senado",status.senado]].map(([house,value])=>{
      const time=document.createElement("time");
      time.dateTime=value;
      time.textContent=house+" · "+stamp.format(new Date(value));
      return time;
    });
    freshness.replaceChildren(title,...items);
    if (dataOrigin) fetch(dataOrigin+'/datasets/status.json',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(state=>{
      const schedule=document.createElement('small');
      schedule.textContent=state.running?'Coleta automática em andamento · exibindo a última edição validada':state.outcome==='failure'?'Última tentativa falhou · edição anterior preservada':'Coleta automática · 00h30, 06h30, 12h30 e 18h30';
      if(state.next_run) schedule.title='Próxima coleta: '+stamp.format(new Date(state.next_run))+' · Brasília';
      freshness.append(schedule);
    }).catch(()=>{});
  }).catch(()=>{freshness.textContent="Horário da última atualização indisponível.";});
}
