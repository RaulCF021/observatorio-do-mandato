"""Congela os arquivos oficiais anuais usados pelas buscas públicas."""
import json
from collections import defaultdict
from datetime import datetime, timezone

from collect import OUT, YEAR, bulk, save

def run():
    props = {}
    for r in bulk("proposicoes"):
        props[r["id"]] = [r["siglaTipo"],r["numero"],r["ano"],r["ementa"],r["dataApresentacao"][:10],
                          r["ultimoStatus_descricaoSituacao"] or r["ultimoStatus_descricaoTramitacao"],r["urlInteiroTeor"]]
    decisions = {r["id"]:[r["data"],r["siglaOrgao"],r["descricao"],[]] for r in bulk("votacoes")}
    for r in bulk("votacoesProposicoes"):
        vote,prop=r["idVotacao"],r["proposicao_id"]
        if vote not in decisions or not prop.isdigit():
            continue
        if prop not in decisions[vote][3]:
            decisions[vote][3].append(prop)
        props.setdefault(prop,[r["proposicao_siglaTipo"],r["proposicao_numero"],r["proposicao_ano"],
                               r["proposicao_ementa"],"","",""])
    authors=defaultdict(set)
    for r in bulk("proposicoesAutores"):
        if r["idDeputadoAutor"] and r["idProposicao"] in props:
            authors[r["idDeputadoAutor"]].add(int(r["idProposicao"]))
    vote_parts=defaultdict(lambda:defaultdict(list))
    for r in bulk("votacoesVotos"):
        vote=r["idVotacao"]
        if vote in decisions:
            bucket=int(vote.split("-")[0])%64
            vote_parts[bucket][vote].append([r["deputado_id"],r["deputado_nome"],r["deputado_siglaPartido"],r["deputado_siglaUf"],r["voto"]])
    assert props and decisions and vote_parts and authors
    for bucket in range(64):
        save(f"votos-{bucket}.json",vote_parts.get(bucket,{}))
    # Searchable index and detail chunks keep each static asset below provider limits.
    groups=defaultdict(dict)
    for key,prop in props.items():
        groups[int(key)%32][key]=prop
    for bucket,rows in groups.items():
        save(f"props-{bucket}.json",rows)
    save("autorias.json",{key:sorted(records) for key,records in authors.items()})
    save("decisoes.json",decisions)
    save("acervo.json",{"year":YEAR,"date":datetime.now(timezone.utc).isoformat(),"proposals":len(props),
                         "decisions":len(decisions),"nominal":sum(len(rows) for rows in vote_parts.values())})
    print("Acervo:",len(props),"proposições,",len(decisions),"deliberações.")
if __name__=="__main__":
    run()
