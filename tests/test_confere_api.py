import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from server import app


class ConfereTests(unittest.TestCase):
    def test_model_extracts_only_search_fields(self):
        record = '{"nome":"Pessoa","proposta":"PL 1/2026","voto":"Sim","casa":"senado"}'
        response = {'choices': [{'finish_reason': 'stop', 'message': {'content': record}}]}
        with TestClient(app) as client, patch('consulta_api.configured_key', return_value='test'), patch('consulta_api.reserve', return_value=True), patch('consulta_api.model_request', return_value=response) as provider:
            result = client.post('/api/confere/interpretar', json={'frase': 'A senadora Pessoa votou a favor do PL 1/2026.'})
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json()['casa'], 'senado')
            self.assertEqual(result.headers['cache-control'], 'no-store')
            self.assertFalse(provider.call_args.args[1]['store'])
            self.assertTrue(provider.call_args.args[1]['response_format']['json_schema']['strict'])

    def test_quota_and_input_limits_precede_inference(self):
        with TestClient(app) as client, patch('consulta_api.configured_key', return_value='test'), patch('consulta_api.reserve', return_value=False), patch('consulta_api.model_request') as provider:
            for payload, status in [({'frase': 'a' * 1201}, 422), ({'frase': ' '}, 422), ({'frase': 'a' * 8200}, 413), ({'frase': 'consulta'}, 429)]:
                self.assertEqual(client.post('/api/confere/interpretar', json=payload).status_code, status)
            provider.assert_not_called()

    def test_invalid_model_output_is_never_returned_as_evidence(self):
        bad = {'choices': [{'finish_reason': 'stop', 'message': {'content': '{"veredito":"sim"}'}}]}
        with TestClient(app) as client, patch('consulta_api.configured_key', return_value='test'), patch('consulta_api.reserve', return_value=True), patch('consulta_api.model_request', return_value=bad):
            self.assertEqual(client.post('/api/confere/interpretar', json={'frase': 'Votou contra?'}).status_code, 503)
