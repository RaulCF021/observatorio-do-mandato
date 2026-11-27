FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TZ=America/Sao_Paulo
COPY requirements.txt ./
COPY consulta_camara/requirements.txt consulta_camara/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY consulta_camara/ consulta_camara/
COPY server.py consulta_api.py ./
COPY *.html *.js *.css *.svg *.woff2 ./
COPY dm-sans-license.txt README.md ./
COPY public-data/ public-data/
USER 1000:1000
CMD ["python", "-m", "uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers", "--forwarded-allow-ips", "172.20.0.0/16"]
