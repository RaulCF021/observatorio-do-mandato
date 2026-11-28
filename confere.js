/* A frase fica na aba. Links de ficha contêm apenas os identificadores do registro. */
const confereDraft = {frase: '', casa: '', nome: '', proposta: '', voto: '', revisar: false};
const confereHouses = {camara: 'Câmara dos Deputados', senado: 'Senado Federal'};

function confereDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return match ? [match[3], match[2], match[1]].join('/') : String(value || '');
}

function confereSource(value, title) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && /(^|\.)(camara|senado)\.leg\.br$/.test(url.hostname)) {
      return '<a href="'+escapeHTML(url.href)+'" target="_blank" rel="noopener noreferrer">'+title+' ↗</a>';
    }
  } catch { /* Uma fonte sem endereço válido não gera link. */ }
  return '';
}

function confereHref(house, decision, member) {
  return '#confere?'+new URLSearchParams({casa: house, decisao: decision, parlamentar: member});
}

async function confereCard(params, signal) {
  const house = params.get('casa'), decision = params.get('decisao'), member = params.get('parlamentar');
  const host = document.querySelector('#confereMain');
  const start = '<a class="back" href="#confere">← Conferir outro voto</a>';
  if (!Object.hasOwn(confereHouses, house) || !/^\d+(?:-\d+)?$/.test(decision || '') || !/^\d+$/.test(member || '')) {
    host.innerHTML = '<h2>Link de ficha incompleto</h2><p>Escolha o parlamentar e a votação para abrir o registro.</p>'+start;
    return;
  }
  const record = await ConfereRecords.get({house, decision, member});
  if (signal.aborted) return;
  if (!record) {
    host.innerHTML = '<h2>Ficha fora da edição disponível</h2><p>Pesquise a proposta pelo número para consultar o acervo atual.</p>'+start;
    return;
  }
  const status = {secret: 'Votação secreta', missing: 'Sem voto individual no acervo', conflict: 'Registros divergentes no acervo'};
  const position = ['recorded','other'].includes(record.status) ? record.vote : status[record.status];
  const claimed = confereDraft.casa === house && confereDraft.selecionado === confereHref(house, decision, member) ? confereDraft.voto : '';
  const sources = [confereSource(record.source, 'Abrir votação oficial')];
  if (record.voteSource !== record.source) sources.push(confereSource(record.voteSource, 'Ver registros nominais'));
  host.innerHTML = '<article class="confereSheet"><div class="confereStamp">'+escapeHTML(confereHouses[house])+' · '+escapeHTML(confereDate(record.date))+'</div><h2>'+escapeHTML(record.person)+'</h2><div class="conferePosition"><small>Registro oficial</small><strong>'+escapeHTML(position || 'Registro insuficiente')+'</strong></div>'+
    (claimed ? '<p>Posição indicada na sua busca: <b>'+escapeHTML(claimed)+'</b></p>' : '')+
    '<h3>O que estava em votação</h3><p class="confereSubject">'+escapeHTML(record.description || 'O objeto da decisão não está descrito nesta edição.')+'</p><p class="source">'+escapeHTML(record.code)+' · Votação '+escapeHTML(record.id)+'</p><div class="consultaSources">'+sources.filter(Boolean).join('')+'</div>'+
    '<div class="consultaActions"><button id="confereShare" type="button">Copiar link da ficha</button><a href="#confere">Conferir outro voto</a></div><p id="confereShareStatus" role="status"></p></article>';
  document.querySelector('#confereShare').onclick = async () => {
    const statusEl = document.querySelector('#confereShareStatus');
    const url = new URL(location.href);
    url.hash = confereHref(house, decision, member);
    try { await navigator.clipboard.writeText(url.href); statusEl.textContent = 'Link da ficha copiado.'; }
    catch {
      statusEl.textContent = 'Copie o endereço da ficha abaixo.';
      const input = consultaElement(statusEl, 'input');
      input.readOnly = true; input.value = url.href; input.setAttribute('aria-label','Link da ficha'); input.select();
    }
  };
}

