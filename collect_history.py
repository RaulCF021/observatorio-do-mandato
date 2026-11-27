"""Índices de tramitação por Casa; apenas vínculos oficiais por identificador."""
import json
from http.client import HTTPException
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from collect import OUT, YEAR, bulk, save
from collect_senate import read

def groups():
    return [defaultdict(list) for _ in range(64)]

def collect_chamber():
    chamber=groups()
    for r in bulk("proposicoesTramitacoes"):
        key=r["uriProposicao"].rstrip("/").split("/")[-1]
        if key.isdigit() and r["dataHora"]:
            chamber[int(key)%64][key].append([r["dataHora"],r["siglaOrgao"],r["descricaoTramitacao"],r["despacho"],r["url"]])
    for r in bulk("proposicoes"):
        key=r["uriPropPrincipal"].rstrip("/").split("/")[-1]
        if key.isdigit() and r["siglaTipo"].startswith(("EM","SBT","RDF")) and r["dataApresentacao"]:
            title=f'{r["descricaoTipo"]} · {r["siglaTipo"]} {r["numero"]}/{r["ano"]}'
            chamber[int(key)%64][key].append([r["dataApresentacao"],"",title,r["ementa"],r["urlInteiroTeor"] or r["uri"],"documento"])
    assert any(chamber)
    for i,group in enumerate(chamber):
        save(f"andamentos-c-{i}.json",group)
    return sum(map(len,chamber))

def run():
    chamber_count=collect_chamber()
    senate=json.loads((OUT/"senado.json").read_text(encoding="utf8"))
    ids={p["id"] for m in senate["members"] for p in m["projects"] or []}
    ids.update(v["matter"] for v in senate["votes"] if v.get("matter"))
    lookup={r["codigoMateria"]:r["id"] for r in read("processo",sigla="PL",ano=YEAR) if r.get("codigoMateria")}
    def history(key):
        pid=lookup.get(key)
        if not pid:
            matches=read("processo",codigoMateria=key)
            pid=next((r["id"] for r in matches if r.get("codigoMateria")==key),None)
        if not pid:
            return key,None
        p=read(f"processo/{pid}")
        if p.get("codigoMateria")!=key:
            raise ValueError(f"Identificador divergente: {key}")
        events=[]
        def add(date,org,title,note="",docs=None):
            if date:
                events.append([date,org,title,note,docs or []])
        doc=p.get("documento") or {}
        add(doc.get("dataApresentacao"),p.get("casaIdentificadora"),"Apresentação",(p.get("conteudo") or {}).get("ementa"),[["Texto inicial",doc["url"]]] if doc.get("url") else [])
        for file in p.get("autuacoes") or []:
            for item in file.get("movimentacoes") or []:
                origin=(item.get("enteOrigem") or {}).get("nome","")
                target=(item.get("enteDestino") or {}).get("nome","")
                add(item.get("dataEnvio"),origin,"Encaminhamento","Destino: "+target if target else "")
            for item in file.get("informesLegislativos") or []:
                org=(item.get("colegiado") or item.get("enteAdministrativo") or {}).get("nome")
                docs=[[d.get("identificacao") or d.get("tipo") or "Documento",d["url"]] for d in item.get("documentosAssociados") or [] if d.get("url")]
                add(item.get("data"),org,"Informe legislativo",item.get("descricao"),docs)
        if any("emenda" in str(event).lower() for event in events):
            for amendment in read("processo/emenda",idProcesso=pid):
                label=amendment.get("identificacao") or "Emenda"
                docurl=amendment.get("urlDocumentoEmenda")
                links=[["Ler a alteração proposta",docurl]] if docurl else []
                add(amendment.get("dataApresentacao"),amendment.get("nomeColegiado"),label+" · apresentada",
                    amendment.get("descricaoDocumentoEmenda"),links)
                for decision in amendment.get("decisoes") or []:
                    add(decision.get("data"),decision.get("nomeColegiado"),label+" · decisão registrada",
                        decision.get("descricaoTipo"),links)
        norm=p.get("normaGerada") or {}
        add(norm.get("dataPublicacao"),"","Publicação da norma",norm.get("descricao"))
        return key,dict(pid=pid,title=p.get("identificacao"),summary=(p.get("conteudo") or {}).get("ementa"),stage=p.get("situacaoAtual"),events=events)
    def collect_one(key):
        try:
            return history(key)
        except (OSError,HTTPException,ValueError) as error:
            print("Histórico indisponível:",key,type(error).__name__,flush=True)
            return key,None
    parts=groups()
    with ThreadPoolExecutor(max_workers=5) as pool:
        for key,result in pool.map(collect_one,sorted(ids)):
            if result:parts[int(key)%64][str(key)]=result
    if sum(map(len,parts))<len(ids)*0.95:
        raise ValueError("Cobertura insuficiente de processos do Senado")
    for i,group in enumerate(parts):save(f"andamentos-s-{i}.json",group)
    save("andamentos-meta.json",{"year":YEAR,"date":datetime.now(timezone.utc).isoformat()})
    print("Tramitações:",chamber_count,"matérias da Câmara;",sum(map(len,parts)),"processos do Senado.")
if __name__=="__main__":
    run()
