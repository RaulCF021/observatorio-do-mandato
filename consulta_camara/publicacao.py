"""Limites locais persistentes para a demonstração pública, sem armazenar IP bruto."""
import os
import sqlite3
from hashlib import sha256
from datetime import datetime,timezone,timedelta
from math import ceil
from .operacao import data_dir

class QuotaExceeded(Exception):
    def __init__(self, now, daily):
        reset = now.replace(minute=0,second=0,microsecond=0)
        reset = reset.replace(hour=0)+timedelta(days=1) if daily else reset+timedelta(hours=1)
        self.retry_after = ceil((reset-now).total_seconds())
        local = reset.astimezone(timezone(timedelta(hours=-3)))
        reason = 'Limite diário do site' if daily else 'Limite por hora desta conexão'
        super().__init__(f'{reason} atingido. Tente novamente em {local:%d/%m} às {local:%H:%M} (Brasília).')

def reserve(ip, *, now=None):
    now=now or datetime.now(timezone.utc)
    day=now.strftime('%Y-%m-%d');hour=now.strftime('%Y-%m-%dT%H')
    identity=sha256((day+'|'+ip).encode()).hexdigest()
    keys=[('day:'+day,int(os.getenv('CONSULTA_DAILY_LIMIT','100'))),('ip:'+hour+':'+identity,int(os.getenv('CONSULTA_IP_HOURLY_LIMIT','40')))]
    path=data_dir()/'limites.sqlite'
    with sqlite3.connect(path,timeout=5) as db:
        db.execute('CREATE TABLE IF NOT EXISTS quotas(key TEXT PRIMARY KEY,day TEXT,count INTEGER)')
        db.execute('BEGIN IMMEDIATE')
        db.execute('DELETE FROM quotas WHERE day<?',(day,))
        for key,limit in keys:
            row=db.execute('SELECT count FROM quotas WHERE key=?',(key,)).fetchone()
            if (row[0] if row else 0)>=limit:
                raise QuotaExceeded(now,key.startswith('day:'))
        for key,limit in keys:
            db.execute('INSERT INTO quotas VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=count+1',(key,day))
    return True
