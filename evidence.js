/* Interpreta o objeto explícito no início do registro. Termos incidentais, por
   exemplo "nos termos do parecer", não determinam a classificação. */
function decisionCard(description, result, url) {
  const raw=String(description||"").trim();
  const normalized=fold(raw);
  const object=normalized.replace(/^(?:(?:aprovad[oa]s?|rejeitad[oa]s?)\s+|votacao nominal\s+d)(?:o|a|os|as)\s+/, "");
  const rules=[
    [/^requerimento de retirada (?:de|da) pauta\b/, "Retirada de pauta", "O pedido era retirar a matéria da pauta. O voto Sim apoiava a retirada; o Não se opunha ao pedido."],
    [/^requerimento (?:de urgencia|de regime de urgencia)\b/, "Regime de urgência", "O pedido tratava de acelerar a tramitação. O voto Sim apoiava esse rito; o Não se opunha ao pedido."],
    [/^parecer\b/, "Parecer", "A decisão era sobre acolher o parecer apresentado. Para entender o que o relator recomendou sobre a matéria, consulte o documento vinculado."],
    [/^emenda\b/, "Emenda", "A decisão tratava de uma alteração proposta ao texto. O voto Sim apoiava essa alteração; o Não se opunha a ela."],
    [/^substitutivo\b/, "Substitutivo", "Foi colocado em votação um texto alternativo para substituir a redação em análise."],
    [/^(?:projeto de lei|proposta de emenda a constituicao)\b/, "Texto da proposta", "A votação tratou do texto da proposta nesta etapa. O registro abaixo especifica eventuais turnos, destaques e ressalvas."]
  ];
  const match=rules.find(([pattern])=>pattern.test(object));
  const outcome=result||(/^aprovad[oa]\b/.test(normalized)?"Aprovado":/^rejeitad[oa]\b/.test(normalized)?"Rejeitado":"");
  return '<section class="decisionCard"><h2>O que esse voto decidiu?</h2>'+
    (match?'<h3>'+match[1]+'</h3><p>'+match[2]+'</p>':'<p>Consulte a descrição oficial para identificar o objeto exato desta deliberação.</p>')+
    (outcome?'<p><b>Resultado registrado</b> · '+escapeHTML(outcome)+'</p>':'')+
    '<blockquote>'+escapeHTML(raw||"Descrição não disponível no acervo.")+'</blockquote><a href="'+escapeHTML(url)+'" target="_blank" rel="noopener">Conferir o registro oficial ↗</a></section>';
}

function evidenceCsv(headers,rows) {
  const quote=value=>{
    let text=String(value??"");
    if(/^\s*[=+@-]/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  return "\uFEFF"+[headers,...rows].map(row=>row.map(quote).join(";")).join("\r\n")+"\r\n";
}
function saveEvidenceCsv(filename,headers,rows){
  const url=URL.createObjectURL(new Blob([evidenceCsv(headers,rows)],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
