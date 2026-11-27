"""Copia o motor de um checkout conhecido, com imports relativos e proveniência."""
import ast
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]).resolve()
target = root / 'consulta_camara'
target.mkdir(exist_ok=True)
modules = {p.stem: p for p in source.glob('*.py')}
pending = ['agente', 'ferramentas', 'contratos', 'operacao', 'retencao', 'publicacao', 'modelos', 'atualizar_fontes']
selected = set()
while pending:
    name = pending.pop()
    if name in selected:
        continue
    selected.add(name)
    for node in ast.walk(ast.parse(modules[name].read_text(encoding='utf-8-sig'))):
        names = [node.module] if isinstance(node, ast.ImportFrom) else [a.name for a in node.names] if isinstance(node, ast.Import) else []
        pending.extend(n for n in names if n in modules and n not in selected)
hashes = {}
for name in sorted(selected):
    path = modules[name]
    text = path.read_text(encoding='utf-8-sig')
    hashes[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
    for module in selected:
        text = re.sub(r'\bfrom '+module+r' import ', 'from .'+module+' import ', text)
        text = re.sub(r'(?m)^(\s*)import '+module+r'\s*$', r'\1from . import '+module, text)
    (target / path.name).write_text(text, encoding='utf8')
(target / '__init__.py').write_text('"""Motor incorporado do Consulta Câmara; veja UPSTREAM.json."""\n', encoding='utf8')
shutil.copy2(source / 'requirements.txt', target / 'requirements.txt')
manifest = {'repository': 'https://github.com/RaulCF021/consulta-camara-ia', 'commit': subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'], text=True).strip(), 'adaptation': 'Imports internos convertidos em relativos. Configuração e HTTP pertencem ao adaptador consulta_api.py.', 'original_sha256': hashes}
(target / 'UPSTREAM.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+'\n', encoding='utf8')
print(f'{len(selected)} módulos copiados; origem {manifest["commit"]}')
