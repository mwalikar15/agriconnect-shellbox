# FarmX & Disease Advisory API — Automated Ansible Deployment Guide (Shellbox.dev)

This guide documents the verified end-to-end **Ansible** deployment workflow in [`farmx-demo/ansible/`](../ansible/), automating deployment from your local workstation onto a booted **Shellbox.dev** Firecracker MicroVM (`shellbox-agriconnect:base`).

---

## Why Ansible

1. **Encrypted Secrets via Ansible Vault:** Stores DB credentials, Agromonitoring/Groq API keys, and Google Earth Engine (GEE) service account JSON encrypted in `group_vars/all/vault.yml` and renders `/etc/agriconnect/secrets/*` with `0640 root:www-data`.
2. **Private Repo Sync via `rsync`:** Uses `ansible.posix.synchronize` to copy your local clones (`/home/manju/code/github/farmx` and `/home/manju/code/github/disease-api`) straight to the MicroVM—no public GitHub repositories or VM SSH deploy keys required.
3. **Idempotent Full-Stack Provisioning:** Installs `rsync`, Python packages, and Node.js packages; builds the Next.js standalone bundle; configures Nginx & systemd units; initializes PostgreSQL + PostGIS + schema (+ optional seed data); manages `systemctl` services; and verifies live HTTP endpoints.

---

## Directory Layout

```text
farmx-demo/
├── ansible/
│   ├── README.md
│   ├── ansible.cfg
│   ├── deploy.yml
│   ├── group_vars/
│   │   └── all/
│   │       ├── vars.yml
│   │       └── vault.yml.example        # Copy/import -> vault.yml (encrypted)
│   ├── inventory.ini
│   ├── requirements.yml
│   └── templates/
│       ├── advisory.env.j2
│       ├── agriconnect.env.j2
│       └── gee_service_account.json.j2
├── docs/
│   └── ANSIBLE_DEPLOYMENT_GUIDE.md      # This guide
├── nginx/
│   └── default.conf
├── secrets/                             # Local plaintext backup (gitignored)
│   ├── advisory.env
│   ├── agriconnect.env
│   └── gee_service_account.json
└── systemd/
    ├── advisory-fastapi.service
    └── agriconnect.service
```

---

## Prerequisites

### Local Workstation

1. Local repository clones matching [`farmx-demo/ansible/group_vars/all/vars.yml`](../ansible/group_vars/all/vars.yml):
   - `farmx_local_path`: `/home/manju/code/github/farmx`
   - `disease_api_local_path`: `/home/manju/code/github/disease-api`
2. Runtime secrets available either in [`farmx-demo/secrets/`](../secrets/) or ready to enter into `group_vars/all/vault.yml`.
3. Install `ansible`, `rsync`, and required collections:

```bash
cd /home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible

sudo apt-get update && sudo apt-get install -y ansible rsync
ansible-galaxy collection install -r requirements.yml
```

### Target MicroVM Image

- Stateless base OCI image built and pushed to GHCR (e.g., `ghcr.io/<gh_user>/shellbox-agriconnect:base`) containing Ubuntu 24.04, `systemd` (`PID 1`), Nginx, PostgreSQL 18 + PostGIS 3, Node.js 24, and Python 3.12.

---

## Step 1: Encrypt Secrets with Ansible Vault

Run all commands below from `/home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible`.

### Option A: Import from `../secrets/` (Recommended if files already exist)

```bash
python3 -c '
import json, os, yaml
from urllib.parse import urlparse

def load_env(path):
    out = {}
    with open(path) as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            v = v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in ("\"", "'"'"'"):
                v = v[1:-1]
            out[k.strip()] = v
    return out

adv = load_env("../secrets/advisory.env")
agr = load_env("../secrets/agriconnect.env")
with open("../secrets/gee_service_account.json") as f:
    gee = json.load(f)

vault_data = {
    "vault_db_pass": urlparse(agr["DATABASE_URL"]).password,
    "vault_agromonitoring_api_key": adv["AGROMONITORING_API_KEY"],
    "vault_groq_api_key": adv["GROQ_API_KEY"],
    "vault_gee_project": gee["project_id"],
    "vault_gee_private_key_id": gee["private_key_id"],
    "vault_gee_private_key": gee["private_key"],
    "vault_gee_client_email": gee["client_email"],
    "vault_gee_client_id": gee["client_id"],
    "vault_gee_client_x509_cert_url": gee["client_x509_cert_url"],
}

out_path = "group_vars/all/vault.yml"
with open(out_path, "w") as f:
    f.write("---\n")
    yaml.safe_dump(vault_data, f, sort_keys=False, default_flow_style=False)
os.chmod(out_path, 0o600)
print("Created", out_path)
'

ansible-vault encrypt group_vars/all/vault.yml
```

### Option B: Create Manually from Template

```bash
cp group_vars/all/vault.yml.example group_vars/all/vault.yml
# Fill in real credentials, then encrypt:
ansible-vault encrypt group_vars/all/vault.yml
```

### Verify & Manage Encrypted Secrets

```bash
# Confirm ciphertext header ($ANSIBLE_VAULT;1.1;AES256)
head -n 2 group_vars/all/vault.yml

# Inspect decrypted contents in memory
ansible-vault view group_vars/all/vault.yml

# Edit secrets later without leaving plaintext on disk
ansible-vault edit group_vars/all/vault.yml
```

> **Security Note:** Encrypted `group_vars/all/vault.yml` (`$ANSIBLE_VAULT;1.1;AES256`) is safe to commit to Git. Plaintext `farmx-demo/secrets/` and `.vault_pass*` are excluded by `.gitignore`.

