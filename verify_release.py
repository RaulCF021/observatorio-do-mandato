"""Verifica cobertura do lote e reconcilia os totais com seus lançamentos."""
import json
from pathlib import Path

from collect import OUT as folder
data = json.loads((folder / "mandatos.json").read_text(encoding="utf8"))
members = data["members"]
assert members and len(members) == len({m["id"] for m in members})
assert any(m.get("absent",0)>0 for m in members)
assert any(m.get("reports",0)>0 for m in members)
assert any(m["expense"] is not None for m in members)
for member in members:
    for key in ("first","co"):
        projects = member[key]
        assert len(projects)==len(set(projects))
        assert all(str(p) in data["projects"] for p in projects)
    assert not set(member["first"]).intersection(member["co"])
    counts = [member.get(k) for k in ("absent","justified","present")]
    assert all(x is None for x in counts) or all(isinstance(x,int) and x>=0 for x in counts)
    if member["expense"] is not None:
        rows = json.loads((folder / f"ceap-{member['id']}.json").read_text(encoding="utf8"))
        assert all(1<=r[0]<=12 for r in rows)
        assert sum(r[3] for r in rows)==member["expense"]
print("Reconciliação concluída para",len(members),"deputados.")

