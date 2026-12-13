# Portfólio — User Data para AWS EC2

Arquivo: `user-data.sh`
Em `deploy/aws`, execute `wc -c user-data.sh`. Limite de 16.384 bytes.

## 1. Implantação em instância EC2 nova (Ubuntu Server 24.04 LTS)

### No console AWS:

1. Iniciar instância **Ubuntu Server 24.04 LTS**.
2. Na etapa **Advanced details**, expandir **User data**.
3. Colar o conteúdo do arquivo `user-data.sh`.
4. Finalizar a criação da instância.

### Pós-implantação:

- Acesse o IP público da instância em um navegador: `http://<IP-publico>/`
- Deve aparecer a página temporária de boas-vindas.
- O Docker e o Nginx serão inicializados automaticamente pelo script; aguarde alguns minutos para conclusão.
- O controle de entrada de rede é de responsabilidade do **Security Group** da instância EC2.
- O reverse proxy pode ser ativado pelo IP público antes do domínio; HTTPS requer domínio configurado.

## 2. Injeção em instância já existente

Em `deploy/aws`, defina `CHAVE` com o caminho da chave privada e `IP` com o IP público da EC2.

```bash
(
set -euo pipefail
# Diretório temporário exclusivo do usuário ubuntu na instância EC2
TEMP_DIR=$(ssh -i "$CHAVE" "ubuntu@$IP" 'mktemp -d /tmp/portifolio.XXXXXXXX')

# Transferir o script para a instância
scp -i "$CHAVE" user-data.sh \
  "ubuntu@$IP:$TEMP_DIR/user-data.sh"

ssh -i "$CHAVE" "ubuntu@$IP" \
  "sudo bash '$TEMP_DIR/user-data.sh'"

# Limpar diretório temporário
ssh -i "$CHAVE" "ubuntu@$IP" "rm -- '$TEMP_DIR/user-data.sh' && rmdir -- '$TEMP_DIR'"
)
```

Após a injeção, os logs podem ser vistos com:

```bash
sudo tail -n 100 /var/log/user-data.log
```

## 3. Diagnóstico e verificação de serviços

### Logs do User Data

```bash
sudo cloud-init status --long
sudo tail -n 100 /var/log/cloud-init-output.log
```

### Status dos serviços

```bash
# Docker
sudo systemctl status docker
sudo docker ps
sudo docker compose version
certbot --version

# Nginx
sudo systemctl status nginx
sudo nginx -t

# Verificar se o contêiner está em execução
sudo docker ps --format "table {{.Names}}\t{{.Status}}"
```

### Acessos

- Página temporária / health check (HTTP, porta 80): `http://<IP-publico>/health`
- SSH: `ssh -i <chave> ubuntu@<IP-publico>`

### Testes rápidos

```bash
# Verificar se a porta 80 está ouvindo
ss -tlnp | grep ':80 '

# Verificar contêineres Docker
sudo docker ps --format "table {{.Names}}\t{{.Status}}"

# Testar endpoint de saúde
curl -fsS http://127.0.0.1/health
```

## 4. Primeiro deploy

Na raiz local do projeto, com CHAVE e IP definidos, envie os arquivos via SSH e faça o build remoto.

```bash
(
set -euo pipefail
TEMP_DIR=$(ssh -i "$CHAVE" "ubuntu@$IP" \
  'mktemp -d /tmp/portifolio.XXXXXXXX')

tar -czf - Dockerfile .dockerignore requirements.txt \
  CORE/*.py APP/*.html APP/app.js APP/styles.css \
  APP/links.json APP/fonts/PressStart2P.ttf APP/fonts/OFL.txt |
  ssh -i "$CHAVE" "ubuntu@$IP" \
    "tar -xzf - -C '$TEMP_DIR'"

ssh -i "$CHAVE" "ubuntu@$IP" "
  set -e
  sudo install -d -m 0755 /opt/portifolio
  sudo cp -R '$TEMP_DIR/.' /opt/portifolio/
  cd /opt/portifolio
  sudo docker build -t portifolio-local .
"
)
```

Na EC2, após o build, inicie o contêiner.

```bash
sudo docker run -d \
  --name portifolio-app \
  --restart unless-stopped \
  --read-only \
  -p 127.0.0.1:8000:8000 \
  portifolio-local
```

## 5. Proxy HTTP pelo IP

Na EC2, teste a aplicação antes de trocar o link. Em caso de falha, não prossiga.

```bash
(
set -e
curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8000/
SITE=/etc/nginx/sites-enabled/portifolio
test -L "$SITE"
DESTINO_ANTERIOR=$(readlink -f "$SITE")
sudo ln -sfn /etc/nginx/sites-available/portifolio-proxy "$SITE"
if ! sudo nginx -t || ! sudo systemctl reload nginx; then
  sudo ln -sfn "$DESTINO_ANTERIOR" "$SITE"
  sudo nginx -t && sudo systemctl reload nginx
  exit 1
fi
)
```

Confira o portfólio pelo IP público em HTTP antes de configurar o domínio.

## 6. HTTPS após configurar o DNS

Na EC2, abra `sudoedit /etc/nginx/sites-available/portifolio-proxy`.
Troque `server_name _;` por `server_name exemplo.com;`. Use seu domínio real no arquivo e no comando.

```bash
sudo nginx -t && sudo systemctl reload nginx && sudo certbot --nginx -d exemplo.com
```

## 7. Security Group

Restrinja SSH (22) ao IP administrativo. Permita HTTP (80) e HTTPS (443). Mantenha 8000, 8081 e 8082 sem acesso público.
