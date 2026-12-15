"""Cruza votos e decisões pelo ID. O arquivo anual pode ter atraso."""
import csv
import io
from datetime import date, timedelta
from .camara import bulk_url, download, provenance
from .votacoes_dia import brasilia_today
from .votacoes_recentes import intervals


def member_votes(plan, member):
    today = brasilia_today()
    if plan.get('data_inicio') and plan.get('data_fim'):
        start, end = (date.fromisoformat(plan[k]) for k in ('data_inicio','data_fim'))
    elif plan.get('ano'):
        ranges = intervals(plan)
        if not ranges:
            raise ValueError('O período solicitado está no futuro.')
        start, end = ranges[0]
    else:
        start, end = today - timedelta(days=29), today
    if start > end or end-start > timedelta(days=366) or start > today:
        raise ValueError('Escolha um período de até um ano, com início até hoje.')
    sources, matches = [], []
    missing = 0

    def records(table, year):
        url = bulk_url(table, year)
        sources.append(url)
        return csv.DictReader(io.StringIO(download(url).lstrip('\ufeff')),delimiter=';')

    for year in range(start.year,end.year+1):
        votes = {v['idVotacao']:v['voto'] for v in records('votacoesVotos', year)
                 if v['deputado_id']==str(member)}
        for row in records('votacoes', year):
            choice = votes.pop(row['id'],None)
            if not choice:
                continue
            if not start.isoformat() <= row['data'] <= end.isoformat():
                continue
            if plan.get('orgao') and row['siglaOrgao'] != plan['orgao']:
                continue
            matches.append(dict(id=row['id'], data=row['data'], siglaOrgao=row['siglaOrgao'],
                                proposta='Voto: '+choice, descricao=row['descricao'],
                                fonte=row['uri']+'/votos', registro=row['dataHoraRegistro']))
        missing += len(votes)
    matches.sort(key=lambda row:(row['data'],row['registro']),reverse=True)
    shown = matches[:plan['limite']]
    meta = [provenance(url) for url in sources]
    return dict(fonte=sources[0], fontes=sources,
                dados_obtidos_em=min((m['dados_obtidos_em'] for m in meta if m.get('dados_obtidos_em')),default=None),
                cache_anterior_a_15_minutos=any(m.get('cache_anterior_a_15_minutos') for m in meta),
                dados=dict(recentes=shown, decisoes=shown, periodo=f'{start} a {end}',
                           escopo=plan.get('orgao') or 'Todos os órgãos',
                           criterio=f"{plan['deputado']} · {len(matches)} votos nominais encontrados nos arquivos da Câmara. Pode haver atraso na publicação. Falta de registro não comprova ausência.",
                           registros_examinados=len(matches), detalhes_indisponiveis=missing,
                           cobertura_completa=not missing))
