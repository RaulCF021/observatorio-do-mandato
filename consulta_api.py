"""Adaptador do Observatório: rotas, configuração e armazenamento exclusivos."""
import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import APIRouter, HTTPException, Request
from pydantic import ValidationError

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv('OBS_CONSULTA_DATA_DIR', str(ROOT / 'var' / 'consulta'))).resolve()
# O motor mantém seus nomes internos, sem herdar diretórios do curso.
for key, value in {
    'CONSULTA_DATA_DIR': str(DATA / 'operacao'),
    'CONSULTA_CACHE_DIR': str(DATA / 'fontes'),
    'CONSULTA_ATTENDANCE_CACHE_DIR': str(DATA / 'frequencia'),
    'CONSULTA_OPENAI_KEY_FILE': os.getenv('OBS_OPENAI_KEY_FILE', str(DATA / 'unconfigured-key')),
    'CONSULTA_DAILY_LIMIT': os.getenv('OBS_CONSULTA_DAILY_LIMIT', '100'),
    'CONSULTA_IP_HOURLY_LIMIT': os.getenv('OBS_CONSULTA_IP_HOURLY_LIMIT', '20'),
}.items():
    os.environ[key] = value

from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
from consulta_camara.agente import Agent, build_graph
from consulta_camara.contratos import ChatRequest
from consulta_camara.ferramentas import CamaraTools
from consulta_camara.modelos import configured_key
from consulta_camara.operacao import Operations, data_dir
from consulta_camara.publicacao import reserve
from consulta_camara.retencao import expire_sessions

router = APIRouter(prefix='/api/consulta', tags=['Conversa com a Câmara'])

@asynccontextmanager
async def lifespan(app):
    folder = data_dir()
    folder.mkdir(parents=True, exist_ok=True)
    ops = Operations(folder / 'metricas.sqlite')
    ops.purge()
    app.state.consulta_gate = asyncio.Semaphore(2)
    async with AsyncSqliteSaver.from_conn_string(str(folder / 'conversas.sqlite')) as saver:
        await saver.setup()
        await expire_sessions(saver)
        app.state.consulta_agent = Agent(build_graph(CamaraTools(), saver), ops)
        yield

@router.get('/health')
async def health():
    return {'status': 'ok', 'escopo': 'Câmara dos Deputados',
            'modelo_configurado': bool(configured_key() or os.getenv('MODELO_URL'))}

@router.post('/chat')
async def chat(request: Request):
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > 20000:
            raise HTTPException(413, 'Mensagem muito grande.')
    try:
        message = ChatRequest.model_validate_json(body)
    except (ValidationError, ValueError):
        raise HTTPException(422, 'Envie uma pergunta de 1 a 1200 caracteres e uma sessão válida.')
    if os.getenv('OBS_CONSULTA_REQUIRE_AI', '1') == '1' and not (configured_key() or os.getenv('MODELO_URL')):
        raise HTTPException(503, 'O modelo de IA ainda não está configurado neste Observatório.')
    if not await asyncio.to_thread(reserve, request.client.host if request.client else 'unknown'):
        raise HTTPException(429, 'Limite de consultas atingido. Tente mais tarde.', headers={'Retry-After': '3600'})
    gate = request.app.state.consulta_gate
    try:
        await asyncio.wait_for(gate.acquire(), timeout=1)
    except TimeoutError:
        raise HTTPException(503, 'Chat ocupado. Tente novamente em instantes.')
    try:
        return await request.app.state.consulta_agent.chat(message)
    except Exception as exc:
        raise HTTPException(503, 'Não foi possível concluir a consulta. Tente novamente.') from exc
    finally:
        gate.release()
