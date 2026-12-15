"""Perguntas diárias usam a data legislativa, nunca a data de inclusão."""
import re
from datetime import date, datetime, timedelta, timezone
from unicodedata import normalize
from urllib.parse import urlencode
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from .contratos import ExecutionContext

API = 'https://dadosabertos.camara.leg.br/api/v2/votacoes'


def brasilia_today():
    try:
        zone = ZoneInfo('America/Sao_Paulo')
    except ZoneInfoNotFoundError:
        zone = timezone(timedelta(hours=-3))
    return datetime.now(zone).date()


def plain(text):
    return ' '.join(normalize('NFKD', text.casefold()).encode('ascii', 'ignore').decode().split())


def daily_plan(question, previous, today):
    text = plain(question).strip(' ?!.')
    prior = previous.get('temas') == ['votacoes'] and previous.get('operacao') == 'recentes'
    day = today.isoformat()
    plen = 'plenario' in text
    projects = bool(re.search(r'\bprojetos?\b', text))
    name = ''
    match = re.fullmatch(r'(?:e )?(?:a |o )?(?:deputad[ao] )?([a-z]+(?: [a-z]+){0,5}) (?:foi|e|era) relator[ao]?(?: de (?:algum|alguma|alguns|algum deles|algum projeto|um deles|alguma delas))?(?: hoje)?', text)
    if match and ('hoje' in text.split() or (prior and previous.get('data_inicio') == previous.get('data_fim') and previous.get('data_inicio'))):
        name = match[1].title()
        if prior:
            plen = previous.get('orgao') == 'PLEN'
            projects = previous.get('somente_projetos', False)
            if 'hoje' not in text.split():
                day = previous['data_inicio']
    elif (prior and previous.get('relator_dia') and previous.get('data_inicio')
          and re.fullmatch(re.escape(plain(previous['relator_dia'])) + r'(?: [a-z]+){1,4}', text)):
        name = text.title()
        day = previous['data_inicio']
        plen = previous.get('orgao') == 'PLEN'
        projects = previous.get('somente_projetos', False)
    else:
        if 'hoje' not in text.split():
            return None
        core = re.sub(r'\b(?:hoje|no plenario|na camara)\b', '', text)
        core = ' '.join(core.split())
        if not re.fullmatch(r'(?:(?:os deputados|a camara|eles) )?(?:votaram|votou|foi votado|foram votados|houve|teve) (?:em )?(?:algum[a]? )?(?:projetos?|votacao|votacoes)|(?:quais? |que )?(?:projetos?|votacoes) (?:foram |foi )?(?:votados?|ocorreram|aconteceram)|o que (?:foi votado|os deputados votaram|votaram)', core):
            return None
    return ExecutionContext(temas=['votacoes'], operacao='recentes', limite=10,
                            data_inicio=day, data_fim=day, somente_projetos=projects,
                            orgao='PLEN' if plen else '', relator_dia=name).model_dump()


def project_label(row):
    obj = row.get('proposicaoObjeto') or ''
    desc = plain(row.get('descricao') or '')
    if re.match(r'^(?:aprovad[oa]|rejeitad[oa]) (?:o |a )?(?:requerimento|redacao final|emenda|parecer|destaque|urgencia|adiamento|substitutivo)', desc):
        return ''
    if re.match(r'^(PL|PLP|PDL|PRC|PDC)\s+\d', obj):
        return obj
    match = re.match(r'^(?:aprovado |rejeitado )?(?:o )?(projeto de (?:lei complementar|lei|decreto legislativo|resolucao))\b(?: n[.o]*\s*([\d.]+),? (?:de |/)(\d{4}))?', desc)
    if match:
        return match[0].capitalize()
    return ''


def daily_votes(plan, fetch, provenance):
    day = date.fromisoformat(plan['data_inicio']).isoformat()
    params = dict(dataInicio=day, dataFim=day, itens=100, ordem='DESC', ordenarPor='dataHoraRegistro')
    if plan.get('orgao') == 'PLEN':
        params['idOrgao'] = 180
    if plan.get('proposta'):
        from .camara import proposition
        params['idProposicao'] = proposition(plan['proposta'])['id']
    url = API + '?' + urlencode(params)
    sources, rows = [], {}
    complete = True
    while url and len(sources) < 5:
        if url in sources or not url.startswith(API + '?'):
            raise ValueError('Paginação inválida na Câmara.')
        sources.append(url)
        page = fetch(url)
        for row in page['dados']:
            if not row.get('data'):
                complete = False
            if row.get('data') == day:
                rows[row['id']] = row
        url = next((link['href'] for link in page.get('links', []) if link['rel'] == 'next'), None)
    name = plan.get('relator_dia', '')
    selected = []
    for row in rows.values():
        label = project_label(row) if plan.get('somente_projetos') else row.get('proposicaoObjeto')
        if plan.get('somente_projetos') and not label:
            continue
        desc = row.get('descricao') or ''
        if name and len(name.split()) == 1:
            continue
        if name and not re.search(r'\brelator(?:a)?(?:,? (?:dep\.?|deputad[oa]))?[, :]+'
                                  + re.escape(plain(name)) + r'(?=\s*(?:\(|[,.;]|$))', plain(desc)):
            continue
        selected.append(dict(id=row['id'], data=day, siglaOrgao=row.get('siglaOrgao',''),
                             descricao=desc, proposta=label or '', fonte=API+'/'+row['id']))
    items = selected[:plan['limite']]
    data = dict(dia=day, periodo=day, escopo=plan.get('orgao') or 'Todos os órgãos',
                recentes=items, decisoes=items, total=len(selected), relator=name,
                somente_projetos=plan.get('somente_projetos',False), registros_no_dia=len(rows),
                cobertura_completa=complete and not url)
    metadata = [provenance(source) for source in sources]
    return dict(dados=data, fonte=sources[0], paginas=sources,
                dados_obtidos_em=min((m['dados_obtidos_em'] for m in metadata if m.get('dados_obtidos_em')),default=None),
                cache_anterior_a_15_minutos=any(m.get('cache_anterior_a_15_minutos') for m in metadata))


def format_daily(d):
    day = date.fromisoformat(d['dia']).strftime('%d/%m/%Y')
    lines = [f"{day} · Brasília · {d['escopo']}"]
    if not d['cobertura_completa']:
        lines.append('Consulta parcial. A lista pode estar incompleta.')
    if not d['registros_no_dia']:
        lines.append('Não encontrei votações com essa data nos registros consultados da Câmara. A publicação pode ocorrer depois.')
    elif d['relator'] and len(d['relator'].split()) == 1:
        lines.append('Qual é o nome parlamentar completo? Preciso distinguir pessoas com o mesmo primeiro nome.')
    elif not d['recentes']:
        lines.append('Não encontrei projetos identificados como objeto da votação nesse recorte.' if not d['relator']
                     else 'Não encontrei menção explícita a essa relatoria nas descrições consultadas.')
    else:
        lines.append(f"Mostrando {len(d['recentes'])} de {d['total']} votações identificadas.")
        for i, item in enumerate(d['recentes'],1):
            lines.append(f"{i}. {item['proposta'] or 'Votação'} · {item['siglaOrgao']} · {item['id']}\n{item['descricao']}")
    if d['relator']:
        lines.append('Só verifico relatoria citada na descrição da votação. Sem essa evidência, não posso confirmar nem descartar a atuação parlamentar.')
    return '\n'.join(lines)
