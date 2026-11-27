"""Cadastro, PLs por autor e votações do Senado. O lote só é publicado completo."""
import json
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from datetime import date, datetime, timezone
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from collect import save

BASE = "https://legis.senado.leg.br/dadosabertos/"
end = date.today().isoformat()
start = end[:4] + "-01-01"

def read(path, **query):
    url = BASE + path + ("?" + urlencode(query) if query else "")
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"Accept":"application/json"}), timeout=40) as response:
                return json.load(response)
        except (OSError,HTTPException,ValueError):
            if attempt==2:
                raise
            time.sleep(2 ** attempt)

def load_member(record):
    m = record["IdentificacaoParlamentar"]
    code = m["CodigoParlamentar"]
    uf = m.get('UfParlamentar') or record.get('Mandato',{}).get('UfParlamentar')
    if not uf:
        raise ValueError(f'UF ausente nas duas estruturas oficiais para senador {code}.')
    try:
        projects = read("processo", codigoParlamentarAutor=code, sigla="PL",
                    dataInicioApresentacao=start, dataFimApresentacao=end)
    except OSError:
        projects = None
    return dict(id=code, name=m["NomeParlamentar"], uf=uf,
                party=m.get("SiglaPartidoParlamentar") or "Sem partido",
                projects=[dict(id=p["codigoMateria"], name=p["identificacao"], summary=p.get("ementa",""),
                               stage=p.get("situacaoAtual","")) for p in projects] if projects is not None else None)

def run():
    roster = read("senador/lista/atual.json")["ListaParlamentarEmExercicio"]["Parlamentares"]["Parlamentar"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        members=list(pool.map(load_member,roster))
    votes=[]
    for v in read("votacao", dataInicio=start, dataFim=end):
        if v["casaSessao"]!="SF":
            continue
        secret=str(v.get("votacaoSecreta")).lower() in ("true","s","sim")
        rolls=[] if secret else [[str(r["codigoParlamentar"]),r["nomeParlamentar"],r.get("siglaUFParlamentar"),r["siglaVotoParlamentar"]] for r in v.get("votos") or []]
        votes.append(dict(id=str(v["codigoSessaoVotacao"]), session=v["codigoSessao"],date=v["dataSessao"],
                          title=v.get("identificacao"),subject=v.get("descricaoVotacao"),result=v.get("resultadoVotacao"),
                          matter=v.get("codigoMateria"),secret=secret,rolls=rolls))
    assert members and votes and len(members)==len({m["id"] for m in members})
    assert len(votes)==len({v["id"] for v in votes})
    save("senado.json", dict(start=start,end=end,collected=datetime.now(timezone.utc).isoformat(),members=members,votes=sorted(votes,key=lambda v:v["date"],reverse=True)))
    print(len(members),"senadores;",len(votes),"deliberações;",sum(len(m["projects"] or []) for m in members),"vínculos de autoria")
if __name__=="__main__":
    run()
