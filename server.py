"""API de consulta do ObservatÃ³rio. Execute com uvicorn server:app."""
import json
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import FastAPI, HTTPException, Path as Param, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from consulta_api import router as consulta_router, confere_router, lifespan

ROOT = Path(__file__).resolve().parent
BASE = "https://dadosabertos.camara.leg.br/api/v2/"
app = FastAPI(title="ObservatÃ³rio Â· Congresso", version="0.2", lifespan=lifespan)
app.include_router(consulta_router)
app.include_router(confere_router)
DATASETS_ROOT = Path(os.getenv('OBS_DATASETS_DIR', str(ROOT / 'var' / 'datasets')))
origins = [s.strip() for s in os.getenv('OBS_ALLOWED_ORIGINS', '').split(',') if s.strip()]
if origins:
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=['GET', 'POST'], allow_headers=['Content-Type'])


@app.middleware('http')
async def private_chat_responses(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith(('/api/consulta', '/api/confere')):
        response.headers['Cache-Control'] = 'no-store'
        response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


@app.get('/datasets/{name}', include_in_schema=False)
def dataset_manifest(name: str):
    if name not in {'current.json', 'status.json'}:
        raise HTTPException(404)
    path = DATASETS_ROOT / name
    if not path.is_file():
        raise HTTPException(503, 'A edição de dados ainda não está disponível.')
    return FileResponse(path, media_type='application/json', headers={'Cache-Control':'no-store'})


@app.get('/datasets/releases/{release}/{name}', include_in_schema=False)
def dataset_edition(release: str, name: str):
    if not re.fullmatch(r'\d{8}T\d{12}Z',release) or not re.fullmatch(r'[a-z0-9-]+\.json',name):
        raise HTTPException(404)
    path = DATASETS_ROOT / 'releases' / release / name
    if not path.is_file():
        raise HTTPException(404, 'Arquivo da edição indisponível. Recarregue a página para consultar a edição atual.')
    return FileResponse(path, media_type='application/json', headers={'Cache-Control':'public, max-age=86400, immutable'})


@lru_cache(maxsize=256)
def download(url: str, window: int):
    request = Request(url, headers={"Accept": "application/json", "User-Agent": "Observatorio/0.1"})
    try:
        with urlopen(request, timeout=18) as response:
            payload = json.load(response)
    except HTTPError as exc:
        code = exc.code if exc.code in {400, 404, 429} else 502
        raise HTTPException(code, "A CÃ¢mara nÃ£o conseguiu atender Ã  consulta.") from exc
    except (TimeoutError, URLError, ValueError, OSError) as exc:
        raise HTTPException(502, "Falha ao consultar a CÃ¢mara. Tente novamente.") from exc
    return {"dados": payload["dados"], "fonte": url,
            "consultadoEm": datetime.now(timezone.utc).isoformat(),
            "temProxima": any(link["rel"] == "next" for link in payload.get("links", []))}


def fetch(path, **params):
    query = urlencode({k: v for k, v in params.items() if v is not None and v != ""})
    return download(BASE + path + ("?" + query if query else ""), int(time.time() // 300))


def interval(start, end):
    if start and end and start > end:
        raise HTTPException(422, "A data inicial deve anteceder a final.")


@app.get("/api/deputados")
def deputados(nome: str = "", uf: str = "", partido: str = "", pagina: int = Query(1, ge=1)):
    return fetch("deputados", nome=nome, siglaUf=uf.upper(), siglaPartido=partido.upper(),
                 pagina=pagina, itens=20, ordenarPor="nome", ordem="ASC")


@app.get("/api/deputados/{id}")
def deputado(id: int = Param(gt=0)):
    return fetch(f"deputados/{id}")


@app.get("/api/deputados/{id}/despesas")
def despesas(id: int = Param(gt=0), ano: int = Query(ge=2008, le=2100),
             mes: int | None = Query(None, ge=1, le=12), pagina: int = Query(1, ge=1)):
    return fetch(f"deputados/{id}/despesas", ano=ano, mes=mes, pagina=pagina, itens=20)


@app.get("/api/propostas")
def propostas(assunto: str = "", tipo: str = "", numero: int | None = Query(None, gt=0),
              ano: int | None = Query(None, ge=1800, le=2100), autor: int | None = Query(None, gt=0),
              inicio: date | None = None, fim: date | None = None, pagina: int = Query(1, ge=1)):
    interval(inicio, fim)
    return fetch("proposicoes", keywords=assunto, siglaTipo=tipo.upper(), numero=numero, ano=ano,
                 idDeputadoAutor=autor, dataApresentacaoInicio=inicio, dataApresentacaoFim=fim,
                 pagina=pagina, itens=20, ordenarPor="id", ordem="DESC")


@app.get("/api/propostas/{id}")
def proposta(id: int = Param(gt=0)):
    return fetch(f"proposicoes/{id}")


@app.get("/api/propostas/{id}/votacoes")
def deliberacoes(id: int = Param(gt=0)):
    return fetch(f"proposicoes/{id}/votacoes")


@app.get("/api/votacoes")
def votacoes(inicio: date | None = None, fim: date | None = None, pagina: int = Query(1, ge=1)):
    interval(inicio, fim)
    if fim == date.max:
        raise HTTPException(422, "Data final fora do intervalo suportado.")
    # A listagem de votaÃ§Ãµes usa limite superior exclusivo.
    return fetch("votacoes", dataInicio=inicio, dataFim=fim + timedelta(days=1) if fim else None, pagina=pagina, itens=20,
                 ordenarPor="dataHoraRegistro", ordem="DESC")


@app.get("/api/votacoes/{id}")
def votacao(id: str = Param(pattern=r"^\d+-\d+$")):
    return fetch(f"votacoes/{id}")


@app.get("/api/votacoes/{id}/votos")
def votos(id: str = Param(pattern=r"^\d+-\d+$")):
    return fetch(f"votacoes/{id}/votos")


app.mount("/public-data", StaticFiles(directory=ROOT / "public-data"), name="coleta")

@app.get("/", include_in_schema=False)
def home():
    return FileResponse(ROOT / "index.html")


@app.get("/{asset}", include_in_schema=False)
def static_asset(asset: str):
    if asset not in {"index.html","consulta.js","confere.js","confere-records.js","dashboard.js","afinidade.js","senate.js","archive.js","atlas.js","today.js","timeline.js","evidence.js","nominal.js","demo.html","app.js","data.js","live.js","style.css","dm-sans-latin.woff2","dm-sans-license.txt","congresso.svg","README.md"}:
        raise HTTPException(404)
    return FileResponse(ROOT / asset)

