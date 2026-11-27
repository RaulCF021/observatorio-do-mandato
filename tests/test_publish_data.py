import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from publish_data import publish


class PublishTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        old = self.root / 'releases' / '20261105T000000000000Z'
        old.mkdir(parents=True)
        (old / 'mandatos.json').write_text('{}')
        (old / 'atualizacao.json').write_text(json.dumps({'camara':'old','senado':'old','validated':'old'}))
        (self.root / 'current.json').write_text(json.dumps({'release':old.name,'updated':{'camara':'old','senado':'old','validated':'old'}}))
        self.original = (self.root / 'current.json').read_bytes()

    def test_failure_keeps_previous_manifest_and_data(self):
        with patch('publish_data.refresh', side_effect=RuntimeError('source unavailable')):
            with self.assertRaises(RuntimeError): publish(self.root)
        self.assertEqual((self.root / 'current.json').read_bytes(), self.original)
        self.assertTrue((self.root / 'releases' / '20261105T000000000000Z' / 'mandatos.json').is_file())
        self.assertFalse(list(self.root.glob('.work-*')))

    def test_complete_snapshot_is_published_then_manifest_changes(self):
        def collect(folder):
            self.assertEqual((self.root / 'current.json').read_bytes(), self.original)
            (folder / 'mandatos.json').write_text('{"new":true}')
            (folder / 'atualizacao.json').write_text(json.dumps({'camara':'new','senado':'new','validated':'new'}))
        with patch('publish_data.refresh', side_effect=collect): manifest = publish(self.root)
        self.assertEqual(json.loads((self.root / 'current.json').read_text()), manifest)
        self.assertTrue(json.loads((self.root/'releases'/manifest['release']/'mandatos.json').read_text())['new'])
        self.assertEqual(manifest['updated']['camara'], 'new')
