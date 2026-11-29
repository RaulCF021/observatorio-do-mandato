function todayInCongress(data, now=new Date()){
  const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(now);
  const dated=s=>s.split("-").reverse().join("/");
  const heading='<div class="dailyCover"><div class="dailyTitle"><time datetime="'+date+'">'+dated(date)+'</time><h1>Hoje no Congresso</h1></div><img src="congresso.svg" alt="" width="530" height="330"></div>';
  if(!data)return '<section class="panel daily">'+heading+'<p>Não foi possível carregar o boletim.</p></section>';
  function eventRow(r,isMotion){
    const [when,title,org,stage,note,url]=r;
    const text=note||stage||"Consultar registro";
    return '<li><a href="'+escapeHTML(url)+'">'+escapeHTML(title)+' ↗</a> <small>'+escapeHTML(org||"")+'</small>'+
      '<p>'+escapeHTML(isMotion&&note?stage+": ":"")+escapeHTML(text)+'</p></li>';
  }
  function house(label,group){
    const motions=group.motions, votes=group.votes;
    const count=(n,one,many)=>n+" "+(n===1?one:many);
    const list=(rows,isMotion)=>rows.length?'<details><summary>'+count(rows.length,isMotion?"matéria com andamento":"deliberação",isMotion?"matérias com andamento":"deliberações")+'</summary><ul>'+rows.map(r=>eventRow(r,isMotion)).join("")+'</ul></details>':
      '<p class="source">'+(isMotion?"Sem andamentos":"Sem deliberações")+' no acervo do dia.</p>';
    const example=votes[0]||motions[0];
    return '<article><h3>'+label+'</h3>'+(example?'<p class="dayPreview"><a href="'+escapeHTML(example[5])+'">'+escapeHTML(example[1])+'</a> · '+escapeHTML(example[4]||example[3]||"Registro legislativo")+'</p>':'')+list(motions,true)+list(votes,false)+'</article>';
  }
  const body='<div class="dailyHouses">'+house("Câmara dos Deputados",data.camara)+house("Senado Federal",data.senado)+'</div>';
  return '<section class="panel daily">'+heading+(date===data.day?body:'<p>A edição disponível ainda não cobre este dia.</p><details><summary>Ver boletim de '+dated(data.day)+'</summary>'+body+'</details>')+
    '<small>Data dos atos em Brasília. Cada matéria aparece uma vez por Casa, com seu último andamento do dia no acervo.</small></section>';
}
