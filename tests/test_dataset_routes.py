import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from server import app

class DatasetRoutesTests(unittest.TestCase):
    def test_manifest_uncached_and_release_immutable(self):
        with tempfile.TemporaryDirectory() as temporary, patch('server.DATASETS_ROOT',Path(temporary)):
            root=Path(temporary)
            release='20261119T180000000000Z'
            folder=root/'releases'/release
            folder.mkdir(parents=True)
            (root/'current.json').write_text(json.dumps({'release':release}))
            (folder/'mandatos.json').write_text('{"members":[]}')
            client=TestClient(app)
            manifest=client.get('/datasets/current.json')
            self.assertEqual(manifest.status_code,200)
            self.assertEqual(manifest.headers['cache-control'],'no-store')
            data=client.get('/datasets/releases/'+release+'/mandatos.json')
            self.assertEqual(data.json(),{'members':[]})
            self.assertIn('immutable',data.headers['cache-control'])
            self.assertEqual(client.get('/datasets/.collector.lock').status_code,404)
            self.assertEqual(client.get('/datasets/releases/arbitrary/mandatos.json').status_code,404)
