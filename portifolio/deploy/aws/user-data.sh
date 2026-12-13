#!/bin/bash
set -Eeuo pipefail

# =============================================================================
# User Data para AWS EC2 - Ubuntu Server 24.04 LTS
# Portfólio Pedro Henrique Peixoto Cardoso
# =============================================================================
# Autônomo, idempotente e não interativo.
# Colar no campo "User data" no console AWS antes de iniciar a instância,
# ou injetar via cloud-init após o bootstrap.
#
# Limite: 16.384 bytes
# Não requer repositório público, credenciais incorporadas ou arquivos prévios.
# A porta 8081 NÃO é liberada pelo script — controle pelo Security Group AWS.
# =============================================================================

# --- Trap para capturar falhas com número da linha ---
set -Eeuo pipefail
trap 'rc=$?; log "ERRO na linha ${LINENO}, código ${rc}" >&2; exit "$rc"' ERR

# --- Configurações ---
APP_DIR="/opt/portifolio"
PORT_HTTP=80
PORT_APP=8000
# A porta 8081 é preservada para serviço local, NÃO configurada aqui.
# Controle de entrada deve ser feito pelo Security Group da EC2.
DOMAIN=""
EMAIL=""

# --- Função de log estruturado ---
log() {
    logger -t user-data "[$(date --rfc-3339=seconds)] $*"
    echo "[$(date --rfc-3339=seconds)] $*" >> /var/log/user-data.log
}

# --- Função: instalação de pacotes (idempotente, sem 2>/dev/null) ---
ensure_pkg() {
    if ! dpkg -s "$1" >/dev/null 2>&1; then
        log "Instalando pacote: $1"
        export DEBIAN_FRONTEND=noninteractive
        if ! apt-get install -y --no-install-recommends "$1"; then
            log "FALHA CRÍTICA: não foi possível instalar $1"
            exit 1
        fi
    else
        log "Pacote já instalado: $1"
    fi
}

# --- Função: diretórios ---
ensure_dir() {
    if [ ! -d "$1" ]; then
        log "Criando diretório: $1"
        mkdir -p "$1"
    else
        log "Diretório já existe: $1"
    fi
}

# --- Etapa 1: Configuração non-interativa e trap ---
log "Iniciando User Data - Configuração non-interativa Ubuntu 24.04 LTS"

# --- Etapa 2: Chave GPG do Docker (procedimento oficial idempotente) ---
export DEBIAN_FRONTEND=noninteractive
apt-get update --error-on=any
apt-get install -y --no-install-recommends ca-certificates curl
install -d -m 0755 /etc/apt/keyrings

if [ ! -s /etc/apt/keyrings/docker.asc ]; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
        -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
    log "Chave GPG do Docker instalada em /etc/apt/keyrings/docker.asc"
else
    log "Chave GPG do Docker já presente em /etc/apt/keyrings/docker.asc"
fi

# --- Etapa 3: Repositórios Docker ---
log "Configurando repositório Docker oficial"
export DEBIAN_FRONTEND=noninteractive
ARCH=$(dpkg --print-architecture)
. /etc/os-release
CODE_NAME="${UBUNTU_CODENAME:-$VERSION_CODENAME}"
echo "deb [arch=$ARCH signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $CODE_NAME stable" | tee /etc/apt/sources.list.d/docker.list >/dev/null

apt-get update --error-on=any

# --- Etapa 4: Docker Engine, plugin compose e buildx ---
log "Instalando Docker Engine, plugin compose e buildx"
ensure_pkg docker-ce
ensure_pkg docker-ce-cli
ensure_pkg containerd.io
ensure_pkg docker-buildx-plugin
ensure_pkg docker-compose-plugin
ensure_pkg python3-certbot-nginx

# --- Etapa 5: Nginx, Certbot e logrotate ---
log "Instalando Nginx, Certbot e logrotate"
ensure_pkg nginx
ensure_pkg certbot
ensure_pkg logrotate

# --- Etapa 6: Diretórios da aplicação ---
ensure_dir "$APP_DIR"
install -d -m 0755 /var/www/portifolio-inicial
ensure_dir "$APP_DIR/logs"
ensure_dir "$APP_DIR/static"
ensure_dir "$APP_DIR/config"

