"""Atualiza apenas o diretório de dados do checkout de preparação do Site."""
import argparse
import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent

def refresh(target):
    target = target.resolve()
    if target.name != "public-data" or not (target / "mandatos.json").is_file():
        raise ValueError("Informe a pasta public-data da edição anterior.")
    with TemporaryDirectory(dir=target.parent, prefix=".observatorio-stage-") as tmp:
        stage = Path(tmp) / "public-data"
        stage.mkdir()
        env = dict(os.environ, OBS_DATA_DIR=str(stage), PYTHONUTF8="1", PYTHONDONTWRITEBYTECODE="1")
        def run(script):
            subprocess.run([sys.executable, str(HERE / script)], check=True, env=env)
        with ThreadPoolExecutor(max_workers=2) as pool:
            senate_job = pool.submit(run, "collect_senate.py")
            run("collect.py")
            run("collect_legislative.py")
            run("collect_atlas.py")
            chamber_done = datetime.now(timezone.utc).isoformat()
            senate_job.result()
        run("collect_history.py")
        run("collect_today.py")
        run("verify_release.py")
        def read(name):
            return json.loads((stage / name).read_text(encoding="utf8"))
        old = json.loads((target / "mandatos.json").read_text(encoding="utf8"))
        members = read("mandatos.json")["members"]
        if len(members)<len(old["members"])*0.95 or sum("absent" in m for m in members)<0.95*sum("absent" in m for m in old["members"]):
            raise ValueError("Cobertura da Câmara caiu; publicação interrompida.")
        senate = read("senado.json")
        if len(senate["members"])<75 or any(m["projects"] is None for m in senate["members"]):
            raise ValueError("Falha na coleta de cadastro ou autorias do Senado.")
        decisions=read("decisoes.json")
        props={}
        for n in range(32):
            props.update(read(f"props-{n}.json"))
        for n in range(64):
            if not set(read(f"votos-{n}.json")).issubset(decisions):
                raise ValueError("Votos sem decisão correspondente.")
        if any(str(key) not in props for decision in decisions.values() for key in decision[3]):
            raise ValueError("Deliberação sem proposta vinculada.")
        previous_archive=json.loads((target/"acervo.json").read_text(encoding="utf8"))
        archive=read("acervo.json")
        if archive["year"]==previous_archive["year"]:
            for metric in ("proposals","decisions","nominal"):
                if archive[metric] < previous_archive[metric]*0.95:
                    raise ValueError(f"Queda inesperada em {metric}; conferir a fonte antes de publicar.")
        previous_senate=json.loads((target/"senado.json").read_text(encoding="utf8"))
        if previous_senate["start"]==senate["start"] and len(senate["votes"]) < len(previous_senate["votes"])*0.95:
            raise ValueError("Queda inesperada nas deliberações do Senado.")
        status={"camara":chamber_done, "senado":senate["collected"], "validated":datetime.now(timezone.utc).isoformat()}
        (stage/"atualizacao.json").write_text(json.dumps(status),encoding="utf8")
        backup=Path(tmp)/"previous"
        target.rename(backup)
        try:
            stage.rename(target)
        except BaseException:
            backup.rename(target)
            raise
        print(json.dumps(status))

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("target",type=Path)
    refresh(parser.parse_args().target)
