// Uma observação por deputado e votação. Registros conflitantes são excluídos.
function binaryBallots(records) {
  const ballots = new Map();
  for (const [id,,,,position] of records) {
    const value = fold(position).trim();
    const key = String(id);
    if (value !== "sim" && value !== "nao") {
      ballots.set(key,null);
      continue;
    }
    ballots.set(key,ballots.has(key) && ballots.get(key)!==value ? null : value);
  }
  return ballots;
}

function votingAffinity(choices, chunks, anchorId) {
  const peers = new Map();
  for (const decision of choices) {
    const bucket = Number.parseInt(decision.id,10) % 64;
    const records = chunks.get(bucket)?.[decision.id];
    if (!records) throw new Error("Arquivo nominal indisponível.");
    const ballots = binaryBallots(records);
    const anchor = ballots.get(String(anchorId));
    if (!anchor) continue;
    for (const [id,position] of ballots) {
      if (!position || id === String(anchorId)) continue;
      if (!peers.has(id)) peers.set(id,{same:0, comparisons:[]});
      const peer = peers.get(id);
      const agreed = anchor === position;
      peer.same += Number(agreed);
      peer.comparisons.push({decision,anchor,position,agreed});
    }
  }
  return peers;
}

const affinityPercent = (same,total) => (same/total).toLocaleString("pt-BR",{style:"percent",maximumFractionDigits:1});
const affinityPosition = value => value==="sim"?"Sim":"Não";
const affinityDate = value => value.slice(0,10).split("-").reverse().join("/");

