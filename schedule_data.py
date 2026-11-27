"""Agendador persistente executado pelo contêiner de coleta, sem credenciais de IA."""
import argparse
import json
import time
from datetime import timedelta
from pathlib import Path
from publish_data import atomic_json, bootstrap, publish, prune, utcnow

def next_run(now):
    # Brasília UTC-3: 00:30, 06:30, 12:30 e 18:30.
    for day in range(2):
        for hour in (3,9,15,21):
            candidate = (now+timedelta(days=day)).replace(hour=hour,minute=30,second=0,microsecond=0)
            if candidate > now:
                return candidate

def run(root, seed):
    import fcntl
    root.mkdir(parents=True, exist_ok=True)
    with (root/'.collector.lock').open('w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        bootstrap(root, seed)
        status_path = root/'status.json'
        if status_path.exists():
            previous = json.loads(status_path.read_text())
            if previous.get('running'):
                previous.update(running=False,outcome='failure',error='Execução interrompida; edição publicada preservada.',finished_at=utcnow().isoformat())
                atomic_json(status_path,previous)
                with (root/'attempts.jsonl').open('a',encoding='utf8') as history:
                    history.write(json.dumps(previous,ensure_ascii=False)+'\n')
        while True:
            state = json.loads(status_path.read_text()) if status_path.exists() else {}
            due = state.get('next_run')
            requested = root/'.run-now'
            manual = requested.exists()
            if due and not manual:
                from datetime import datetime
                remaining = (datetime.fromisoformat(due)-utcnow()).total_seconds()
                if remaining > 0:
                    time.sleep(min(remaining,60))
                    continue
            if manual:
                requested.unlink()
            start = utcnow()
            state.update(running=True, started_at=start.isoformat(), next_run=next_run(start).isoformat(), schedule='00:30, 06:30, 12:30, 18:30 · Brasília')
            atomic_json(status_path,state)
            with (root/'attempts.jsonl').open('a',encoding='utf8') as history:
                history.write(json.dumps(state,ensure_ascii=False)+'\n')
            print('COLETA_INICIADA',start.isoformat(),flush=True)
            try:
                manifest = publish(root)
                state.update(outcome='success', last_success=utcnow().isoformat(), release=manifest['release'], error=None)
                print('EDICAO_PUBLICADA',json.dumps(manifest),flush=True)
                try:
                    prune(root)
                except OSError as exc:
                    print('LIMPEZA_ADIADA',type(exc).__name__,flush=True)
            except Exception as exc:
                state.update(outcome='failure',error=type(exc).__name__+': '+str(exc)[:300])
                print('COLETA_FALHOU_EDICAO_PRESERVADA',state['error'],flush=True)
            state.update(running=False,finished_at=utcnow().isoformat(),next_run=next_run(utcnow()).isoformat())
            atomic_json(status_path,state)
            with (root/'attempts.jsonl').open('a',encoding='utf8') as history:
                history.write(json.dumps(state,ensure_ascii=False)+'\n')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('--seed',type=Path,default=Path('/app/public-data'))
    args=parser.parse_args()
    run(args.root,args.seed)
