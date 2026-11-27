"""Boletim do dia do lote, calculado somente com os dados da edição."""
import json
from datetime import datetime, timedelta, timezone
from collect import OUT, save

def read(name):
    return json.loads((OUT / (name + ".json")).read_text(encoding="utf8"))

def run():
    stamp=read("andamentos-meta")["date"]
    day=datetime.fromisoformat(stamp).astimezone(timezone(-timedelta(hours=3))).date().isoformat()
    bulletin={key:{"motions":[],"votes":[]} for key in ("camara","senado")}
    titles={}
    for bucket in range(32):
        for key,p in read(f"props-{bucket}").items():
            titles[key]=f"{p[0]} {p[1]}/{p[2]}"
    for bucket in range(64):
        for house,code in (("camara","c"),("senado","s")):
            for key,record in read(f"andamentos-{code}-{bucket}").items():
                events=record if code=="c" else record["events"]
                selected=[e for e in events if e[0][:10]==day]
                if not selected:
                    continue
                when,org,stage,note,*_=max(selected,key=lambda e:e[0])
                if code=="s":
                    label=record["title"]
                    url=f"#senadomateria/{key}"
                else:
                    label=titles.get(key,"Matéria "+key)
                    url=f"#proposta/{key}" if key in titles else f"https://www.camara.leg.br/propostas-legislativas/{key}"
                bulletin[house]["motions"].append([when,label,org,stage,note,url])
    for key,(date,org,description,props) in read("decisoes").items():
        if date[:10]==day:
            label=", ".join(titles[p] for p in props if p in titles) or "Deliberação"
            bulletin["camara"]["votes"].append([date,label,org,description,"",f"#votacao/{key}"])
    for v in read("senado")["votes"]:
        if v["date"]==day:
            bulletin["senado"]["votes"].append([day,v["title"] or "Deliberação","Senado",v["subject"],"",f"#senadovoto/{v['id']}"])
    for house in bulletin.values():
        for rows in house.values():
            rows.sort(key=lambda r:(r[0],r[1]),reverse=True)
    save("hoje.json",{"day":day,"collected":stamp,**bulletin})
    print(day,{h:{k:len(v) for k,v in items.items()} for h,items in bulletin.items()})

if __name__=="__main__":
    run()
