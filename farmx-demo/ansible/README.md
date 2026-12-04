# FarmX & Disease API — Ansible Deployment (`farmx-demo/ansible`)

Automates full deployment from your local workstation onto a booted **Shellbox.dev** MicroVM (`shellbox-agriconnect:base`):
- **Secrets via Ansible Vault:** Encrypts API keys, DB password, and Google Earth Engine JSON in `group_vars/all/vault.yml` and renders `/etc/agriconnect/secrets/*` with `0640 root:www-data`.
- **Private Repo Sync via `rsync`:** Syncs your local clones (`/home/manju/code/github/farmx` and `/home/manju/code/github/disease-api`) directly to the MicroVM—no public GitHub repos or VM SSH deploy keys required.
- **Full Stack Provisioning:** Installs Python/Node dependencies, builds Next.js standalone, configures Nginx & systemd units, initializes PostgreSQL 18 + PostGIS 3 + schema (`+ seed`), restarts all services in dependency order, and verifies live HTTP endpoints.

---

## 1. Prerequisites (Local Machine)

```bash
# Install Ansible (Ubuntu/Debian) and rsync
sudo apt-get update && sudo apt-get install -y ansible rsync

# Install required Ansible collections
cd farmx-demo/ansible
ansible-galaxy collection install -r requirements.yml
```

---

## 2. Configure Encrypted Secrets with Ansible Vault

### Option A: Import from `../secrets/` (Recommended if files already exist)

```bash
cd /home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible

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
cd /home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible
cp group_vars/all/vault.yml.example group_vars/all/vault.yml

# Fill in your real API keys, DB password, and GEE private key, then encrypt:
ansible-vault encrypt group_vars/all/vault.yml
```

*(Never commit an unencrypted `vault.yml`. Once encrypted with `ansible-vault encrypt`, its header starts with `$ANSIBLE_VAULT;1.1;AES256` and is safe to track in Git. Verify with `ansible-vault view group_vars/all/vault.yml` and edit later with `ansible-vault edit group_vars/all/vault.yml`.)*

---

## 3. Configure Inventory, Boot Shellbox MicroVM & Test Connectivity

1. Edit [`inventory.ini`](./inventory.ini) if your Shellbox instance name is not `terrapulse`:
   ```ini
   [shellbox]
   terrapulse ansible_host=shellbox.dev ansible_user=terrapulse
   ```
2. Create and boot the Shellbox MicroVM from your stateless base image:
   ```bash
   ssh shellbox.dev create-from-oci terrapulse ghcr.io/<gh_user>/shellbox-agriconnect:base x1
   ```
3. Verify connectivity and playbook syntax (`--ask-vault-pass` is required even on `ping` once `vault.yml` is encrypted):
   ```bash
   ansible -l shellbox all -m ping --ask-vault-pass
   ansible-playbook -l shellbox deploy.yml --ask-vault-pass --syntax-check
   ```

---

## 4. Run the Playbook

### First-Time Full Deployment (with sample seed data)

```bash
cd /home/manju/code/gitlab/agriconnect-shellbox/farmx-demo/ansible
ansible-playbook -l shellbox deploy.yml --ask-vault-pass -e seed_db=true
```

*(Omit `-e seed_db=true` if you want schema creation without sample seed data. To avoid typing the vault password every run, save it to `.vault_pass` (`chmod 600 .vault_pass`) and pass `--vault-password-file .vault_pass` instead of `--ask-vault-pass`.)*

### Common Partial / Re-Deploy Commands

```bash
# Code update only (rsync local repos + rebuild Next.js + restart services)
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags sync,build,services,verify

# Fast code update skipping pip/npm package installation
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags sync,build,services,verify -e install_packages=false

# Rotate/update secrets only
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags secrets,services,verify

# Update Nginx / systemd config only
ansible-playbook -l shellbox deploy.yml --ask-vault-pass --tags config,services,verify

# Resume or re-run DB setup + services + checks
ansible-playbook -l shellbox deploy.yml --ask-vault-pass -e seed_db=true --tags db,services,verify

# Override local repo paths on the fly
ansible-playbook -l shellbox deploy.yml --ask-vault-pass \
  -e farmx_local_path=/path/to/farmx \
  -e disease_api_local_path=/path/to/disease-api
```

### Optional: Testing Against a Local systemd Docker Container

```bash
# 1. Start a local systemd container
docker run -d --name agriconnect-local-test --privileged --cgroupns=host \
  -v /sys/fs/cgroup:/sys/fs/cgroup:rw -p 8080:80 \
  ghcr.io/<gh_user>/shellbox-agriconnect:base /sbin/init

# 2. Uncomment the [local_docker] host in inventory.ini, then run:
ansible-playbook -l local_docker deploy.yml --ask-vault-pass -e seed_db=true
```
