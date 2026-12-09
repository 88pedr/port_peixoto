FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Usuário sem privilégios para execução
RUN useradd --create-home --shell /usr/sbin/nologin appuser

# Dependências (camada separada para cache de build)
COPY requirements.txt ./
RUN python -m pip install --upgrade pip && \
    python -m pip install --no-cache-dir -r requirements.txt

# Apenas os arquivos necessários para servir frontend + API
COPY backend ./backend
COPY static ./static

# Garante que o usuário de execução possa ler os arquivos
RUN chown -R appuser:appuser /app

USER appuser

# Porta padrão local; em hospedagem a plataforma fornece PORT
EXPOSE 8000

# Aceita a porta fornecida pela hospedagem (PORT) e escuta em 0.0.0.0
CMD ["sh", "-c", "python -m uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