async function renderConfere(params, signal) {
  screen.innerHTML = '<a href="#pesquisa">← Pesquisa</a><h1>Confere esse voto?</h1><section class="panel" id="confereMain">Carregando ficha…</section>';
  const host = document.querySelector('#confereMain');
  if (params.size) {
    try { await confereCard(params, signal); }
    catch { if (!signal.aborted) host.innerHTML = '<p>O acervo está indisponível. Tente abrir a ficha novamente.</p><button type="button" id="retry">Tentar novamente</button>'; }
    return;
  }
  host.innerHTML = '<p>Confira o voto de um deputado ou senador em uma decisão específica. A IA identifica os dados da frase para você revisar antes da consulta.</p>'+
    '<form id="conferePhrase" class="consultaForm"><label for="cfText">Qual afirmação você recebeu?</label><textarea id="cfText" rows="2" maxlength="500" required placeholder="Nome do parlamentar, posição e número da proposta"></textarea><div class="consultaActions"><button type="submit">Interpretar com IA</button><button class="consultaSecondary" type="button" id="cfManual">Preencher os dados</button></div><p id="cfAIStatus" role="status"></p></form>'+
    '<form id="confereReview" hidden><h2>Dados da consulta</h2><div class="confereFields"><label>Casa<select required name="casa"><option value="">Selecione</option><option value="camara">Câmara dos Deputados</option><option value="senado">Senado Federal</option></select></label><label>Nome do parlamentar<input required maxlength="120" name="nome"></label><label>Proposta<input required name="proposta" maxlength="40" placeholder="PL 123/2025"></label><label>Posição indicada na frase<select name="voto"><option value="">Não informada</option><option>Sim</option><option>Não</option><option>Abstenção</option></select></label></div><button type="submit">Buscar registro nominal</button></form><div id="cfMatches" role="status"></div>';
  const phrase = document.querySelector('#conferePhrase'), text = document.querySelector('#cfText');
  const review = document.querySelector('#confereReview'), matches = document.querySelector('#cfMatches');
  const manual = document.querySelector('#cfManual'), aiStatus = document.querySelector('#cfAIStatus');
  let revision = 0;
  const clearMatches = () => { revision++; matches.replaceChildren(); delete confereDraft.selecionado; };
  function showReview(focus) {
    confereDraft.revisar = true; review.hidden = false;
    for (const key of ['casa','nome','proposta','voto']) review.elements[key].value = confereDraft[key] || '';
    if (focus) review.elements.casa.focus();
  }
  text.value = confereDraft.frase;
  if (confereDraft.revisar) showReview(false);
  text.oninput = () => {
    confereDraft.frase = text.value; confereDraft.revisar = false; review.hidden = true;
    Object.assign(confereDraft, {casa:'',nome:'',proposta:'',voto:''}); aiStatus.textContent = ''; clearMatches();
  };
  manual.onclick = () => showReview(true);
  phrase.onsubmit = async event => {
    event.preventDefault(); event.stopPropagation();
    if (!text.value.trim()) { aiStatus.textContent = 'Escreva uma frase para interpretar.'; text.focus(); return; }
    clearMatches(); review.hidden = true; confereDraft.revisar = false;
    const button = phrase.querySelector('[type=submit]');
    button.disabled = true; text.readOnly = true; manual.disabled = true;
    aiStatus.textContent = 'Interpretando a afirmação…';
    try {
      const response = await fetch(consultaOrigin+'/api/confere/interpretar', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({frase:text.value.trim()}),signal});
      const data = await response.json();
      if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'A interpretação está indisponível.');
      if (signal.aborted) return;
      for (const key of ['casa','nome','proposta','voto']) confereDraft[key] = typeof data[key] === 'string' ? data[key] : '';
      showReview(true); aiStatus.textContent = 'Revise os campos antes de buscar o registro.';
    } catch(error) {
      if (!signal.aborted) { aiStatus.textContent = (error instanceof TypeError ? 'Sem conexão com o serviço de IA.' : error.message)+' Você pode preencher os campos abaixo.'; showReview(false); }
    } finally { button.disabled = false; text.readOnly = false; manual.disabled = false; }
  };
  review.oninput = () => { Object.assign(confereDraft,Object.fromEntries(new FormData(review))); clearMatches(); };
  review.onsubmit = async event => {
    event.preventDefault(); event.stopPropagation();
    clearMatches(); const request = revision;
    Object.assign(confereDraft,Object.fromEntries(new FormData(review)));
    matches.textContent = 'Buscando o parlamentar e as decisões na edição disponível…';
    try {
      const result = await ConfereRecords.search({house:confereDraft.casa,person:confereDraft.nome.trim(),proposal:confereDraft.proposta.trim()});
      if (signal.aborted || revision !== request) return;
      matches.replaceChildren();
      if (!result.members.length || !result.decisions.length) {
        matches.textContent = !result.decisions.length ? 'Nenhuma decisão encontrada para essa proposta nesta Casa e edição. Confira a sigla, o número e o ano.' : 'Nenhum parlamentar encontrado com esse nome para esta consulta. Confira o nome e a Casa.';
        return;
      }
      const form = consultaElement(matches, 'form', undefined, 'conferePick');
      consultaElement(form,'h3','Abrir a ficha do voto');
      function addSelect(title, items) {
        const label = consultaElement(form,'label',title), select = consultaElement(label,'select');
        select.required = true;
        if (items.length > 1) select.add(new Option('Selecione uma opção',''));
        for (const [id, text] of items) select.add(new Option(text,id));
        return select;
      }
      const member = addSelect('Parlamentar', result.members.map(m=>[m.id,m.name]));
      const decision = addSelect('Decisão', result.decisions.map(d=>[d.id,[confereDate(d.date),d.code,d.description].filter(Boolean).join(' · ')]));
      const detail = consultaElement(form,'p',undefined,'confereSubject');
      function displayDecision() { detail.textContent = result.decisions.find(d=>String(d.id)===decision.value)?.description || ''; }
      decision.onchange = displayDecision; displayDecision();
      consultaElement(form,'button','Abrir ficha').type='submit';
      form.onsubmit = event => { event.preventDefault(); event.stopPropagation(); confereDraft.selecionado = confereHref(result.house,decision.value,member.value); location.hash = confereDraft.selecionado; };
      (member.options.length > 1 ? member : decision).focus();
    } catch(error) { if (!signal.aborted && revision === request) matches.textContent = error.message || 'Falha ao buscar a votação. Tente novamente.'; }
  };
}
