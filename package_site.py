"""Prepara somente os arquivos que um visitante do Observatório pode baixar."""
import json
import os
from urllib.parse import urlparse
import shutil
from datetime import datetime
from pathlib import Path
from html import escape

api_origin = os.getenv('OBS_PUBLIC_API_ORIGIN', '').rstrip('/')
parsed_origin = urlparse(api_origin)
if not api_origin or parsed_origin.scheme != 'https' or not parsed_origin.hostname or parsed_origin.path or parsed_origin.query or parsed_origin.fragment or parsed_origin.username:
    raise SystemExit('Defina OBS_PUBLIC_API_ORIGIN como origem HTTPS do backend do Observatório antes de publicar o chat.')

ROOT = Path(__file__).resolve().parent
BUILD = ROOT / "site-publico" / "dist"
DEST = BUILD / "client"
DEST.mkdir(parents=True, exist_ok=True)
# Os coletores ficam na fonte privada de trabalho do Site, fora de dist.
jobs = BUILD.parent / "jobs"
jobs.mkdir(exist_ok=True)
for job in ("refresh_data.py","collect.py","collect_legislative.py","collect_senate.py","collect_atlas.py","collect_history.py","collect_today.py","verify_release.py"):
    shutil.copy2(ROOT / job, jobs / job)
shutil.copy2(ROOT / "ATUALIZACAO.md",BUILD.parent / "ATUALIZACAO.md")
data = json.loads((ROOT / "public-data/mandatos.json").read_text(encoding="utf8"))
assets = ["public-address.js","consulta.js","confere-records.js","confere.js","live.js","atlas.js","today.js","timeline.js","evidence.js","nominal.js","afinidade.js","dashboard.js","senate.js","archive.js","style.css","dm-sans-latin.woff2","dm-sans-license.txt","congresso.svg"]
for asset in assets:
    shutil.copy2(ROOT / asset, DEST / asset)
html = (ROOT / "index.html").read_text(encoding="utf-8-sig")
html = html.replace('<head>', '<head><script src="/public-address.js"></script><meta name="observatorio-api" content="'+escape(api_origin, quote=True)+'">')
html = html.replace('<html lang="pt-BR">','<html lang="pt-BR" data-transport="archive">')
html = html.replace("Câmara · Dados oficiais",f"Câmara · Coleta de {data['collected'][8:10]}/{data['collected'][5:7]}/{data['year']}")
html = html.replace('href="/docs"','href="https://dadosabertos.camara.leg.br/swagger/api.html"')
(DEST / "index.html").write_text(html,encoding="utf8")
out = DEST / "public-data"
out.mkdir(exist_ok=True)
def validated_at(folder):
    return datetime.fromisoformat(json.loads((folder/"atualizacao.json").read_text(encoding="utf8"))["validated"])

if (out/"atualizacao.json").exists() and validated_at(out)>validated_at(ROOT/"public-data"):
    print("Interface preparada. Mantido o acervo validado mais recente do checkout de publicação.")
    raise SystemExit(0)

expected = {"hoje.json","atualizacao.json","mandatos.json","senado.json","atlas.json","orientacao-atlas.json"} | {"ceap-"+str(m["id"])+".json" for m in data["members"] if m["expense"] is not None}
for pattern in ("andamentos-*.json","acervo.json","autorias.json","decisoes.json","props-*.json","votos-*.json"):
    expected.update(p.name for p in (ROOT / "public-data").glob(pattern))
assert "acervo.json" in expected and "decisoes.json" in expected
for name in expected:
    shutil.copy2(ROOT / "public-data" / name, out / name)
for old in out.glob("ceap-*.json"):
    if old.name not in expected:
        old.unlink()


print(f"{len(expected)} arquivos do lote incluídos.")

