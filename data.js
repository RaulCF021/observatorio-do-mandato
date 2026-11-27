// Todos os registros são fictícios. Datas em março de 2026.
const sessions = [2,3,4,5,9,10,11,12,16,17,18,19];
const members = [
  {id:"a",name:"Mandato A",uf:"CE",party:"P1",attendance:"------FPPFJF"},
  {id:"b",name:"Mandato B",uf:"SP",party:"P2",attendance:"FPFPPFJPPFPP"},
  {id:"c",name:"Mandato C",uf:"CE",party:"P2",attendance:"PPJPPPFPPPPP"},
  {id:"d",name:"Mandato D",uf:"BA",party:"P1",attendance:"PPPPPPPPPPPP"}
];
const proposals = [
  {id:"bibliotecas",code:"PL Demo 01",theme:"Educação",title:"Bibliotecas de bairro",change:"Propõe financiar bibliotecas comunitárias em municípios que apresentem um plano de atendimento.",day:3,author:"d",co:["c"],rapporteur:"b",reportDay:10,status:"Aguarda votação do texto"},
  {id:"iluminacao",code:"PL Demo 02",theme:"Infraestrutura",title:"Iluminação das vias públicas",change:"Propõe que municípios publiquem o prazo previsto para reparar pontos de iluminação em vias públicas.",day:5,author:"c",co:[],rapporteur:"d",reportDay:12,status:"Texto rejeitado na Câmara"},
  {id:"escolas",code:"PL Demo 03",theme:"Educação",title:"Rotas escolares acessíveis",change:"Propõe incluir rotas de acesso para estudantes com mobilidade reduzida nos planos de transporte escolar.",day:17,author:"d",co:["c"],rapporteur:null,status:"Aguarda relatoria"}
];
const decisions = [
  {id:"urgencia",proposal:"bibliotecas",day:12,kind:"Regime de urgência",question:"A proposta deve tramitar com urgência?",effect:"O sim apoia acelerar a tramitação. O conteúdo do projeto ainda depende de outra decisão.",votes:{a:"Sim",b:"Não",c:"Sim",d:"Sim"}},
  {id:"texto",proposal:"iluminacao",day:16,kind:"Texto principal",question:"O texto sobre prazos de reparo deve ser aprovado?",effect:"O sim apoia a aprovação do texto pela Câmara nesta etapa. A proposta ainda depende das etapas seguintes para virar lei.",votes:{a:"Não",b:"Não",c:"Abstenção",d:"Sim"}}
];

const expenses = [
  {member:"b",day:5,category:"Transporte",value:830},{member:"d",day:10,category:"Escritório",value:420},
  {member:"a",day:16,category:"Transporte",value:240},{member:"c",day:17,category:"Comunicação",value:620},
  {member:"b",day:19,category:"Escritório",value:350}
];
