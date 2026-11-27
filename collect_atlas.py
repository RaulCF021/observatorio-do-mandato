"""Monta geometrias e índices de consulta sobre o mesmo acervo do painel."""
import gzip
import json
from collections import defaultdict
from urllib.request import urlopen
from collect import OUT, bulk, save

IBGE = "https://servicodados.ibge.gov.br/api"
def remote(path):
    with urlopen(IBGE + path, timeout=30) as response:
        raw = response.read()
    return json.loads(gzip.decompress(raw) if raw.startswith(b"\x1f\x8b") else raw)

def local(name):
    return json.loads((OUT / (name + ".json")).read_text(encoding="utf8"))

def run():
    states = {str(r["id"]):r for r in remote("/v1/localidades/estados")}
    shapes = []
    for f in remote("/v3/malhas/paises/BR?intrarregiao=UF&formato=application/vnd.geo+json&qualidade=minima")["features"]:
        s = states[f["properties"]["codarea"]]
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"]=="Polygon" else g["coordinates"]
        path = "".join("M"+" ".join(f"{(x+75)*10:.1f},{(6-y)*10:.1f}" for x,y,*_ in ring)+"Z" for poly in polys for ring in poly)
        shapes.append(dict(uf=s["sigla"],name=s["nome"],region=s["regiao"]["nome"],path=path))
    assert len({s["uf"] for s in shapes})==27
    decisions=local("decisoes")
    props={}
    for i in range(32):
        props.update(local("props-"+str(i)))
    orientations=defaultdict(set)
    for r in bulk("votacoesOrientacoes"):
        if "/partidos/" in r["uriBancada"]:
            orientations[(r["idVotacao"],r["siglaBancada"])].add(r["orientacao"])
    comparisons=defaultdict(list)
    choices=[]
    for i in range(64):
        for vid,rows in local("votos-"+str(i)).items():
            day,org,desc,ids=decisions[vid]
            codes=", ".join(f"{props[k][0]} {props[k][1]}/{props[k][2]}" for k in ids)
            choices.append(dict(id=vid,date=day,code=codes,org=org,subject=desc))
            for member,name,party,uf,vote in rows:
                orient=orientations[(vid,party)]
                if vote in ("Sim","Não") and len(orient)==1 and orient.issubset({"Sim","Não"}):
                    comparisons[member].append([vid,name,party,uf,vote,next(iter(orient))])
    save("atlas.json",dict(states=sorted(shapes,key=lambda s:s["uf"]),choices=sorted(choices,key=lambda v:v["date"],reverse=True)))
    save("orientacao-atlas.json",comparisons)
    print(len(shapes),"UFs;",len(choices),"votações;",sum(map(len,comparisons.values())),"pares comparáveis")
if __name__=="__main__":
    run()
