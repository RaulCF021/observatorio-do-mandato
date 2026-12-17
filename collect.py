"""Gera o recorte anual para o painel público. Execute antes de publicar."""
import csv
import os
from http.client import HTTPException
import html
import io
import json
import re
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.request import Request, urlopen

YEAR = date.today().year
BASE = "https://dadosabertos.camara.leg.br"
OUT = Path(os.environ.get("OBS_DATA_DIR", Path(__file__).resolve().parent / "public-data"))
OUT.mkdir(exist_ok=True)
def download(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent":"Observatorio parlamentar/1.0"}), timeout=22) as response:
                return response.read()
        except (OSError, HTTPException):
            if attempt == 2:
                raise
            time.sleep(1 + attempt)

def save(filename, obj):
    target = OUT / filename
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",",":")), encoding="utf8")
    tmp.replace(target)

def records(raw):
    return csv.DictReader(io.TextIOWrapper(io.BytesIO(raw),encoding="utf-8-sig",newline=""),delimiter=";")

def bulk(name):
    return records(download(f"{BASE}/arquivos/{name}/csv/{name}-{YEAR}.csv"))

def report_count(markup, member, year):
    """O link do total identifica o relator e o período mesmo com ajuda no título."""
    from urllib.parse import unquote_plus
    target = rf'\brelatores\.ideCadastro:\s*{int(member)}\b'
    period = rf'\brelatores\.dataInicioRelator:\s*\[{year}-01-01\s+TO\s+{year}-12-31\]'
    links = re.finditer(r"""<a\b[^>]*?\bhref\s*=\s*(["'])([^"']*)\1[^>]*>\s*(\d+(?:\.\d{3})*)\s*</a>""",
                        markup, re.I)
    for link in links:
        query = unquote_plus(html.unescape(link[2]))
        if re.search(target,query) and re.search(period,query):
            return int(link[3].replace('.',''))
    # Um zero explícito no perfil do ano não possui link. Não avance para outro item.
    if f"/deputados/{member}/presenca-plenario/{year}" in markup:
        for block in re.findall(r'<li\b[^>]*class="atuacao__item"[^>]*>(.*?)</li>',markup,re.S):
            if (re.search(r'class="atuacao__tipo">\s*relatadas\b',block,re.I)
                    and re.search(r'<span class="atuacao__quantidade">\s*0\s*</span>',block)):
                return 0
    return None

def official_profile(m):
    key = f"/deputados/{m['id']}/presenca-plenario/{YEAR}"
    try:
        markup = download(f"https://www.camara.leg.br/deputados/{m['id']}?ano={YEAR}").decode()
        if key in markup:
            segment = markup.split(key,1)[1].split("</section>",1)[0]
            values = re.findall(r'class="presencas__qtd">\s*(\d+)\s+dias?\s*<',segment)
            if len(values)==3 and "Ausências justificadas" in segment and "Ausências não justificadas" in segment:
                m["present"],m["justified"],m["absent"] = map(int,values)
        count = report_count(markup, m['id'], YEAR)
        if count is not None:
            m["reports"] = count
    except (OSError, HTTPException):
        pass  # Missing fields are explicitly unavailable in the interface.

def run():
    members = {}
    url = BASE+"/api/v2/deputados?itens=100&ordem=ASC&ordenarPor=id"
    while url:
        page=json.loads(download(url))
        for d in page["dados"]:
            members[str(d["id"])] = dict(id=d["id"],name=d["nome"],party=d["siglaPartido"],uf=d["siglaUf"],first=[],co=[],expense=None)
        url=next((x["href"] for x in page["links"] if x["rel"]=="next"),None)
    if not members:
        raise ValueError("Cadastro vazio")
    projects={p["id"]:p["numero"] for p in bulk("proposicoes") if p["siglaTipo"]=="PL" and p["ano"]==str(YEAR)}
    if not projects:
        raise ValueError("Arquivo de PLs vazio")
    authors=set()
    for r in bulk("proposicoesAutores"):
        key,prop=r["idDeputadoAutor"],r["idProposicao"]
        if key in members and prop in projects and (key,prop) not in authors:
            authors.add((key,prop))
            role="first" if r["ordemAssinatura"]=="1" else "co"
            members[key][role].append(int(prop))
    if not authors:
        raise ValueError("Arquivo sem assinaturas identificáveis")
    with zipfile.ZipFile(io.BytesIO(download(f"https://www.camara.leg.br/cotas/Ano-{YEAR}.csv.zip"))) as archive:
        spending={}
        for r in records(archive.read(f"Ano-{YEAR}.csv")):
            key=r["ideCadastro"]
            if key not in members or r["numAno"]!=str(YEAR):
                continue
            cents=int(Decimal(r["vlrLiquido"].replace(",","."))*100)
            spending.setdefault(key,[]).append([int(r["numMes"]),r["txtDescricao"],r["txtFornecedor"],cents,r["urlDocumento"]])
        if not spending:
            raise ValueError("Arquivo CEAP sem registros identificáveis")
        for key,rows in spending.items():
            members[key]["expense"]=sum(r[3] for r in rows)
            save("ceap-"+key+".json",sorted(rows,key=lambda r:-r[0]))
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(official_profile,members.values()))
    save("mandatos.json",dict(year=YEAR,collected=datetime.now(timezone.utc).isoformat(),members=list(members.values()),projects=projects))
    print(len(members),"mandatos;",len(authors),"assinaturas;",len(spending),"com CEAP;",sum("absent" in m for m in members.values()),"com frequência")

if __name__ == "__main__":
    run()
