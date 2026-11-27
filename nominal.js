/* Consulta nominal estruturada. O interpretador seleciona registros; o acervo fornece os números. */
// Bayes multinomial, treinado com exemplos curtos de intenção linguística.
// Uma classe só é aceita quando a pergunta oferece evidência lexical suficiente.
const nominalExamples={
  "Sim":["quem foi favoravel", "quais apoiaram a medida", "votos favoraveis", "quem deu apoio", "quem votou a favor", "quem votou sim"],
  "Não":["quem votou contra", "quais foram contrarios", "quem se opos", "quem rejeitou o texto", "votos contrarios", "quem votou nao"],
  "Abstenção":["quem se absteve", "quais se abstiveram", "votos de abstencao", "quem registrou abstencao"]
};
function learnVoteWords(samples){
  const vocabulary=new Set(), classes=[];
  for(const [label,examples] of Object.entries(samples)){
    const counts=new Map();
    const tokens=examples.join(" ").split(/\s+/);
    for(const word of tokens){vocabulary.add(word);counts.set(word,(counts.get(word)||0)+1);}
    classes.push({label,counts,total:tokens.length});
  }
  return text=>{
    const ignored=new Set(["quem","quais","foi","foram","o","a","de","se","votos","votou","texto","medida"]);
    const words=text.split(/[^a-z]+/).filter(w=>vocabulary.has(w)&&!ignored.has(w));
    if(!words.length)return "";
    const scores=classes.map(c=>({label:c.label,log:words.reduce((sum,w)=>sum+Math.log(((c.counts.get(w)||0)+1)/(c.total+vocabulary.size)),0)})).sort((a,b)=>b.log-a.log);
    return scores[0].log-scores[1].log>Math.log(1.5)?scores[0].label:"";
  };
}
const inferNominalPosition=learnVoteWords(nominalExamples);
function interpretNominalQuestion(raw, states) {
  const text=fold(raw).trim();
  const reference=[...text.matchAll(/\b(pec|plp|pl|mpv|pdl|req|rqs)\s*(?:n[ºo°.]?\s*)?(\d+)\s*(?:\/|de|-)\s*(\d{4})\b/g)];
  if(!reference.length || /\b(mais|menos|melhor|pior|ranking)\b/.test(text))return null;
  if(!inferNominalPosition(text) && !/\b(vot\w*|apoi\w*|favor\w*|contra\w*|abst\w*|rejeit\w*|posicion\w*)\b/.test(text))return null;
  if(reference.length!==1)return {error:"Consulte uma proposta por vez para identificar a deliberação."};
  const houseHints=[[/\b(deputad[oa]s?|camara)\b/,"camara"],[/\b(senad(or(es)?|ora(s)?|o))\b/,"senado"]].filter(([re])=>re.test(text));
  const namedStates=states.filter(s=>new RegExp("\\b"+fold(s.name)+"\\b").test(text));
  const longest=namedStates.filter(s=>!namedStates.some(other=>other!==s&&fold(other.name).includes(fold(s.name))));
  const ufs=states.filter(s=>longest.includes(s)||new RegExp("\\b"+s.uf+"\\b").test(raw));
  // Evita interpretar Rio Grande do Sul como toda a região Sul.
  const withoutStates=ufs.reduce((s,u)=>s.replace(fold(u.name),""),text);
  const regions=[...new Set(states.map(s=>s.region))].filter(r=>new RegExp("\\b"+fold(r)+"\\b").test(withoutStates));
  const positions=[
    [/\b(contra|contrari[oa]s?|rejeit\w*|nao)\b/,"Não"],
    [/\b(a favor|favorave\w*|sim|apoi\w*)\b/,"Sim"],
    [/\b(abste\w*|absti\w*)\b/,"Abstenção"]
  ].filter(([re])=>re.test(text));
  if(houseHints.length>1 || ufs.length>1 || regions.length>1 || positions.length>1 || /\bnao\s+(vot|apoi|rejeit)/.test(text)){
    return {error:"A pergunta combina recortes ou contém uma negação ambígua. Indique uma Casa, um território e, se quiser, uma posição."};
  }
  const stages=[["urgencia","urgência"],["parecer","parecer"],["emenda","emenda"],["retirada de pauta","retirada de pauta"]].filter(([word])=>text.includes(word));
  if(stages.length>1)return {error:"Escolha uma etapa por consulta."};
  const [,type,number,year]=reference[0];
  return {term:type.toUpperCase()+" "+number+"/"+year,exact:true,vote:positions[0]?.[1]||inferNominalPosition(text),
          house:houseHints[0]?.[1],uf:ufs[0]?.uf,region:regions[0],stage:stages[0]?.[0]};
}
