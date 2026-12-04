# AgriConnect (FarmX) — 3-Command Shellbox Deployment (`ssh -A`)

> **Recommended Automated Workflow:** For Ansible Vault secret encryption, `rsync` deployment of private local repos, and idempotent `systemctl` service management, see [`ANSIBLE_DEPLOYMENT_GUIDE.md`](./ANSIBLE_DEPLOYMENT_GUIDE.md) and [`farmx-demo/ansible/README.md`](../ansible/README.md). The commands below document the manual `ssh -A` + `oci-files.tar.gz` fallback method.

Full deployment of the **FarmX + Disease API** stack onto a **Shellbox.dev** MicroVM from your local machine using `ssh -A` (SSH agent forwarding), runtime secret injection, and `oci-files.tar.gz`.

---

## Prerequisites

- Stateless base OCI image already pushed to GHCR (`ghcr.io/<gh_user>/shellbox-agriconnect:base`) and prepared on Shellbox (`ssh -A shellbox.dev image prepare ghcr.io/<gh_user>/shellbox-agriconnect:base`).
- `oci-files.tar.gz` containing:
  ```text
  oci/
  ├── scripts/setup.sh
  ├── nginx/default.conf
  └── systemd/
      ├── advisory-fastapi.service
      └── agriconnect.service
  ```
- Public GitHub repositories cloned automatically by `setup.sh` (`main` branch):
  - `https://github.com/mwalikar15/farmx.git`
  - `https://github.com/mwalikar15/disease-api.git`

---

## Command 1: Create & Boot the Shellbox MicroVM

Replace `<gh_user>` with your lowercase GitHub username and `terrapulse` with your desired instance name:

```bash
ssh shellbox.dev create-from-oci terrapulse ghcr.io/<gh_user>/shellbox-agriconnect:base x1
```

---

## Command 2: Inject Runtime Secrets into `/etc/agriconnect/secrets/`

Replace the `<...>` placeholders with your actual credentials and run from your local terminal:

```bash
ssh -A terrapulse@shellbox.dev bash << 'EOF'
mkdir -p /etc/agriconnect/secrets
chown root:www-data /etc/agriconnect/secrets
chmod 0750 /etc/agriconnect/secrets

cat << 'JSON' > /etc/agriconnect/secrets/gee_service_account.json
{
  "type": "service_account",
  "project_id": "<GEE_PROJECT>",
  "private_key_id": "<PRIVATE_KEY_ID>",
  "private_key": "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n",
  "client_email": "<CLIENT_EMAIL>",
  "client_id": "<CLIENT_ID>",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token",
  "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
  "client_x509_cert_url": "<CLIENT_X509_CERT_URL>",
  "universe_domain": "googleapis.com"
}
JSON

cat << 'ENV' > /etc/agriconnect/secrets/advisory.env
AGROMONITORING_API_KEY=<AGROMONITORING_API_KEY>
GROQ_API_KEY=<GROQ_API_KEY>
GEE_PROJECT=<GEE_PROJECT>
GEE_SERVICE_ACCOUNT_EMAIL=<CLIENT_EMAIL>
GEE_CREDENTIALS=/etc/agriconnect/secrets/gee_service_account.json
ENV

cat << 'ENV' > /etc/agriconnect/secrets/agriconnect.env
DATABASE_URL=postgresql://agriconnect:agriconnect123@127.0.0.1:5432/agriconnect
AGRO_API_URL=http://127.0.0.1:8000
ADVISORY_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_AGROMONITORING_BASE_URL=https://api.agromonitoring.com/agro/1.0
NEXT_PUBLIC_AGROMONITORING_APP_ID=<AGROMONITORING_API_KEY>
GEE_PROJECT=<GEE_PROJECT>
GEE_SERVICE_ACCOUNT_EMAIL=<CLIENT_EMAIL>
ENV

chown root:www-data /etc/agriconnect/secrets/*
chmod 0640 /etc/agriconnect/secrets/*
EOF
```

---

## Command 3: Copy `oci-files.tar.gz` and Run `setup.sh`

This clones `farmx` and `disease-api` (`main`), installs Python & Node.js packages, builds Next.js standalone, configures PostgreSQL 18 + PostGIS + schema/seed, installs Nginx & systemd units, and starts all services.

### Option A: Using `scp` (from your local repo root)

```bash
tar -czf oci-files.tar.gz oci && scp oci-files.tar.gz terrapulse@shellbox.dev:/tmp/ && ssh -A terrapulse@shellbox.dev "tar -xzf /tmp/oci-files.tar.gz -C /tmp && /tmp/oci/scripts/setup.sh --seed"
```

### Option B: Using `wget` (if `oci-files.tar.gz` is hosted at a URL)

```bash
ssh -A terrapulse@shellbox.dev "wget -qO /tmp/oci-files.tar.gz '<URL_TO_OCI_FILES_TAR_GZ>' && tar -xzf /tmp/oci-files.tar.gz -C /tmp && /tmp/oci/scripts/setup.sh --seed"
```

_(Omit `--seed` if you do not want to populate sample seed data.)_

---

## Post-Deployment Verification

```bash
ssh -A terrapulse@shellbox.dev "
  systemctl --no-pager --lines=0 status postgresql advisory-fastapi.service agriconnect.service nginx &&
  curl -I http://localhost/ &&
  curl -s http://localhost/api/crops/ | head -c 200 && echo '' &&
  curl -I http://localhost/advisory/docs
"
```
