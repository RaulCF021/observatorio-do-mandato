import json
import unittest
from datetime import date
from unittest.mock import patch

from consulta_camara import nucleo
from consulta_camara.camara import consult
from consulta_camara.contratos import ExecutionContext
from consulta_camara.votacoes_recentes import recent_votes


@patch('consulta_camara.filtros.parties',return_value={'pode','novo','pl','pt'})
@patch('consulta_camara.nucleo.brasilia_today',return_value=date(2026,12,14))
class IndividualTests(unittest.TestCase):
    def test_activity_day_month(self,*_):
        p=self.ask('erika hilton fez algo hoje?')
        self.assertEqual(p['deputado'],'Erika Hilton')
        self.assertEqual(p['data_inicio'],'2026-12-14')
        self.assertFalse(nucleo.validate({'plano':p})['esclarecimento'])
        with patch('consulta_camara.camara.bulk_directory',return_value=[dict(nome='Erika Hilton',uri='a/42')]), \
             patch('consulta_camara.frequencia.daily',return_value={'13/12/2026':'Presença'}), \
             patch('consulta_camara.camara.rows',return_value=[dict(dataApresentacao='2026-12-13',numero=1,ano=2026,ementa='Teste')]), \
             patch('consulta_camara.votos_individuais.member_votes',side_effect=OSError()):
            ev=consult(p)
            response=nucleo.format_result(dict(plano=p,evidencias=ev))['resposta']
            self.assertIn('sem registro',response)
            self.assertIn('fonte indisponível',response)
            self.assertNotIn('PL 1/2026',response)
        for reply in ('mes','mês','e no mês?'):
            month=self.ask(reply,p)
            self.assertEqual((month['ano'],month['mes'],month['data_inicio']),(2026,12,''))
            self.assertEqual(month['deputado'],p['deputado'])
            self.assertIn('despesas',month['temas'])
            self.assertFalse(nucleo.validate({'plano':month})['esclarecimento'])

    def test_old_session(self,*_):
        previous=ExecutionContext(deputado='Ana Silva',temas=['despesas'],data_inicio='2026-12-14',
            nao_suportado=['Para esses indicadores individuais tenho totais por mês ou ano. Qual período deseja consultar?']).model_dump()
        p=self.ask('mes',previous)
        self.assertEqual(p['temas'],['despesas'])
        self.assertFalse(nucleo.validate({'plano':p})['esclarecimento'])

    def ask(self, question, previous=None, *answers):
        with patch.object(nucleo,'model',side_effect=[(json.dumps(a),{}) for a in answers] or [(None,{})]):
            return nucleo.plan(dict(pergunta=question,contexto=previous,prompt=''))['plano']

    def test_semantic_activity(self,*_):
        p=self.ask('a ana deu as caras por lá hj?',{},dict(deputado='Ana Silva',panorama=True,periodo_relativo='hoje'))
        self.assertEqual(p['data_inicio'],'2026-12-14')
        month=self.ask('e se olhar o mês todinho?',p,dict(continua_contexto=True,panorama=True,periodo_relativo='mes_atual'))
        self.assertEqual(month['deputado'],'Ana Silva')
        self.assertEqual(month['mes'],12)
        self.assertFalse(month['data_inicio'])

    def test_writer_receives_filtered_period(self,*_):
        p=self.ask('Erika Hilton fez algo hoje?')
        ev={'projetos':dict(dados={'total_PLs_com_autoria_ou_coautoria':0},fonte='https://dadosabertos.camara.leg.br/api/v2/proposicoes?ano=2026')}
        with patch.object(nucleo,'model',return_value=('Sem PLs no dia.',{})) as writer:
            result=nucleo.explain(dict(plano=p,evidencias=ev,pergunta='Fez algo?',prompt=''))
        facts=writer.call_args.args[1]['evidencias']['projetos']
        self.assertEqual(facts['periodo_exato'],'2026-12-14')
        self.assertNotIn('fonte',facts)
        self.assertEqual(result['evidencias'],ev)

    def test_daily(self,*_):
        p=self.ask('os deputados votaram em algum projeto hoje?')
        with patch('consulta_camara.votacoes_recentes.fetch',return_value={'dados':[]}) as fetch:
            for q in ('', 'erika foi relatora de algum hoje?'):
                if q:
                    p=self.ask(q,p)
                ev=recent_votes(p)
                self.assertIn('dataInicio=2026-12-14&dataFim=2026-12-14',fetch.call_args.args[0])
                text=nucleo.format_result(dict(plano=p,evidencias={'votacoes':ev}))['resposta']
                self.assertIn('Não encontrei votações',text)
                self.assertNotIn('primeira',text)
        self.assertIn('relatoria',text)

    def test_objects(self,*_):
        p=self.ask('Quais projetos foram votados hoje?')
        rows=[dict(id='1',data='2026-11-18',proposicaoObjeto='PL 1/2026'),
              dict(id='2',data='2026-12-14',proposicaoObjeto='REQ 1/2026'),
              dict(id='3',data='2026-12-14',proposicaoObjeto='PL 1/2026',descricao='Aprovada a Redação Final')]
        pages=[dict(dados=rows,links=[dict(rel='next',href='https://dadosabertos.camara.leg.br/api/v2/votacoes?pagina=2')]),
               dict(dados=[dict(id='4',data='2026-12-14',proposicaoObjeto='PL 2/2026',descricao='Aprovado o projeto, relatora, Dep. Ana Silva (PT/SP).')])]
        p=self.ask('Ana Silva foi relatora de algum hoje?',p)
        with patch('consulta_camara.votacoes_recentes.fetch',side_effect=pages):
            self.assertEqual([r['id'] for r in recent_votes(p)['dados']['recentes']],['4'])

    def test_review_and_context(self,*_):
        p=self.ask('Pode mostrar para mim as faltas de Ana Silva?',{},dict(nao_suportado=['erro']),dict(temas=['frequencia'],deputado='Ana Silva'))
        self.assertFalse(nucleo.validate({'plano':p})['esclarecimento'])
        self.assertEqual(p['ano'],2026)
        for question,topic in [('E as despesas dela?', 'despesas'),('Quantos PLs ela apresentou?', 'projetos')]:
            p=self.ask(question,p,dict(temas=[topic],continua_contexto=True))
            self.assertEqual(p['deputado'],'Ana Silva')
            self.assertEqual(p['ano'],2026)
            self.assertFalse(nucleo.validate({'plano':p})['esclarecimento'])
        p=self.ask('Em quais comissões ela atua?',p,dict(temas=['dados_legislativos'],recurso='deputado_orgaos',continua_contexto=True))
        self.assertEqual(p['deputado'],'Ana Silva')

        self.assertTrue(p['somente_comissoes'])
        from consulta_camara.dados_legislativos import consult as query
        rows=[{'nomeOrgao':'Bancada Exemplo','idOrgao':1},{'nomeOrgao':'Comissão Exemplo','idOrgao':2}]
        with patch('consulta_camara.dados_legislativos.resolve',return_value=({'id':42},None)),patch('consulta_camara.dados_legislativos.collection',return_value=(rows,[],True,'')):
            self.assertEqual(query(p)['dados']['total_encontrado'],1)

    def test_nominal(self,*_):
        plan=self.ask('Como Ana Silva votou em 2025?',{},dict(temas=['votacoes'],operacao='recentes',deputado='Ana Silva'))
        people=[dict(nome='Ana Silva',uri='a/42'),dict(nome='Ana Silva Santos',uri='a/51')]
        votes='idVotacao;deputado_id;voto\n1;42;Sim\n1;51;Não\n2;42;Não\n'
        decisions='id;data;siglaOrgao;descricao;uri;dataHoraRegistro\n1;2025-03-02;PLEN;PL;a;10\n2;2024-12-30;PLEN;PL;b;11\n'
        with patch('consulta_camara.camara.bulk_directory',return_value=people),patch('consulta_camara.votos_individuais.download',side_effect=[votes,decisions]):
            items=consult(plan)['votacoes']['dados']['recentes']
            self.assertEqual([row['proposta'] for row in items],['Voto: Sim'])

    def test_unsupported(self,*_):
        p=self.ask('Qual a religião de Ana Silva?',{},dict(deputado='Ana Silva',temas=['frequencia']))
        self.assertIn('religiao',nucleo.validate({'plano':p})['esclarecimento'])
