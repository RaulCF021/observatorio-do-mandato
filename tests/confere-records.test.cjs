const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const vm = require("node:vm");

const root = join(__dirname, "..");
const script = readFileSync(join(root, "confere-records.js"), "utf8");
function records(files) {
  const cache = new Map();
  return vm.runInNewContext(script + "\nConfereRecords", {archiveFile:async name => {
    if (files) return files[name];
    if (!cache.has(name)) cache.set(name, JSON.parse(readFileSync(join(root, "public-data", name + ".json"), "utf8")));
    return cache.get(name);
  }});
}

test("Câmara conserva o objeto e o vínculo nominal e usa referências inteiras", async () => {
  const api = records();
  const result = await api.search({house:"camara", person:"Celia Xakriaba", proposal:"PL5275/2023"});
  assert.ok(result.members.some(p => p.id === "206018"));
  assert.ok(result.decisions.some(d => d.id === "2400132-29"));
  const record = await api.get({house:"camara", member:"206018", decision:"2400132-29"});
  assert.equal(record.status, "recorded");
  assert.equal(record.vote, "Não");
  assert.match(record.description, /Retirada de Pauta/);
  assert.equal(record.voteSource, "https://dadosabertos.camara.leg.br/api/v2/votacoes/2400132-29/votos");
  const other = await api.search({house:"camara",person:"Celia",proposal:"PL 275/2023"});
  assert.ok(other.decisions.every(d => d.id !== record.id));
});

test("Senado mantém cada etapa da mesma PEC, inclusive registros não deliberativos", async () => {
  const api = records();
  const opts = {house:"senado",member:"5672"};
  const found = await api.search({house:"senado",person:"Alan Rick",proposal:"PEC 18/2025"});
  assert.ok(found.decisions.length >= 3);
  const [petition,text,other] = await Promise.all(["7109","7110","7111"].map(decision => api.get({...opts,decision})));
  assert.equal(petition.vote, "Não");
  assert.match(petition.description, /Requerimentos/);
  assert.equal(text.vote, "Sim");
  assert.match(text.description, /1º Turno/);
  assert.equal(other.status, "other");
  assert.equal(other.vote, "P-NRV");
  assert.match(text.source, /codigoSessao=594169/);
});

test("registro ausente, secreto ou conflitante não recebe posição", async () => {
  const member = {id:"8",name:"Nome Completo"};
  const base = {date:"2026-01-01",session:1,title:"PL 1/2026"};
  const api = records({senado:{members:[member],votes:[
    {...base,id:"1",secret:true,rolls:[["8","Nome Completo","SP","Sim"]]},
    {...base,id:"2",rolls:[]},
    {...base,id:"3",rolls:[["8","Nome Completo","SP","Sim"],["8","Nome Completo","SP","Não"]]}
  ]}});
  for (const [decision,expected] of [["1","secret"],["2","missing"],["3","conflict"]]) {
    const r = await api.get({house:"senado",member:"8",decision});
    assert.equal(r.status, expected);
    assert.equal(r.vote, "");
  }
  assert.equal(await api.get({house:"senado",member:"9000",decision:"2"}), null);
});
