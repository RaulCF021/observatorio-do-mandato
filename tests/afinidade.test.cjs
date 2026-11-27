const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {test} = require("node:test");
const vm = require("node:vm");

const fold = text => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const context = vm.createContext({fold});
vm.runInContext(readFileSync(join(__dirname,"..","afinidade.js"),"utf8"), context);
const ballot = (id,position) => [id,"Nome","Partido","CE",position];

test("a amostra exclui votos ausentes, não binários e inconsistentes",()=>{
  const records = {
    "8-1":[ballot(1,"Sim"),ballot(2,"Sim"),ballot(2,"Sim")],
    "8-2":[ballot(1,"Sim"),ballot(2,"Não")],
    "8-3":[ballot(1,"Abstenção"),ballot(2,"Sim")],
    "8-4":[ballot(1,"Não")],
    "8-5":[ballot(1,"Não"),ballot(2,"Sim"),ballot(2,"Não")],
    "8-6":[ballot(1,"Não"),ballot(2,"Não"),ballot(2,"Abstenção")]
  };
  const peers = context.votingAffinity(Object.keys(records).map(id=>({id})),new Map([[8,records]]),1);
  assert.equal(peers.size,1);
  assert.equal(peers.get("2").same,1);
  assert.equal(peers.get("2").comparisons.length,2);
  assert.equal(peers.get("2").comparisons[1].position,"nao");
  assert.equal(vm.runInContext("affinityPercent(1,2)",context),"50%");
});

test("arquivos ausentes interrompem o cálculo do recorte",()=>{
  assert.throws(()=>context.votingAffinity([{id:"8-1"}],new Map(),1),/indisponível/);
});
