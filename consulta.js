// Conversa em memória desta aba. A chave do provedor nunca chega ao navegador.
const consultaState = {session: crypto.randomUUID(), turns: [], pending: false, draft: '', retry: null};
const consultaOrigin = document.querySelector('meta[name="observatorio-api"]')?.content || '';

function consultaElement(parent, tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function consultaSources(parent, evidence) {
  const urls = new Set();
  function visit(value) {
    if (typeof value === 'string' && value.startsWith('https://')) {
      try {
        const url = new URL(value);
        if (url.hostname === 'camara.leg.br' || url.hostname.endsWith('.camara.leg.br')) urls.add(url.href);
      } catch (_) { /* Uma evidência textual não precisa ser URL. */ }
    } else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  }
  visit(evidence);
  if (urls.size) {
    const links = consultaElement(parent, 'div', undefined, 'consultaSources');
    [...urls].slice(0, 20).forEach((url, i) => {
      const a = consultaElement(links, 'a', 'Fonte oficial '+(i+1)+' ↗');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    });
  }
  if (evidence && Object.keys(evidence).length) {
    const details = consultaElement(parent, 'details');
    consultaElement(details, 'summary', 'Conferir evidências e filtros');
    consultaElement(details, 'pre', JSON.stringify(evidence, null, 2));
  }
}

function paintConsulta() {
  const host = document.querySelector('#consultaChat');
  if (!host) return;
  host.replaceChildren();
  const heading = consultaElement(host, 'div', undefined, 'consultaHeading');
  consultaElement(heading, 'h2', 'Pergunte à Câmara');
  const reset = consultaElement(heading, 'button', 'Nova conversa', 'consultaSecondary');
  reset.type = 'button'; reset.disabled = consultaState.pending || !consultaState.turns.length;
  reset.onclick = () => {
    Object.assign(consultaState, {session: crypto.randomUUID(), turns: [], draft: '', retry: null});
    paintConsulta(); document.querySelector('#consultaQuestion').focus();
  };
  consultaElement(host, 'p', 'Investigue despesas, presenças, propostas e votações. Faça outra pergunta para aprofundar a resposta.', 'consultaIntro');
  const log = consultaElement(host, 'div', undefined, 'consultaLog');
  log.setAttribute('role', 'log'); log.setAttribute('aria-label', 'Conversa com a Câmara');
  for (const turn of consultaState.turns) {
    const article = consultaElement(log, 'article', undefined, 'consultaTurn');
    consultaElement(article, 'h3', turn.question);
    const answer = consultaElement(article, 'p', turn.error || turn.data?.resposta || 'Consultando as fontes oficiais…', 'consultaAnswer');
    if (turn.error) answer.setAttribute('role', 'alert');
    if (turn.data) {
      const execution = turn.data.execucao || {};
      consultaElement(article, 'small', 'Interpretação: '+(execution.interpretacao?.usado || 'não informada')+' · Resposta: '+(execution.redacao?.usado || 'cálculo ou consulta direta'));
      consultaSources(article, turn.data.evidencias);
    }
  }
  const form = consultaElement(host, 'form', undefined, 'consultaForm');
  form.noValidate = true;
  const label = consultaElement(form, 'label', 'Sua pergunta'); label.htmlFor = 'consultaQuestion';
  const input = consultaElement(form, 'textarea');
  input.id = 'consultaQuestion'; input.maxLength = 1200; input.rows = 2;
  input.placeholder = 'Qual é a escolaridade de Erika Hilton?'; input.value = consultaState.draft;
  input.disabled = consultaState.pending;
  const actions = consultaElement(form, 'div', undefined, 'consultaActions');
  const submit = consultaElement(actions, 'button', consultaState.pending ? 'Consultando…' : 'Perguntar');
  submit.type = 'submit'; submit.disabled = consultaState.pending;
  const clear = consultaElement(actions, 'button', 'Limpar pergunta', 'consultaSecondary');
  clear.type = 'button'; clear.hidden = !input.value; clear.disabled = consultaState.pending;
  clear.onclick = () => { input.value = ''; consultaState.draft = ''; clear.hidden = true; input.focus(); };
  input.oninput = () => { consultaState.draft = input.value; input.removeAttribute('aria-invalid'); clear.hidden = !input.value; input.style.height = 'auto'; input.style.height = input.scrollHeight+'px'; };
  const status = consultaElement(form, 'p', consultaState.pending ? 'A consulta pode levar alguns instantes.' : '', 'consultaStatus');
  status.setAttribute('role', 'status'); status.id = 'consultaStatus';
  input.setAttribute('aria-describedby', 'consultaStatus');
  form.onsubmit = async event => {
    event.preventDefault(); event.stopPropagation();
    if (consultaState.pending) return;
    const question = input.value.trim();
    if (!question) { status.textContent = 'Escreva uma pergunta para começar.'; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
    const requestId = consultaState.retry?.question === question ? consultaState.retry.id : crypto.randomUUID();
    const turn = {question};
    consultaState.turns.push(turn); consultaState.pending = true; consultaState.draft = '';
    paintConsulta();
    try {
      const response = await fetch(consultaOrigin+'/api/consulta/chat', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({pergunta: question, session_id: consultaState.session, request_id: requestId}),
        signal: AbortSignal.timeout(180000)
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'O serviço de conversa está indisponível. Tente novamente.');
      if (typeof data?.resposta !== 'string') throw new Error('A consulta retornou uma resposta inválida.');
      turn.data = data; consultaState.retry = null;
    } catch (error) {
      turn.error = error.name === 'TimeoutError' ? 'A consulta demorou mais que o esperado. Você pode tentar novamente.' : error.message;
      consultaState.draft = question; consultaState.retry = {question, id: requestId};
    } finally {
      consultaState.pending = false; paintConsulta();
      document.querySelector('#consultaQuestion')?.focus({preventScroll: true});
    }
  };
  if (!consultaState.turns.length) {
    const examples = consultaElement(host, 'div', undefined, 'examples');
    for (const question of ['Qual é a escolaridade de Erika Hilton?', 'Qual foi o último projeto apresentado por Tabata Amaral?', 'Quais foram as últimas votações?']) {
      const button = consultaElement(examples, 'button', question, 'consultaSecondary');
      button.type = 'button';
      button.onclick = () => { input.value = question; input.dispatchEvent(new Event('input')); input.focus(); };
    }
  }
  if (consultaState.turns.length) {
    const checar = consultaElement(host, 'a', 'Conferir um voto da Câmara ou do Senado →', 'back');
    checar.href = '#confere';
  }
  consultaElement(host, 'small', 'Conversa com IA limitada às fontes da Câmara. Confira as evidências. O histórico fica nesta aba enquanto a página estiver aberta.', 'consultaScope');
}

async function renderPesquisa(params, signal) {
  screen.innerHTML = '<div class="researchGrid"><section id="consultaChat" class="panel searchDesk"></section></div>';
  if (params.get('q') && !consultaState.turns.length && !consultaState.draft) consultaState.draft = params.get('q');
  document.querySelector('#consultaChat').insertAdjacentHTML('afterend', '<section class="panel confereEntry"><div><h2>Confere esse voto?</h2><p>Recebeu uma afirmação sobre um deputado ou senador? Confira o voto registrado e o que estava em votação.</p></div><a class="confereAction" href="#confere">Conferir um voto →</a></section>');
  paintConsulta();
  const today = await archiveFile('hoje').catch(() => null);
  if (!signal.aborted) screen.insertAdjacentHTML('afterbegin', todayInCongress(today));
}
