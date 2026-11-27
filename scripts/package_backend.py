"""Artefato explícito do backend; sem ambientes, chaves, sessões ou Git."""
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
output = ROOT / 'var' / 'observatorio-backend.tar.gz'
output.parent.mkdir(exist_ok=True)
files = [ROOT / name for name in ('server.py', 'consulta_api.py', 'requirements.txt', 'README.md', 'dm-sans-license.txt')]
for pattern in ('*.html', '*.js', '*.css', '*.svg', '*.woff2', 'public-data/*.json', 'consulta_camara/*.py', 'consulta_camara/*.json', 'consulta_camara/requirements.txt', 'deploy/observatorio.Dockerfile', 'deploy/compose.observatorio.yaml'):
    files.extend(ROOT.glob(pattern))
with tarfile.open(output, 'w:gz') as archive:
    for path in sorted(set(files)):
        archive.add(path, arcname=str(path.relative_to(ROOT)), recursive=False)
print(f'{len(set(files))} arquivos; {output.stat().st_size} bytes')
