const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { test } = require("node:test");

const root = join(__dirname,"..");
const context = vm.createContext({ fold: value => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase() });
vm.runInContext(readFileSync(join(root,"atlas.js"),"utf8"),context);

test("uma divisão requer Sim e Não da mesma UF", () => {
  const split = {id:"64-1"};
  const noSplit = {id:"64-2"};
  const chunks = new Map([[0,{
    "64-1":[[1,"A","P","CE","Sim"],[2,"B","Q","CE","Não"],[3,"C","Q","CE","Abstenção"],[4,"D","P","SP","Não"]],
    "64-2":[[1,"A","P","CE","Sim"],[2,"B","Q","BA","Não"]]
  }]]);
  const result = context.bancadaSplit([split,noSplit],chunks,"CE");
  assert.equal(result.length,1);
  assert.equal(result[0].id,split.id);
  assert.equal(result[0].sim,1);
  assert.equal(result[0].nao,1);
  assert.equal(result[0].outras,1);
  assert.throws(()=>context.bancadaSplit([{id:"64-3"}],chunks,"CE"),/sem o arquivo/);
});

test("os votos do Ceará no acervo reproduzem o total de uma deliberação conhecida", () => {
  const read = name => JSON.parse(readFileSync(join(root,"public-data",name+".json"),"utf8"));
  const votes = read("atlas").choices.filter(vote=>vote.id==="2469569-38");
  const key = 2469569 % 64;
  const records = read("votos-"+key);
  const result = context.bancadaSplit(votes,new Map([[key,records]]),"CE");
  const ce = records["2469569-38"].filter(record=>record[3]==="CE");
  assert.equal(votes.length,1);
  assert.equal(result.length,1);
  assert.equal(result[0].sim,ce.filter(record=>record[4]==="Sim").length);
  assert.equal(result[0].nao,ce.filter(record=>record[4]==="Não").length);
  assert.equal(result[0].sim,10);
  assert.equal(result[0].nao,1);
});