# --- Etapa 7: Página temporária HTTP ---
log "Criando página temporária de boas-vindas"
cat > /var/www/portifolio-inicial/index.html << 'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Portfólio Pedro Henrique - EC2</title>
</head>
<body>
  <div style="max-width:600px;margin:40px auto;text-align:center;">
    <h1>Servidor AWS EC2 ✓</h1>
    <p>O servidor está pronto para receber o portfólio.</p>
    <p>Status: Acesso HTTP disponível. Configure domínio e HTTPS para produção.</p>
    <br>
    <a href="/health" style="display:inline-block;padding:10px 20px;background:#7df9a6;color:#000;border-radius:4px;text-decoration:none;">Status Health</a>
  </div>
</body>
</html>
HTML

# --- Etapa 8: Configuração do Nginx ---
log "Configurando Nginx - página temporária e proxy para aplicação"
# Configuração de página temporária (só cria se não existir)
if [ ! -f /etc/nginx/sites-available/portifolio-inicial ]; then
    cat > /etc/nginx/sites-available/portifolio-inicial << 'NGNEOF-INICIAL'
server {
    listen 80;
    server_name _;

    # Localização da página temporária (servida diretamente do diretório dedicado)
    location / {
        root /var/www/portifolio-inicial;
        try_files /index.html /health =204;
    }

    # Health check simples
    location = /health {
        default_type text/plain;
        return 200 "healthy";
    }
}
NGNEOF-INICIAL
    log "Arquivo portifolio-inicial criado pela primeira vez"
else
    log "Arquivo portifolio-inicial já existe - preservando configuração"
fi

# Configuração de proxy para aplicação (só cria se não existir)
if [ ! -f /etc/nginx/sites-available/portifolio-proxy ]; then
    cat > /etc/nginx/sites-available/portifolio-proxy << 'NGNEOF-PROXY'
server {
    listen 80;
    server_name _;

    # Proxy para aplicação FastAPI (ativar após deploy)
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGNEOF-PROXY
    log "Arquivo portifolio-proxy criado pela primeira vez"
else
    log "Arquivo portifolio-proxy já existe - preservando configuração"
fi

# Ativação condicional da página temporária
# Só ativa na instalação inicial, preservando proxy e HTTPS existentes nas reexecuções
SITE=/etc/nginx/sites-enabled/portifolio
INICIAL=/etc/nginx/sites-available/portifolio-inicial
DEFAULT=/etc/nginx/sites-enabled/default

if [[ ! -e "$SITE" && ! -L "$SITE" ]]; then
    if [[ -L "$DEFAULT" ]] &&
       [[ "$(readlink -f "$DEFAULT")" == /etc/nginx/sites-available/default ]]; then
        rm "$DEFAULT"
    fi
    ln -s "$INICIAL" "$SITE"
    log "Página temporária ativada"
else
    log "Configuração existente preservada"
fi

# Validar configuração Nginx (sem Configuração validada)
nginx -t
systemctl enable --now docker nginx
systemctl reload nginx || { log "ERRO: falha ao recarregar Nginx"; exit 1; }

# --- Etapa 9: Validação HTTP ---
log "Validando acesso HTTP inicial"
# Validação condicional: só verifica conteúdo quando o site temporário estiver ativo
if [[ ! -e "$SITE" && ! -L "$SITE" ]] || [[ "$(readlink -f "$SITE")" == "$INICIAL" ]]; then
    PAGE=$(curl -fsS --retry 5 --retry-connrefused \
        http://127.0.0.1/)
    HEALTH=$(curl -fsS --retry 5 --retry-connrefused \
        http://127.0.0.1/health)

    grep -Fq 'Servidor AWS EC2' <<< "$PAGE"
    test "$HEALTH" = "healthy"
    log "Página temporária e endpoint de saúde validados"
fi

# --- Etapa 9: Rotação de logs do User Data ---
log "Configurando rotação de logs do User Data"
cat > /etc/logrotate.d/user-data << 'LOGEOF'
/var/log/user-data.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
    create 0644 root root
}
LOGEOF
chmod 0644 /etc/logrotate.d/user-data || { log "ERRO: falha ao ajustar permissões do logrotate"; exit 1; }

# --- Etapa 10: Registro cloud-init e diagnóstico ---
log "User Data concluído com sucesso"

ATIVO=$(readlink -f "$SITE")
log "Nginx ativo em $ATIVO"
if [[ "$ATIVO" == "$INICIAL" ]]; then
    log "Página temporária HTTP validada. Após o deploy, teste o proxy pelo IP."
fi
log "Para HTTPS, configure o domínio antes de solicitar o certificado."
echo "Logs em /var/log/user-data.log"
