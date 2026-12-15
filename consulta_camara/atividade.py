"""Panorama individual por período, limitado aos indicadores consultados."""
import re
from datetime import date, timedelta
from .contratos import ExecutionContext
from .periodos import calendar_period, is_period_reply
from .votacoes_dia import plain

TOPICS = ('frequencia', 'projetos', 'votacoes', 'despesas')


def resolve_activity(plan, previous, today):
    """O modelo escolhe a intenção. O executor materializa datas e fontes."""
    relative = plan['periodo_relativo']
    day = None
    if relative in ('hoje','ontem'):
        day = today - timedelta(days=int(relative=='ontem'))
        plan.update(data_inicio=day.isoformat(),data_fim=day.isoformat(),ano=day.year,mes=day.month)
    elif relative in ('mes_atual','ano_atual'):
        plan.update(data_inicio='',data_fim='',ano=today.year,mes=today.month if relative=='mes_atual' else 0)
    elif plan['data_inicio'] and plan['data_inicio']==plan['data_fim']:
        try:
            day=date.fromisoformat(plan['data_inicio'])
        except ValueError:
            return None
        plan.update(ano=day.year,mes=day.month)
    if plan['nao_suportado'] or plan['recurso'] or plan['proposta'] or plan['decisao']:
        return None
    if day and plan['operacao']=='recentes' and plan['temas']==['votacoes']:
        return ExecutionContext.model_validate(plan).model_dump()
    if plan['operacao']!='consulta' or not plan['deputado'] or not set(plan['temas'])<=set(TOPICS):
        return None
    if plan['panorama']:
        if not day and (plan['data_inicio'] or plan['data_fim']):
            plan['nao_suportado']=['Posso consultar um dia, mês ou ano. Qual deles você quer ver?']
        plan.update(temas=list(TOPICS[:3] if day else TOPICS),ano=plan['ano'] or today.year,limite=5)
    elif day and plan['temas'] and 'despesas' not in plan['temas']:
        plan['panorama']=True
    elif relative not in ('mes_atual','ano_atual') or not plan['temas']:
        return None
    return ExecutionContext.model_validate(plan).model_dump()


def activity_plan(question, previous, today):
    text = plain(question).strip(' ?!.,')
    reply = re.sub(r'^(?:e )?(?:no |na |o |a )?', '', text)
    name = previous.get('deputado')
    topics = previous.get('temas', [])
    day = None
    if name and topics and set(topics) <= set(TOPICS) and (
            previous.get('panorama') or previous.get('operacao') == 'consulta'
            and 'votacoes' not in topics and not any(previous.get(k) for k in ('uf','partido','sexo'))):
        if reply in ('mes','ano') or is_period_reply(text):
            period = calendar_period(text,previous,today)
            year, month = period or (today.year, today.month if reply == 'mes' else 0)
            if not previous.get('panorama') and len(topics)==1:
                reasons = [r for r in previous.get('nao_suportado',[]) if not r.startswith('Para esses indicadores individuais')]
                return ExecutionContext(deputado=name,temas=topics,ano=year,mes=month,
                                        continua_contexto=True,nao_suportado=reasons).model_dump()
            return ExecutionContext(deputado=name,temas=list(TOPICS),ano=year,mes=month,
                                    continua_contexto=True,panorama=True,limite=5).model_dump()
        if previous.get('panorama') and reply in ('hoje','ontem'):
            day = today - timedelta(days=int(reply=='ontem'))
    if not day:
        match = re.fullmatch(
            r'(?:e )?(?:o que |oq |que atividades? )?(?:a |o )?(?:deputad[ao] )?'
            r'([a-z]+(?: [a-z]+){0,5}) (?:fez|realizou|produziu|trabalhou|teve)'
            r'(?: algo| alguma coisa| alguma atividade| alguma atuacao| o que)? (hoje|ontem)', text)
        if not match:
            return None
        if match[1] not in ('ela','ele'):
            name = match[1].title()
        if not name:
            return None
        day = today - timedelta(days=int(match[2]=='ontem'))
    return ExecutionContext(deputado=name,temas=list(TOPICS[:3]),ano=day.year,mes=day.month,
                            data_inicio=day.isoformat(),data_fim=day.isoformat(),
                            panorama=True,limite=5).model_dump()


def format_activity(plan, evidence):
    day = plan['data_inicio']
    period = date.fromisoformat(day).strftime('%d/%m/%Y') if day else (
        f"{plan['mes']:02}/{plan['ano']}" if plan['mes'] else str(plan['ano']))
    name = plan['deputado']
    lines = [f"{name} · {period} · Brasília"]
    if day:
        attendance = evidence.get('frequencia',{}).get('dados',{}).get('registro')
        votes = evidence.get('votacoes',{}).get('dados',{}).get('registros_examinados')
        bills = evidence.get('projetos',{}).get('dados',{}).get('total_PLs_com_autoria_ou_coautoria')
        if attendance == 'Presença':
            lines = [f"Sim. A Câmara registrou a presença de {name} em plenário em {period}."]
        elif votes or bills:
            lines = [f"Sim. Encontrei atividade legislativa de {name} em {period}."]
        else:
            lines = [f"Não consegui confirmar atividade de {name} em {period} nas fontes consultadas."]
        if votes == 0 and bills == 0:
            lines.append("Até a consulta, não encontrei votos nominais dessa pessoa nem projetos de lei apresentados nesse dia com sua autoria ou coautoria.")
    labels = dict(frequencia='Plenário', projetos='Projetos de lei', votacoes='Votos nominais', despesas='Cota parlamentar')
    for topic in plan['temas']:
        data = evidence.get(topic,{}).get('dados')
        if day and ((topic=='frequencia' and attendance=='Presença') or
                    (topic in ('projetos','votacoes') and votes==0 and bills==0 and data.get('cobertura_completa',True))):
            continue
        if not data:
            value = 'fonte indisponível nesta consulta'
        elif isinstance(data,str):
            value = data
        elif topic=='frequencia':
            value = data['registro'] if day else (
                f"dias de presença: {data['dias_presentes']} · faltas justificadas: {data['faltas_justificadas']} "
                f"· injustificadas: {data['faltas_nao_justificadas']}")
        elif topic=='projetos':
            value = f"com autoria ou coautoria no período: {data['total_PLs_com_autoria_ou_coautoria']}"
            if data['exemplos']:
                value += ' · ' + ', '.join(row['projeto'] for row in data['exemplos'])
        elif topic=='votacoes':
            value = str(data['registros_examinados'])
            if data['registros_examinados'] > len(data['recentes']):
                value += f" · mostrando os {len(data['recentes'])} mais recentes"
            if not data['cobertura_completa']:
                value += ' (cobertura parcial)'
            for row in data['recentes']:
                value += f"\n  {row['data']} · {row['proposta']} · {row['id']} · {row['descricao'][:110]}"
        else:
            from decimal import Decimal
            value = 'R$ ' + format(Decimal(data['total_reais']),',.2f').translate(str.maketrans(',.','.,'))
        lines.append(f"• {labels[topic]} — {value}")
    lines.append('Os registros podem demorar a aparecer. Esta consulta não cobre discursos, comissões ou reuniões de gabinete.')
    if day:
        lines.append('Digite “mês” para ver o mês atual, incluindo despesas da cota.')
    return '\n'.join(lines)
