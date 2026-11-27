import unittest
from unittest.mock import patch
from collect_senate import load_member

class SenateCollectionTests(unittest.TestCase):
    def test_state_from_mandate_when_identity_omits_it(self):
        row={'IdentificacaoParlamentar':{'CodigoParlamentar':'6369','NomeParlamentar':'Nome de teste','SiglaPartidoParlamentar':'PSD'},'Mandato':{'UfParlamentar':'PI'}}
        with patch('collect_senate.read',return_value=[]):
            self.assertEqual(load_member(row)['uf'],'PI')

    def test_missing_state_is_not_invented(self):
        row={'IdentificacaoParlamentar':{'CodigoParlamentar':'1','NomeParlamentar':'Teste'}}
        with patch('collect_senate.read',return_value=[]):
            with self.assertRaises(ValueError):load_member(row)
