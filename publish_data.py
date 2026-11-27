"""Publica edições completas e imutáveis; current.json é o único ponteiro mutável."""
import json
import os
import re
import shutil
from datetime import datetime, timezone, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from refresh_data import refresh

RELEASE_ID = re.compile(r'^\d{8}T\d{12}Z$')

def utcnow():
    return datetime.now(timezone.utc)

def atomic_json(path, value):
    temporary = path.with_suffix('.tmp')
    with temporary.open('w', encoding='utf8') as handle:
        json.dump(value, handle, ensure_ascii=False)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temporary, path)

def edition(root, release):
    if not RELEASE_ID.fullmatch(release):
        raise ValueError('Identificador de edição inválido.')
    path = root / 'releases' / release
    if path.is_symlink() or path.resolve().parent != (root / 'releases').resolve():
        raise ValueError('Edição fora do diretório permitido.')
    return path

def bootstrap(root, seed):
    root.mkdir(parents=True, exist_ok=True)
    (root / 'releases').mkdir(exist_ok=True)
    if (root / 'current.json').exists():
        return
    updated = json.loads((seed / 'atualizacao.json').read_text(encoding='utf8'))
    release = datetime.fromisoformat(updated['validated']).strftime('%Y%m%dT%H%M%S%fZ')
    destination = edition(root, release)
    if not destination.exists():
        shutil.copytree(seed, destination)
    atomic_json(root / 'current.json', {'release':release, 'updated':updated})

def publish(root):
    root = Path(root).resolve()
    previous = json.loads((root / 'current.json').read_text(encoding='utf8'))
    source = edition(root, previous['release'])
    with TemporaryDirectory(prefix='.work-', dir=root) as temporary:
        staged = Path(temporary) / 'public-data'
        shutil.copytree(source, staged)
        refresh(staged)
        updated = json.loads((staged / 'atualizacao.json').read_text(encoding='utf8'))
        release = utcnow().strftime('%Y%m%dT%H%M%S%fZ')
        destination = edition(root, release)
        staged.rename(destination)
        manifest = {'release':release, 'updated':updated}
        atomic_json(root / 'current.json', manifest)
    return manifest

def prune(root):
    current = json.loads((root / 'current.json').read_text(encoding='utf8'))['release']
    candidates = sorted((p for p in (root/'releases').iterdir() if RELEASE_ID.fullmatch(p.name) and p.is_dir() and not p.is_symlink()), reverse=True)
    cutoff = (utcnow() - timedelta(days=2)).timestamp()
    for path in candidates[3:]:
        if path.name != current and path.stat().st_mtime < cutoff:
            shutil.rmtree(edition(root, path.name))
