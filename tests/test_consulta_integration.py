import os
import tempfile
import unittest
from unittest.mock import AsyncMock

os.environ['OBS_CONSULTA_DATA_DIR'] = tempfile.mkdtemp(prefix='observatorio-test-')
os.environ['OBS_CONSULTA_REQUIRE_AI'] = '0'

from fastapi.testclient import TestClient
from server import app


class IntegrationTests(unittest.TestCase):
    def test_chat_and_continuation_use_own_route(self):
        with TestClient(app) as client:
            agent = app.state.consulta_agent
            agent.chat = AsyncMock(return_value={'resposta': 'Resposta de teste', 'session_id': 'test_session_123456'})
            first = client.post('/api/consulta/chat', json={'pergunta': 'Deputados do Ceará', 'session_id': 'test_session_123456'})
            self.assertEqual(first.status_code, 200)
            second = client.post('/api/consulta/chat', json={'pergunta': 'E do PT?', 'session_id': 'test_session_123456'})
            self.assertEqual(second.status_code, 200)
            self.assertEqual(agent.chat.call_args.args[0].session_id, 'test_session_123456')
            self.assertEqual(agent.chat.call_args.args[0].pergunta, 'E do PT?')
            self.assertEqual(client.get('/api/consulta/ops/runs').status_code, 404)

    def test_invalid_request_is_rejected(self):
        with TestClient(app) as client:
            self.assertEqual(client.post('/api/consulta/chat', json={'pergunta': ' '}).status_code, 422)

    def test_body_limit_and_private_response(self):
        with TestClient(app) as client:
            result = client.post('/api/consulta/chat', content='x' * 20001)
            self.assertEqual(result.status_code, 413)
            self.assertEqual(result.headers['cache-control'], 'no-store')

    def test_real_graph_retains_context_and_new_session_is_isolated(self):
        from unittest.mock import patch
        from uuid import uuid4
        from consulta_camara.contratos import ExecutionContext
        contexts = []

        def plan(data):
            contexts.append(data['contexto'])
            previous = data['contexto']
            value = ExecutionContext(temas=['dados_legislativos'], uf=previous.get('uf') or 'CE', partido='PT' if 'PT' in data['pergunta'] else '').model_dump()
            return {'plano': value, 'interpretacao': {'usado': 'fixture'}}

        def result(data):
            return {'resposta': 'Resposta simulada para validar contexto', 'contexto': data['plano'], 'evidencias': data['evidencias'], 'execucao': {}}

        with TestClient(app) as client, patch('consulta_camara.nucleo.plan', side_effect=plan), patch('consulta_camara.nucleo.validate', return_value={'esclarecimento': ''}), patch('consulta_camara.nucleo.format_result', side_effect=result), patch('consulta_camara.ferramentas.CamaraTools.call', new=AsyncMock(return_value={'dados': {'tipo_resultado': 'catalogo'}})):
            session = uuid4().hex
            first = client.post('/api/consulta/chat', json={'pergunta': 'Deputados do Ceará', 'session_id': session, 'request_id': uuid4().hex})
            self.assertEqual(first.status_code, 200)
            followup = {'pergunta': 'E do PT?', 'session_id': session, 'request_id': uuid4().hex}
            second = client.post('/api/consulta/chat', json=followup)
            self.assertEqual(second.status_code, 200)
            self.assertEqual(second.json()['contexto']['uf'], 'CE')
            self.assertEqual(second.json()['contexto']['partido'], 'PT')
            self.assertEqual(contexts[1]['uf'], 'CE')
            repeat = client.post('/api/consulta/chat', json=followup)
            self.assertEqual(repeat.json(), second.json())
            self.assertEqual(len(contexts), 2)
            third = client.post('/api/consulta/chat', json={'pergunta': 'Deputados', 'session_id': uuid4().hex})
            self.assertEqual(third.status_code, 200)
            self.assertEqual(contexts[2], {})

    def test_missing_model_does_not_claim_success(self):
        from unittest.mock import patch
        with TestClient(app) as client, patch.dict(os.environ, {'OBS_CONSULTA_REQUIRE_AI': '1'}), patch('consulta_api.configured_key', return_value=''):
            self.assertEqual(client.post('/api/consulta/chat', json={'pergunta': 'Quem são os deputados?'}).status_code, 503)


if __name__ == '__main__':
    unittest.main()
