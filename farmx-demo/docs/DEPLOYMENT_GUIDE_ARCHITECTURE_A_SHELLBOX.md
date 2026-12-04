# AgriConnect Deployment Guide — Architecture A: Shellbox.dev

## Deployment Model: Container-as-Machine (Firecracker MicroVM with systemd)

> **Updated Automated Workflow:** To deploy with **Ansible Vault** secrets, **`rsync`** from local private repos, and automated `systemctl` provisioning without GitLab deploy keys, see [`ANSIBLE_DEPLOYMENT_GUIDE.md`](./ANSIBLE_DEPLOYMENT_GUIDE.md) and [`farmx-demo/ansible/README.md`](../ansible/README.md). Sections below remain as architecture reference for the base OCI image and manual `setup.sh` flow.

---

## Table of Contents
0. [Stateless Base Image + `setup.sh` Workflow](#0-stateless-base-image--setupsh-workflow)
1. [Overview & Architectural Mental Model](#1-overview--architectural-mental-model)
2. [Prerequisites & System Requirements](#2-prerequisites--system-requirements)
3. [Repository Structure](#3-repository-structure)
4. [Step-by-Step Base Image Construction](#4-step-by-step-base-image-construction)
5. [Local Pre-Flight Validation](#5-local-pre-flight-validation)
6. [Publishing Base Image to GitHub Container Registry (GHCR)](#6-publishing-base-image-to-github-container-registry-ghcr)
7. [Deploying, Booting & Provisioning on Shellbox.dev](#7-deploying-booting--provisioning-on-shellboxdev)
   - [Step 7.3: Generate & Copy Shellbox Public SSH Key to GitLab](#step-73-generate--copy-shellbox-public-ssh-key-to-gitlab)
8. [Runtime Secrets Injection on the MicroVM](#8-runtime-secrets-injection-on-the-microvm)
9. [Post-Boot Verification & Health Checks](#9-post-boot-verification--health-checks)
10. [Troubleshooting & Maintenance Runbook](#10-troubleshooting--maintenance-runbook)
11. [OCI Image Size & Provisioning Optimization Notes](#11-oci-image-size--provisioning-optimization-notes)

---

## 0. Stateless Base Image + `setup.sh` Workflow

`Dockerfile.shellbox` builds a **stateless base software stack** OCI image containing only:
- Ubuntu 24.04 + `systemd` (`PID 1`) + `nginx` + `git` + `openssh-client`
- PostgreSQL 18 + PostGIS 3
- Node.js 24 (`npm`) + Python 3.12 (`pip3`)

Once a container or Shellbox MicroVM instance is booted from that base image:
1. Generate an SSH key inside the Shellbox instance and add its public key (`~/.ssh/id_ed25519.pub`) to your GitLab repositories as a **Deploy Key**.
2. Clone `git@gitlab.com:mwalikar15/agriconnect.git` (branch `agriconnect-oci-container-compitable`) into `/var/www/agriconnect` and run `/var/www/agriconnect/oci/code/setup.sh`, which also clones `git@gitlab.com:mwalikar15/disease-pest-pop-imd-advisory-api-v3.git`, installs Python/Node dependencies, builds the Next.js standalone bundle, installs Nginx & systemd configs from `oci/`, creates the `agriconnect` PostGIS database/schema, and starts all services:

```bash
# 1. Build the stateless base stack image
docker build --platform linux/amd64 -t ghcr.io/<gh_user>/shellbox-agriconnect:base -f Dockerfile.shellbox .

# 2. On the booted Shellbox MicroVM: generate SSH key, copy public key, and add to GitLab Deploy Keys
ssh agri-prod-01@shellbox.dev
mkdir -p ~/.ssh && chmod 700 ~/.ssh
ssh-keygen -t ed25519 -C "shellbox-agriconnect" -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub   # Copy this output -> add to both GitLab repos (Settings -> Repository -> Deploy keys)

# Verify GitLab SSH auth before cloning (see Step 7.3 for full UI steps)
ssh-keyscan -H gitlab.com >> ~/.ssh/known_hosts
ssh -T git@gitlab.com

# 3. Create runtime secrets in /etc/agriconnect/secrets/ BEFORE running setup.sh (see Section 8)
#    (advisory-fastapi.service requires GEE_CREDENTIALS/GEE_PROJECT at startup)

# 4. On the Shellbox MicroVM, clone agriconnect (branch agriconnect-oci-container-compitable) and run oci/code/setup.sh
git clone -b agriconnect-oci-container-compitable git@gitlab.com:mwalikar15/agriconnect.git /var/www/agriconnect
/var/www/agriconnect/oci/code/setup.sh        # add --seed for sample data
```

---

## 1. Overview & Architectural Mental Model

In **Architecture A (Container-as-Machine)**, the OCI container image is not executed by a Docker daemon. Instead, **Shellbox.dev** takes the uncompressed ext4 filesystem layers from your **stateless base stack OCI image** (`Dockerfile.shellbox`) and boots it as the root block device (`/dev/vda`) of a dedicated **Firecracker MicroVM**. Once booted, after adding the MicroVM's SSH public key to GitLab, `oci/code/setup.sh` (from `agriconnect`) clones the application repositories and provisions Python/Node dependencies, Nginx & systemd configuration, PostgreSQL/PostGIS schemas, and runtime secrets.

```
[GitHub Container Registry (GHCR)]
     (Stateless Base Stack OCI)
               │
               ▼
   [Shellbox MicroVM Host] ──► Boots Linux kernel + /sbin/init (systemd PID 1)
               │
               ▼  (Provisioned post-boot via oci/code/setup.sh)
   ┌───────────┼───────────────┬──────────────────────────┐
   ▼           ▼               ▼                          ▼
nginx      postgresql   advisory-fastapi.service   agriconnect.service
(Port 80)  (Port 5432)     (FastAPI on :8000)        (Next.js on :3000)
   │           ▲               ▲                          │
   └───────────┴───────────────┴──────── 127.0.0.1 ───────┘
          (Internal Loopback + / & /advisory/ Proxy)
```

### Key Technical Invariants:
1. **`systemd` is PID 1:** The microVM boots via `/sbin/init` (symlinked to `systemd`). All services are managed via systemd units, **not** Docker `CMD` or `ENTRYPOINT`.
2. **Stateless Base Image:** `Dockerfile.shellbox` bundles **only** Ubuntu 24.04, `systemd`, `nginx`, `git`, `openssh-client`, PostgreSQL 18 + PostGIS 3, Node.js 24, and Python 3.12 (`pip3`) — zero app code, zero app databases, and zero secrets.
3. **Post-Boot Provisioning (`setup.sh`):** Once an instance is running and authorized on GitLab via Deploy Key, `setup.sh` clones `disease-pest-pop-imd-advisory-api-v3` and `agriconnect`, installs dependencies, builds the Next.js standalone bundle, installs Nginx & systemd units, initializes the database, and starts services.
4. **Unified Single-Machine Appliance:** Nginx (`:80`), PostgreSQL 18 (`:5432`), the ICAR PoP Advisory FastAPI API (`:8000`), and the AgriConnect Next.js frontend (`:3000`) communicate over loopback (`127.0.0.1`).
5. **Zero Embedded Secrets:** API keys and production database passwords are injected at runtime into `/etc/agriconnect/secrets/` (`0640 root:www-data`).

---

## 2. Prerequisites & System Requirements

### Host Build Machine:
* **Operating System:** Linux (Ubuntu/Debian recommended) or macOS with Docker Desktop.
* **Architecture:** Must target `linux/amd64` (Firecracker microVMs on Shellbox are x86_64).
* **Docker Engine:** Docker 24.0+ with Buildx installed.
* **GitHub Account:** With a Personal Access Token (classic) having the `write:packages` scope.
* **Shellbox Account:** SSH key authorized with `shellbox.dev`.

### Target MicroVM Sizing (Shellbox):
* **vCPU:** 2 vCPUs minimum.
* **Memory:** 2 GB RAM minimum (combined stack consumes ~700 MB idle).
* **Disk:** 10 GB rootfs minimum.

---

## 3. Repository Structure

### Base Stack Repo (`agriconnect-shellbox`)
```
agriconnect-shellbox/
├── Dockerfile.shellbox                           # Stateless base software stack image
├── DEPLOYMENT_GUIDE_ARCHITECTURE_A_SHELLBOX.md   # Architecture A deployment guide
├── .dockerignore                                 # Keeps Docker build context minimal
└── .gitignore
```

### Runtime OCI Config & Code Layout (`agriconnect` branch `agriconnect-oci-container-compitable`)
Inside `git@gitlab.com:mwalikar15/agriconnect.git` (`agriconnect-oci-container-compitable` branch), the Shellbox runtime configs and setup script live under `oci/`:
```
agriconnect/                                      # Cloned to /var/www/agriconnect
├── oci/
│   ├── systemd/
│   │   ├── agriconnect.service                   # Next.js standalone systemd unit
│   │   └── advisory-fastapi.service              # Uvicorn FastAPI systemd unit
│   ├── nginx/
│   │   └── default.conf                          # Reverse proxy (/ -> :3000, /advisory/ -> :8000)
│   └── code/
│       └── setup.sh                              # Instance provisioning script
├── package.json
├── next.config.mjs
├── scripts/setup-db.js & seed.js
└── ...
```

`disease-pest-pop-imd-advisory-api-v3` (`git@gitlab.com:mwalikar15/disease-pest-pop-imd-advisory-api-v3.git`) is cloned by `setup.sh` to `/var/www/advisory-api`.

Because `Dockerfile.shellbox` builds only the stateless OS/database/runtime stack, you do **not** need to rebuild the Docker image when application code, configs, or dependencies change—re-run `/var/www/agriconnect/oci/code/setup.sh` on the running instance instead.

---

## 4. Step-by-Step Base Image Construction

### Step 4.1: Review `Dockerfile.shellbox`

`Dockerfile.shellbox` installs only the core OS, `systemd`, `nginx`, `postgresql-18` + `postgresql-18-postgis-3`, `nodejs` 24, and `python3` + `python3-pip` (keeping `STOPSIGNAL SIGRTMIN+3` for Firecracker/systemd shutdown):

```dockerfile
FROM ubuntu:24.04 AS runtime-rootfs

ENV DEBIAN_FRONTEND=noninteractive
ENV NODE_ENV=production
ENV PYTHONUNBUFFERED=1

# Layer 1: Base Operating System, Init Infrastructure & Web Proxy
RUN apt-get update && apt-get install -y --no-install-recommends \
    systemd systemd-sysv dbus ca-certificates curl git gnupg libgomp1 nginx openssh-client screen \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/* /usr/share/doc/* /usr/share/man/* /usr/share/locale/*

# Layer 2: Core Software Stack (PostgreSQL 18 + PostGIS 3 + Node.js 24 + Python 3.12)
RUN install -d -m 0755 /etc/apt/keyrings && \
    curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | \
      gpg --dearmor --yes -o /etc/apt/keyrings/postgresql.gpg && \
    chmod 0644 /etc/apt/keyrings/postgresql.gpg && \
    echo "deb [signed-by=/etc/apt/keyrings/postgresql.gpg] https://apt.postgresql.org/pub/repos/apt noble-pgdg main" \
      > /etc/apt/sources.list.d/pgdg.list && \
    curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && \
    apt-get update && apt-get install -y --no-install-recommends \
      postgresql-18 postgresql-client-18 postgresql-18-postgis-3 \
      nodejs python3 python3-pip \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/* /usr/share/doc/* /usr/share/man/* /usr/share/locale/*

STOPSIGNAL SIGRTMIN+3
```

### Step 4.2: Build the Stateless Base Image Locally

```bash
cd ~/code/gitlab/agriconnect-shellbox
docker build --platform linux/amd64 \
  -t ghcr.io/<gh_user>/shellbox-agriconnect:latest \
  -t ghcr.io/<gh_user>/shellbox-agriconnect:base \
  -f Dockerfile.shellbox .
```

### Step 4.3: What `setup.sh` Installs on the Running Instance

When `setup.sh` runs against a booted container or MicroVM, it:
1. Creates `/etc/agriconnect/secrets` (`0750 root:www-data`), `/var/www`, `/var/www/vhosts/htdocs`, and trusts `gitlab.com` in `/root/.ssh/known_hosts`.
2. Clones (or fetches/pulls on re-runs) `git@gitlab.com:mwalikar15/disease-pest-pop-imd-advisory-api-v3.git` → `/var/www/advisory-api` and `git@gitlab.com:mwalikar15/agriconnect.git` (default branch: `agriconnect-oci-container-compitable`) → `/var/www/agriconnect` (optionally honoring `ADVISORY_BRANCH` and `AGRICONNECT_BRANCH`).
3. Installs Python packages (`pip3 install --no-cache-dir --break-system-packages -r requirements.txt`) and builds AgriConnect (`npm ci --legacy-peer-deps && npm run build` with `output: "standalone"`).
4. Installs `oci/nginx/default.conf` → `/etc/nginx/sites-available/default` (proxying `/` → `127.0.0.1:3000` and `/advisory/` → `127.0.0.1:8000`) and validates with `nginx -t`.
5. Installs `oci/systemd/advisory-fastapi.service` and `oci/systemd/agriconnect.service` (which loads `/etc/agriconnect/secrets/agriconnect.env` and `/var/www/agriconnect/.env.local`, and runs `node /var/www/agriconnect/.next/standalone/server.js`).
6. Idempotently creates the `agriconnect` PostgreSQL user & database, enables `postgis`, runs `npm run setup-db` (and `npm run seed` if `--seed` is passed), and enables/restarts all services.

---

## 5. Local Pre-Flight Validation

Before publishing to GHCR, boot a local systemd container from the stateless base image and run `oci/code/setup.sh` inside it:

### 1. Start a Stateless Base Container (systemd PID 1)

```bash
docker run -d \
  --name agriconnect-local-test \
  --privileged \
  --cgroupns=host \
  -v /sys/fs/cgroup:/sys/fs/cgroup:rw \
  -p 8080:80 \
  -p 3000:3000 \
  -p 8000:8000 \
  ghcr.io/<gh_user>/shellbox-agriconnect:base \
  /sbin/init
```

> [!NOTE]
> Do **not** bind-mount `$HOME/.ssh:/root/.ssh:ro` as read-only—`ssh-keygen`, `ssh-keyscan`, and `setup.sh` (`chmod 700 /root/.ssh`) require `/root/.ssh` to be writable inside the container. If you previously created `agriconnect-local-test` with a `:ro` mount, remove and recreate it first (`docker rm -f agriconnect-local-test`).

### 2. Configure SSH Key & Provision Inside the Container

Either **generate a new key inside the container** (matches the Shellbox MicroVM flow in [Step 7.3](#step-73-generate--copy-shellbox-public-ssh-key-to-gitlab)):

```bash
docker exec -it agriconnect-local-test bash -c 'mkdir -p ~/.ssh && chmod 700 ~/.ssh && ssh-keygen -t ed25519 -C "shellbox-local-test" -f ~/.ssh/id_ed25519 -N "" && cat ~/.ssh/id_ed25519.pub'
# Copy the printed ssh-ed25519 key and add it to GitLab Deploy Keys
```

Or **copy your existing host SSH key** into the container (avoiding `:ro` mount):

```bash
docker cp ~/.ssh/. agriconnect-local-test:/root/.ssh/
docker exec agriconnect-local-test chown -R root:root /root/.ssh
```

Then load runtime secrets directly into `/etc/agriconnect/secrets/` via `docker exec` (see [Section 8](#8-runtime-secrets-injection-on-the-microvm)), clone `agriconnect`, and run `oci/code/setup.sh`:

```bash
# Load secrets directly into the running container (replace placeholder values)
docker exec -i agriconnect-local-test bash << 'EOF'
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
GEE_CREDENTIALS=/etc/agriconnect/secrets/gee_service_account.json
ENV

chmod 0640 /etc/agriconnect/secrets/*
chown root:www-data /etc/agriconnect/secrets/*
EOF

# Clone and run setup.sh
docker exec -it agriconnect-local-test bash -c 'ssh-keyscan -H gitlab.com >> ~/.ssh/known_hosts && git clone -b agriconnect-oci-container-compitable git@gitlab.com:mwalikar15/agriconnect.git /var/www/agriconnect && /var/www/agriconnect/oci/code/setup.sh --seed'
```

### 3. Verify Health Probes

```bash
# Check PostgreSQL PostGIS status
docker exec agriconnect-local-test \
  su - postgres -c "psql -d agriconnect -c 'SELECT PostGIS_Full_Version();'"

# Check Nginx reverse-proxy endpoints (port 8080 -> container port 80)
curl -I http://localhost:8080/
curl -I http://localhost:8080/advisory/docs
curl -s "http://localhost:8080/advisory/api/v1/alerts?lat=26.85&lon=80.95" | head -n 10

# Stop and clean up test container
docker stop agriconnect-local-test && docker rm agriconnect-local-test
```

---

## 6. Publishing Base Image to GitHub Container Registry (GHCR)

### Step 6.1: Authenticate with GHCR
```bash
export CR_PAT="ghp_your_github_personal_access_token"
echo "$CR_PAT" | docker login ghcr.io -u <gh_user> --password-stdin
unset CR_PAT
```

### Step 6.2: Push Base Image
```bash
docker push ghcr.io/<gh_user>/shellbox-agriconnect:latest
docker push ghcr.io/<gh_user>/shellbox-agriconnect:base
```

### Step 6.3: Set Package Visibility to Public
> [!IMPORTANT]
> Shellbox microVM nodes pull container images unauthenticated.
1. Open your browser and navigate to: `https://github.com/<gh_user>?tab=packages`
2. Select **`shellbox-agriconnect`**.
3. Under **Package settings** $\rightarrow$ scroll to **Danger Zone** $\rightarrow$ click **Change visibility**.
4. Select **Public** and confirm.

---

## 7. Deploying, Booting & Provisioning on Shellbox.dev

From your local machine, boot the stateless base image on Shellbox, then provision it with `setup.sh`:

### Step 7.1: Prepare OCI Rootfs
Instruct Shellbox to pull the stateless base image from GHCR and unpack it into a Firecracker block device:
```bash
ssh shellbox.dev image prepare ghcr.io/<gh_user>/shellbox-agriconnect:base
```

### Step 7.2: Create and Launch MicroVM
```bash
ssh shellbox.dev create-from-oci agri-prod-01 ghcr.io/<gh_user>/shellbox-agriconnect:base
```

### Step 7.3: Generate & Copy Shellbox Public SSH Key to GitLab

Connect to the running Shellbox MicroVM, generate (or inspect) an Ed25519 SSH keypair inside the container, copy its public key, and register it in GitLab so `setup.sh` can clone both repositories over SSH:

```bash
# 1. Connect to the Shellbox MicroVM
ssh agri-prod-01@shellbox.dev

# 2. Generate SSH keypair inside the container (skip if ~/.ssh/id_ed25519.pub already exists)
mkdir -p ~/.ssh && chmod 700 ~/.ssh
ssh-keygen -t ed25519 -C "shellbox-agriconnect" -f ~/.ssh/id_ed25519 -N ""

# 3. Print the public SSH key to copy
cat ~/.ssh/id_ed25519.pub
```

*(Tip: From your local workstation, you can also fetch or copy the key directly into your clipboard without manual terminal selection:)*
```bash
# Print from local machine
ssh agri-prod-01@shellbox.dev "cat ~/.ssh/id_ed25519.pub"

# Or copy to clipboard (Linux X11 / macOS)
ssh agri-prod-01@shellbox.dev "cat ~/.ssh/id_ed25519.pub" | xclip -selection clipboard   # Linux
# ssh agri-prod-01@shellbox.dev "cat ~/.ssh/id_ed25519.pub" | pbcopy                   # macOS
```

#### Add the Copied Public Key to GitLab

**Option A — Per-Repo Deploy Keys (Recommended, Read-Only):**
1. **AgriConnect repo:** Open `https://gitlab.com/mwalikar15/agriconnect/-/settings/repository#js-deploy-keys-settings`
   - Expand **Deploy keys** → click **Add new key**.
   - **Title:** `shellbox-agri-prod-01`
   - **Key:** paste the `ssh-ed25519 ...` public key copied above.
   - Leave **Grant write permissions to this key** unchecked (read-only) and click **Add key**.
2. **Advisory API repo:** Open `https://gitlab.com/mwalikar15/disease-pest-pop-imd-advisory-api-v3/-/settings/repository#js-deploy-keys-settings`
   - Expand **Deploy keys** → switch to **Privately accessible deploy keys** → click **Enable** next to `shellbox-agri-prod-01` (GitLab allows reusing the same deploy key across your projects).

**Option B — GitLab User Account SSH Key:**
- Open `https://gitlab.com/-/user_settings/ssh_keys` → **Add new key** → paste the copied `ssh-ed25519 ...` key if you want that MicroVM to access all repositories under your GitLab account.

Verify SSH connectivity to GitLab from inside the Shellbox MicroVM:

```bash
ssh-keyscan -H gitlab.com >> ~/.ssh/known_hosts
ssh -T git@gitlab.com
# Expected: Welcome to GitLab, @mwalikar15! (or deploy key authentication message)
```

### Step 7.4: Inject Secrets, Clone `agriconnect` (`agriconnect-oci-container-compitable`), and Run `oci/code/setup.sh`

> [!IMPORTANT]
> Inject `/etc/agriconnect/secrets/` ([Section 8](#8-runtime-secrets-injection-on-the-microvm)) **before** running `setup.sh` because `advisory-fastapi.service` (`satellite_api.py`) initializes Google Earth Engine on startup and will fail without `GEE_CREDENTIALS` and `GEE_PROJECT`.

Inside the Shellbox MicroVM:

```bash
# Clone agriconnect on branch agriconnect-oci-container-compitable
git clone -b agriconnect-oci-container-compitable git@gitlab.com:mwalikar15/agriconnect.git /var/www/agriconnect

# Run setup.sh from oci/code/ (pulls updates, clones advisory-api, installs deps, builds Next.js, sets up DB & services)
/var/www/agriconnect/oci/code/setup.sh        # or --seed

# Optional: override branches
# ADVISORY_BRANCH=pest-and-diseases-uttarpradesh-data-fix AGRICONNECT_BRANCH=agriconnect-oci-container-compitable /var/www/agriconnect/oci/code/setup.sh
```

---

## 8. Runtime Secrets Injection on the MicroVM

Because the stateless OCI base image is public on GHCR, production secrets and credentials must be injected dynamically into `/etc/agriconnect/secrets/` on the running microVM post-boot.

### 8.1 The Injection Architecture: File Structure & Permissions
On the microVM, three files are managed under `/etc/agriconnect/secrets/`:

| File | Purpose | Loaded By | Permissions |
|---|---|---|---|
| `/etc/agriconnect/secrets/gee_service_account.json` | Google Cloud Earth Engine private key JSON | `satellite_api.py` via `service_account.Credentials.from_service_account_file` | `0640 root:www-data` |
| `/etc/agriconnect/secrets/advisory.env` | API keys (`AGROMONITORING_API_KEY`, `GROQ_API_KEY`, `GEE_PROJECT`, etc.) | `advisory-fastapi.service` via `EnvironmentFile` | `0640 root:www-data` |
| `/etc/agriconnect/secrets/agriconnect.env` | Next.js production environment & `DATABASE_URL` | `agriconnect.service` via `EnvironmentFile` & `/var/www/agriconnect/.env.local` | `0640 root:www-data` |

> [!IMPORTANT]
> **POSIX Permissions Rule:**
> - Directory `/etc/agriconnect/secrets`: `chmod 0750` owned by `root:www-data`.
> - Secret files: `chmod 0640` owned by `root:www-data`.
> This allows systemd services running under unprivileged user `www-data` to read the credentials, while completely denying access to other non-root system users.

---

### Recommended Method: Direct `docker exec` / `ssh` Runtime Secret Injection

Create `/etc/agriconnect/secrets/{gee_service_account.json,advisory.env,agriconnect.env}` directly inside the running container or Shellbox MicroVM with `0640 root:www-data` permissions, symlink `.env.local` and `.env` if the repos are already cloned, and restart the services:

```bash
# For local Docker (systemd PID 1), use: docker exec -i agriconnect-local-test bash << 'EOF'
# For Shellbox MicroVM, use:            ssh agri-prod-01@shellbox.dev bash << 'EOF'
docker exec -i agriconnect-local-test bash << 'EOF'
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
GEE_CREDENTIALS=/etc/agriconnect/secrets/gee_service_account.json
ENV

chmod 0640 /etc/agriconnect/secrets/*
chown root:www-data /etc/agriconnect/secrets/*

if [ -d /var/www/agriconnect/.git ]; then
  ln -sf /etc/agriconnect/secrets/agriconnect.env /var/www/agriconnect/.env.local
fi
if [ -d /var/www/advisory-api/.git ]; then
  ln -sf /etc/agriconnect/secrets/advisory.env /var/www/advisory-api/.env
fi

if [ "$(cat /proc/1/comm 2>/dev/null)" = "systemd" ] && [ -f /etc/systemd/system/advisory-fastapi.service ]; then
  systemctl restart advisory-fastapi.service agriconnect.service
fi
EOF
```

---

### Alternative Method: Manual Injection via MicroVM Console

If you prefer logging into the microVM console (`ssh agri-prod-01@shellbox.dev`), follow these manual steps:

#### Step 8.2.1: Prepare Secrets Directory
```bash
mkdir -p /etc/agriconnect/secrets
chown -R root:www-data /etc/agriconnect/secrets
chmod 0750 /etc/agriconnect/secrets
```

#### Step 8.2.2: Create Earth Engine Service Account JSON Key
```bash
cat << 'EOF' > /etc/agriconnect/secrets/gee_service_account.json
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
EOF
```

#### Step 8.2.3: Create Advisory API Environment File
```bash
cat << 'EOF' > /etc/agriconnect/secrets/advisory.env
AGROMONITORING_API_KEY=<AGROMONITORING_API_KEY>
GROQ_API_KEY=<GROQ_API_KEY>
GEE_PROJECT=<GEE_PROJECT>
GEE_SERVICE_ACCOUNT_EMAIL=<CLIENT_EMAIL>
GEE_CREDENTIALS=/etc/agriconnect/secrets/gee_service_account.json
EOF
```

#### Step 8.2.4: Create AgriConnect Frontend Environment File
```bash
cat << 'EOF' > /etc/agriconnect/secrets/agriconnect.env
DATABASE_URL=postgresql://agriconnect:agriconnect123@127.0.0.1:5432/agriconnect
AGRO_API_URL=http://127.0.0.1:8000
ADVISORY_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_AGROMONITORING_BASE_URL=https://api.agromonitoring.com/agro/1.0
NEXT_PUBLIC_AGROMONITORING_APP_ID=<AGROMONITORING_API_KEY>
GEE_PROJECT=<GEE_PROJECT>
GEE_SERVICE_ACCOUNT_EMAIL=<CLIENT_EMAIL>
GEE_CREDENTIALS=/etc/agriconnect/secrets/gee_service_account.json
EOF

# Symlink to application directories so Next.js, FastAPI, and systemd read the same config
ln -sf /etc/agriconnect/secrets/agriconnect.env /var/www/agriconnect/.env.local
ln -sf /etc/agriconnect/secrets/advisory.env /var/www/advisory-api/.env
```

#### Step 8.2.5: Secure File Permissions & Restart
```bash
# Secure all secret files
chmod 0640 /etc/agriconnect/secrets/*
chown root:www-data /etc/agriconnect/secrets/*

# If PostgreSQL password was changed, update DB user
su - postgres -c "psql -c \"ALTER USER agriconnect WITH PASSWORD 'YOUR_SECURE_PROD_PASSWORD';\""

# Restart both application services
systemctl restart advisory-fastapi.service agriconnect.service
```

---

### 8.3 Important Gotcha: Testing Secrets in Local Docker vs Shellbox MicroVM

| Environment | PID 1 | Can you use `systemctl`? | How to Restart Services |
|---|---|---|---|
| **Shellbox.dev MicroVM** | `systemd` | **YES** | `systemctl restart advisory-fastapi.service agriconnect.service` |
| **Local Docker Container (`docker run`)** | `bash` | **NO** (`Failed to connect to bus`) | Use direct process restart: `pkill -f uvicorn` & `pkill -f next`, then re-export and launch |

If testing secrets in a local container where PID 1 is `bash`:
```bash
# 1. Start PostgreSQL and stop any old app processes
service postgresql start
pkill -f "uvicorn" 2>/dev/null || true
pkill -f "next-server\|\.next/standalone/server\.js" 2>/dev/null || true

# 2. Source secrets and start FastAPI in background
set -a && source /etc/agriconnect/secrets/advisory.env && set +a
/usr/local/bin/uvicorn main:app --app-dir /var/www/advisory-api --host 127.0.0.1 --port 8000 --workers 2 &

# 3. Start AgriConnect Next.js standalone server in background
set -a && source /etc/agriconnect/secrets/agriconnect.env && set +a
cd /var/www/agriconnect && PORT=3000 HOSTNAME=0.0.0.0 node .next/standalone/server.js &

# 4. Start or reload Nginx
nginx -t && (nginx -s reload 2>/dev/null || nginx)
```

---

### 8.4 Verifying Secret Injection
Check service logs and live endpoints:
```bash
# 1. Check Advisory FastAPI logs for Earth Engine authentication
journalctl -u advisory-fastapi.service -n 25 --no-pager
# Expected output:
#   🔄 Authenticating Earth Engine using Google OAuth2 Service Account...
#   ✅ Successfully authenticated Earth Engine via Service Account!
#   Application startup complete.

# 2. Test live NDVI tile URL endpoint (HTTP 200)
curl -s http://127.0.0.1:8000/api/ndvi-tile-url | jq .
# Expected output:
#   { "status": "Success", "tile_url": "https://earthengine.googleapis.com/v1/projects/..." }

# 3. Test Weather Alert endpoint (Agromonitoring key check)
curl -s "http://127.0.0.1:8000/api/v1/alerts?lat=26.85&lon=80.95" | jq .status

# 4. Test Next.js frontend
curl -I http://localhost:3000/
# Expected: HTTP/1.1 200 OK
```

---

## 9. Post-Boot Verification & Health Checks

Execute this validation runbook directly on the Shellbox microVM:

```bash
# 1. Verify PID 1 is systemd
ps -p 1 -o pid,comm,args
# Expected:
#   1 systemd /lib/systemd/systemd

# 2. Check service status
systemctl status postgresql.service advisory-fastapi.service agriconnect.service nginx.service --no-pager

# 3. Check loopback response of Advisory API
curl -s http://127.0.0.1:8000/api/v1/crops | head -c 120

# 4. Check response of Next.js frontend & Nginx reverse proxy
curl -I http://localhost:3000/
curl -I http://localhost/
curl -I http://localhost/advisory/docs
# Expected: HTTP/1.1 200 OK
```

---

## 10. Troubleshooting & Maintenance Runbook

### Issue 1: Services Fail to Start on MicroVM Boot
**Symptom:** `systemctl status agriconnect.service` shows `inactive (dead)` or `failed`.
**Action:**
```bash
# Check unit logs
journalctl -u agriconnect.service -b --no-pager -n 50
journalctl -u advisory-fastapi.service -b --no-pager -n 50
```

### Issue 2: PostgreSQL Fails with Stale Lock After Abrupt Restart
**Symptom:** PostgreSQL shows `Address already in use` or socket error.
**Action:**
```bash
rm -f /var/run/postgresql/.s.PGSQL.5432.lock
systemctl restart postgresql.service
```

### Issue 3: Updating Application Code Without Rebuilding the Base Image
With the stateless base image, you do not need to rebuild or re-push the OCI image when updating code, configs, or dependencies—re-run `/var/www/agriconnect/oci/code/setup.sh` on the MicroVM to pull the latest commits from GitLab, rebuild, and restart services:
```bash
/var/www/agriconnect/oci/code/setup.sh
```

---

## 11. OCI Image Size & Provisioning Optimization Notes

Because `Dockerfile.shellbox` builds the **`shellbox-agriconnect:base`** stateless software stack—containing **only** Ubuntu 24.04, `systemd`, `nginx`, `git`, `openssh-client`, PostgreSQL 18 + PostGIS 3, Node.js 24, and Python 3.12 (`pip3`)—all application code, Python/Node dependencies, Next.js build artifacts, and PostgreSQL databases are excluded from the OCI image and provisioned post-boot via `oci/code/setup.sh`.

### 11.1 `shellbox-agriconnect:base` Image vs. Post-Boot Provisioning

| Component | Where It Lives | Optimization Applied |
|---|---|---|
| **Ubuntu 24.04 Base** | `Dockerfile.shellbox` (`FROM`) | Minimal Linux rootfs required for Firecracker boot |
| **Layer 1: Init, Proxy & SSH/Git** | `Dockerfile.shellbox` (Layer 1) | `--no-install-recommends` for `systemd`, `systemd-sysv`, `dbus`, `nginx`, `git`, `openssh-client`, `curl`, `gnupg`, `ca-certificates`, `libgomp1`, `screen`; purges `/var/lib/apt/lists/*`, `/usr/share/doc/*`, `/usr/share/man/*`, `/usr/share/locale/*`, `/tmp/*` |
| **Layer 2: PostgreSQL 18 + PostGIS 3 + Node 24 + Python 3.12** | `Dockerfile.shellbox` (Layer 2) | `--no-install-recommends` for `postgresql-18`, `postgresql-client-18`, `postgresql-18-postgis-3`, `nodejs`, `python3`, `python3-pip`; omits `gcc` & `python3-dev`; purges apt lists, docs, man pages, and locales |
| **Advisory Python Dependencies** | MicroVM via `oci/code/setup.sh` | **0 MB in OCI image.** Installed post-boot with `--no-cache-dir --break-system-packages`; strips `googleapiclient/discovery_cache/documents`, `tests/`/`test/`/`testing/`, and `/root/.cache` |
| **AgriConnect Next.js Standalone** | MicroVM via `oci/code/setup.sh` | **0 MB in OCI image.** Built post-boot with `output: 'standalone'`, then removes root `node_modules/`, `/root/.npm`, and `.next/cache`, symlinking `./node_modules` → `.next/standalone/node_modules` |
| **PostgreSQL + PostGIS Database** | MicroVM via `oci/code/setup.sh` | **0 MB in OCI image.** Role, `agriconnect` DB, `postgis` extension, schema (`setup-db`), and optional `seed` run post-boot |

---

### 11.2 Base Image & Instance Disk Optimizations Explained

#### 1. Moving App Code, Dependencies & DB Out of the OCI Image
In the earlier monolithic image, baking `agriconnect/` (`node_modules/`, `.next/`), `disease-pest-pop-imd-advisory-api-v3/` (`pip3` site-packages), and initialized Postgres data into the image made every code change require a multi-layer OCI rebuild and GHCR push.
- **Stateless Fix:** `Dockerfile.shellbox` stops at Layer 2 (`STOPSIGNAL SIGRTMIN+3`). Application updates only require re-running `/var/www/agriconnect/oci/code/setup.sh` on the MicroVM—no base image rebuild needed.

#### 2. Omitting `gcc` and `python3-dev` from Layer 2
- **The Anti-Pattern:** Installing `gcc` / `python3-dev` in an image layer and purging them in a later layer leaves the compiler bytes committed in the earlier immutable layer ("trapped layer" bloat).
- **The Fix:** Modern Python 3.12 packages (`psycopg2-binary`, `numpy`, `pandas`, `shapely`, `PyMuPDF`, `cryptography`) provide pre-compiled `manylinux` wheels on PyPI, so `gcc` and `python3-dev` are omitted from `Dockerfile.shellbox` Layer 2 altogether.

#### 3. OS Docs, Man Pages, Locales & Recommended Packages (Layers 1–2)
Every `apt-get` layer in `Dockerfile.shellbox` uses `--no-install-recommends` and cleans up in the same `RUN` instruction:
```bash
apt-get clean && rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/* /usr/share/doc/* /usr/share/man/* /usr/share/locale/*
```

#### 4. Zero Build-Context Leakage
`Dockerfile.shellbox` has no `COPY` instructions at all, and `.dockerignore` filters `.git`, `.next`, `node_modules`, `venv`, `__pycache__`, `.env*`, and `*.dump`, keeping the Docker build context minimal. On the MicroVM, `setup.sh` clones clean Git working trees directly from GitLab (`git@gitlab.com:mwalikar15/...`).

#### 5. MicroVM Disk Cleanup During `setup.sh`
Even though Python packages and Next.js builds happen post-boot on the MicroVM rather than in the OCI image, `oci/code/setup.sh` still keeps the MicroVM disk lean:
- **Python:** Deletes `googleapiclient/discovery_cache/documents`, `tests`/`test`/`testing` folders in `dist-packages`, and `/root/.cache`.
- **Next.js (`output: 'standalone'`):** Copies `public/` and `.next/static/` into `.next/standalone/`, deletes root `node_modules/`, `/root/.npm`, and `.next/cache/`, and symlinks `./node_modules` → `.next/standalone/node_modules` so `setup-db` and `seed` can still load `pg`.

---

### 11.3 How to Inspect `shellbox-agriconnect:base` Sizes Locally

After building `Dockerfile.shellbox`, inspect the actual total image size and per-layer breakdown on your Docker host:

```bash
# Total image size
docker images ghcr.io/<gh_user>/shellbox-agriconnect

# Per-layer size breakdown
docker history --format "table {{.Size}}\t{{.CreatedBy}}" ghcr.io/<gh_user>/shellbox-agriconnect:base
```

---

### 11.4 Next.js Standalone Output (`agriconnect/next.config.mjs`)

`agriconnect` uses Next.js `output: 'standalone'`, which traces runtime dependencies into `.next/standalone/server.js` so `oci/code/setup.sh` can discard the build-time root `node_modules/` and `.next/cache/` on the MicroVM after building.