---

## Step 2: Create & Boot the Shellbox MicroVM

```bash
ssh shellbox.dev create-from-oci terrapulse ghcr.io/<gh_user>/shellbox-agriconnect:base x1
```

Shellbox prints the public URL, e.g. `https://terrapulse-<id>.shellbox.dev`, and SSH target `ssh terrapulse@shellbox.dev`.

Update [`inventory.ini`](../ansible/inventory.ini) if your instance name differs from `terrapulse`:

```ini
[shellbox]
terrapulse ansible_host=shellbox.dev ansible_user=terrapulse
```

Update [`group_vars/all/vars.yml`](../ansible/group_vars/all/vars.yml) if your local repository clones are in different paths.

---

## Step 3: Verify Connectivity & Playbook Syntax

Once `group_vars/all/vault.yml` is encrypted, Ansible loads `group_vars/all/*` on every command—including `ansible -m ping`—so always pass `--ask-vault-pass` (or `--vault-password-file .vault_pass`):

```bash
cd /home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible

ansible -l shellbox all -m ping --ask-vault-pass
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --syntax-check
```

_(Optional password file for non-interactive runs, already gitignored:)_

```bash
printf 'YOUR_VAULT_PASSWORD\n' > .vault_pass && chmod 600 .vault_pass
# Then replace --ask-vault-pass with: --vault-password-file .vault_pass
```

---

## Step 4: Run the Deployment Playbook

### First-Time Full Deployment

```bash
cd /home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible

# With sample seed data
ansible-playbook -l shellbox deploy.yml --ask-vault-pass -e seed_db=true

# Without sample seed data (schema only)
ansible-playbook -l shellbox deploy.yml --ask-vault-pass
```

### What `deploy.yml` Executes

| Tag(s)           | Actions                                                                                                                                                                                                                                                                |
| :--------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `always`, `sync` | Verifies local repo paths, installs `rsync` on the MicroVM, and syncs `disease-api` (`/var/www/advisory-api`) & `farmx` (`/var/www/agriconnect`) while preserving `.next/`, `node_modules/`, `.env*`, `.advisory_cache/`.                                              |
| `secrets`        | Renders `/etc/agriconnect/secrets/{gee_service_account.json,advisory.env,agriconnect.env}` (`0640 root:www-data`, `no_log: true`) and creates `.env` / `.env.local` symlinks.                                                                                          |
| `build`          | Runs `pip3 install --break-system-packages --ignore-installed` for FastAPI, `npm ci --legacy-peer-deps`, `npm run build` for Next.js standalone, and creates `.next/standalone/node_modules` symlink; sets `www-data` ownership.                                       |
| `config`         | Deploys `nginx/default.conf`, validates `nginx -t`, installs `advisory-fastapi.service` and `agriconnect.service`, and runs `systemctl daemon-reload`.                                                                                                                 |
| `db`             | Fixes `/etc/hosts`, initializes/fixes permissions on PostgreSQL + `ssl-cert-snakeoil.key`, explicitly starts/restarts `postgresql` and `postgresql@*` clusters, enables PostGIS, creates role/DB, runs `setup-db` (`+ seed` when `seed_db=true`), and runs `vacuumdb`. |
| `services`       | Enables & restarts `advisory-fastapi.service`, `agriconnect.service`, and `nginx`, waiting for FastAPI `:8000/docs` and Next.js `:3000`.                                                                                                                               |
| `verify`         | Checks HTTP `200` on `http://127.0.0.1/`, `http://127.0.0.1/api/crops/`, and `http://127.0.0.1/advisory/docs`.                                                                                                                                                         |

---

## Step 5: Post-Deployment Verification

Open your Shellbox URL (or run `curl` checks against it):

- **FarmX Web App:** `https://terrapulse-<id>.shellbox.dev/`
- **Crops API (PostgreSQL + PostGIS check):** `https://terrapulse-<id>.shellbox.dev/api/crops/`
- **Advisory FastAPI Swagger Docs:** `https://terrapulse-<id>.shellbox.dev/advisory/docs`

---

## Day-2 Operations & Tagged Re-Deploys

```bash
cd /home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible

# 1. Push local code changes (rsync + rebuild + restart + verify)
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags sync,build,services,verify

# 2. Fast code update skipping pip/npm package installation
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags sync,build,services,verify -e install_packages=false

# 3. Update encrypted secrets and restart services
ansible-vault edit group_vars/all/vault.yml
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags secrets,services,verify

# 4. Update Nginx or systemd unit configs
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags config,services,verify

# 5. Re-run DB setup + service restarts + checks (e.g., resuming after DB issue)
ansible-playbook -l shellbox deploy.yml --ask-vault-pass -e seed_db=true --tags db,services,verify
```

---

## Troubleshooting Notes

- **`ERROR! Attempting to decrypt but no vault secrets found`**: Happens when running `ansible` or `ansible-playbook` without `--ask-vault-pass` (or `--vault-password-file`) once `group_vars/all/vault.yml` is encrypted, because `group_vars/all/*` is loaded for every command including `ping`.
- **PostgreSQL port `5432` not listening on initial boot**: On Debian/Ubuntu, `postgresql.service` is a wrapper service that can remain `active (exited)` even if `postgresql@*-main` stopped before SSL/directory permissions were fixed. `deploy.yml` explicitly restarts `postgresql` and `postgresql@*` (with `pg_ctlcluster` fallback and `block`/`rescue` diagnostics) whenever `pg_isready` fails.