async function renderAffinity(mount,a,b,members,params,signal,scrollToPanel=false) {
  const esc = escapeHTML;
  const start = params.get("inicio") || "";
  const end = params.get("fim") || "";
  const term = (params.get("termo") || "").trim().slice(0,100);
  const minimum = ["1","5","10","20","50"].includes(params.get("min")) ? params.get("min") : "10";
  const order = params.get("ordem")==="menor" ? "menor" : "maior";
  const compareHref = peer => {
    const query = new URLSearchParams(params);
    query.set("a",a.id);
    query.set("b",peer);
    query.set("painel","afinidade");
    return "#comparar?"+query;
  };
  mount.innerHTML = '<div class="sectionhead affinityHead"><h2>Afinidade de voto</h2><button type="button" class="affinityShare">Copiar link do recorte</button></div><p>Compare como dois deputados votaram nas mesmas deliberações.</p><p class="affinityShareStatus" role="status" hidden></p>'+
    '<form class="affinityFilters filters" data-path="comparar" novalidate>'+
    '<input type="hidden" name="a" value="'+a.id+'"><input type="hidden" name="b" value="'+b.id+'"><input type="hidden" name="painel" value="afinidade">'+
    '<label>De <input type="date" name="inicio" value="'+esc(start)+'"></label><label>Até <input type="date" name="fim" value="'+esc(end)+'"></label>'+
    '<label>Termo na descrição ou código <input name="termo" maxlength="100" value="'+esc(term)+'" placeholder="Ex.: educação ou PL 4887/2023"></label>'+
    selectBox("min","Amostra mínima da lista",[1,5,10,20,50].map(n=>[n,n+" em comum"]),minimum)+
    selectBox("ordem","Ordenação da lista",[["maior","Maior concordância"],["menor","Menor concordância"]],order)+
    '<button type="submit">Aplicar filtros</button></form><div class="affinityResults" aria-live="polite">Carregando votos nominais…</div>';
  mount.querySelector(".affinityShare").onclick = async () => {
    const status = mount.querySelector(".affinityShareStatus");
    status.hidden = false;
    const url = new URL(compareHref(b.id),location.href);
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = "Link do recorte copiado.";
    } catch {
      const link = document.createElement("a");
      link.href = url.href;
      link.textContent = "Abrir o recorte para copiar o endereço";
      status.replaceChildren(link);
    }
  };
  if (scrollToPanel) mount.scrollIntoView({block:"start"});
  const target = mount.querySelector(".affinityResults");
  const valid = value => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value);
  if (!valid(start) || !valid(end) || (start && end && start>end)) {
    target.textContent = "Confira as datas. O início deve ser anterior ou igual ao fim.";
    return;
  }
  try {
    const atlas = await archiveFile("atlas");
    const choices = atlas.choices.filter(vote => {
      const day = vote.date.slice(0,10);
      return (!start || day>=start) && (!end || day<=end) && (!term || fold([vote.code,vote.subject].join(" ")).includes(fold(term)));
    });
    const chunks = await loadNominalChunks(choices,signal);
    if (signal.aborted) return;
    const peers = votingAffinity(choices,chunks,a.id);
    const pair = peers.get(String(b.id)) || {same:0,comparisons:[]};
    const total = pair.comparisons.length;
    const pct = total ? affinityPercent(pair.same,total) : "—";
    const compared = choices.length;
    const coverage = compared===1 ? "votação nominal no recorte" : "votações nominais no recorte";
    const ranked = members.flatMap(member => {
      const peer = peers.get(String(member.id));
      return peer && peer.comparisons.length>=Number(minimum) ? [{member,...peer,n:peer.comparisons.length}] : [];
    }).sort((p,q) => (order==="maior"?1:-1)*(q.same*p.n-p.same*q.n)/(p.n*q.n) || q.n-p.n || p.member.name.localeCompare(q.member.name,"pt-BR"));
    const detail = (agree,label) => {
      const rows = pair.comparisons.filter(row => row.agreed===agree);
      if (!rows.length) return "";
      return '<details class="affinityEvidence"'+(agree?'':' open')+'><summary>'+label+' ('+rows.length+')</summary><ul>'+
        rows.map(({decision,anchor,position}) => '<li><a href="'+esc("#votacao/"+decision.id)+'">'+esc(decision.code||"Deliberação")+' · '+affinityDate(decision.date)+' ↗</a><small>'+esc(decision.org)+' · '+esc(decision.subject)+'</small><p>'+esc(a.name)+' · '+affinityPosition(anchor)+' / '+esc(b.name)+' · '+affinityPosition(position)+'</p></li>').join("")+'</ul></details>';
    };
    target.innerHTML = '<div class="affinityPair"><div><p>'+esc(a.name)+' × '+esc(b.name)+'</p><strong>'+pct+'</strong><p>'+ (total ? pair.same+' de '+total+' votos comparáveis foram iguais' : 'Nenhum voto Sim ou Não em comum neste recorte')+'</p></div>'+
      '<div><p>'+compared+' '+coverage+'</p><p>Conta votações em que ambos registraram Sim ou Não. Abstenções, outras posições e votos sem registro ficam fora da amostra.</p></div></div>'+
      detail(false,"Votos diferentes")+detail(true,"Votos iguais")+
      '<div class="affinityNetwork"><h3>Quem vota parecido com '+esc(a.name)+'?</h3><p>Até 12 deputados na ordem escolhida, com pelo menos '+minimum+' votações comparáveis.</p>'+
      (ranked.length ? '<ul>'+ranked.slice(0,12).map(peer => '<li><a href="'+esc(compareHref(peer.member.id))+'"'+(peer.member.id===b.id?' aria-current="true"':'')+'><span>'+esc(peer.member.name)+' <small>'+esc(peer.member.party+'/'+peer.member.uf)+'</small></span><span class="affinityPeerScore"><strong>'+affinityPercent(peer.same,peer.n)+'</strong><small>'+peer.same+' de '+peer.n+'</small></span><span class="affinityTrack" aria-hidden="true"><i style="width:'+100*peer.same/peer.n+'%"></i></span></a></li>').join("")+'</ul>' :
        '<p>Nenhum deputado atingiu a amostra mínima neste recorte. Reduza o mínimo ou amplie o período.</p>')+'</div>';
  } catch (error) {
    if(!signal.aborted)target.innerHTML = '<p>Não foi possível carregar os votos nominais.</p><button type="button" id="retry">Tentar novamente</button>';
  }
}
