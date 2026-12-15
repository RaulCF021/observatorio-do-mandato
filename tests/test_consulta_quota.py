import os
import tempfile
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
from unittest.mock import patch
from consulta_camara.publicacao import reserve, QuotaExceeded


class QuotaTests(unittest.TestCase):
    def test_existing_counter_and_boundaries(self):
        now = datetime(2026,12,15,0,38,12,tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as folder, patch('consulta_camara.publicacao.data_dir',return_value=Path(folder)), patch.dict(os.environ,CONSULTA_DAILY_LIMIT='22',CONSULTA_IP_HOURLY_LIMIT='20'):
            for _ in range(20):
                self.assertTrue(reserve('visitante',now=now))
            with self.assertRaises(QuotaExceeded) as caught:
                reserve('visitante',now=now)
            self.assertIn('14/12 às 22:00',str(caught.exception))
            self.assertEqual(caught.exception.retry_after,1308)
            os.environ['CONSULTA_IP_HOURLY_LIMIT']='40'
            self.assertTrue(reserve('visitante',now=now))
            self.assertTrue(reserve('outro',now=now))
            with self.assertRaises(QuotaExceeded) as caught:
                reserve('outro',now=now+timedelta(hours=1))
            self.assertIn('15/12 às 21:00',str(caught.exception))
            self.assertTrue(reserve('visitante',now=now+timedelta(days=1)))
