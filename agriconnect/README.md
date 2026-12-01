# 🌾 AgriConnect

**AgriConnect** is a unified, farmer-centric digital platform designed for Farmer Producer Organisations (FPOs) and agri-field agents across **Bihar** and **Karnataka**. It provides a single interface for farmer identity management, crop tracking, produce listing, agro-waste exchange, climate intelligence, pest/disease advisories, government scheme discovery, and AI-generated agronomic recommendations.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Database Setup](#database-setup)
  - [1. Create the Database](#1-create-the-database)
  - [2. Configure Environment Variables](#2-configure-environment-variables)
  - [3. Load the Schema](#3-load-the-schema)
  - [4. Apply Post-DDL Migrations](#4-apply-post-ddl-migrations)
  - [5. Seed Sample Data](#5-seed-sample-data)
- [Running the App](#running-the-app)
- [Default Login Credentials](#default-login-credentials)
- [Project Structure](#project-structure)
- [Database Schema Overview](#database-schema-overview)
- [Database Migrations](#database-migrations)

---

## Project Overview

AgriConnect bridges the gap between smallholder farmers, FPOs, field agents, and market participants by providing:

- **Farmer Registry** — Centralised farmer profiles with Aadhaar linkage, FPO membership, farm geolocation, and profile completeness scoring.
- **Crop & Season Management** — Track crops across Kharif, Rabi, and Zaid seasons with sowing dates, area, and growth stages.
- **Produce Marketplace** — Log harvested produce with quantity, quality grade, and availability for market linkage.
- **Agro-Waste Exchange** — List agricultural waste (paddy straw, sugarcane trash, etc.) for circular economy linkage.
- **Climate Intelligence** — Weather snapshots, soil-satellite data (NDVI, soil moisture), and climate risk flags per farm.
- **Pest & Disease Advisories** — Region- and crop-specific alerts with symptoms and remedies.
- **Package of Practices (POP) Library** — Structured agronomic guidance uploaded by agronomists per crop and growth stage.
- **Government Schemes** — Searchable directory of central and state agri-finance schemes with eligibility filters.
- **Education Content** — Video and article library for farmer skill development.
- **Geo Directories** — Nearby storage locations, soil testing labs, and equipment rental providers.
- **Broadcast Messaging** — SMS and in-app push notifications filtered by state, district, or crop.
- **Support & AI Chatbot** — Farmer support ticketing and AI recommendation engine for fertiliser and climate risk advice.
- **Role-Based Access** — Separate dashboards for system admins, FPO admins, field agents, agronomists, aadhatiya (market traders), and farmers.

---

## Key Features

| Module | Description |
|---|---|
| Farmer Registry | CRUD, Aadhaar masking, FPO linking, geolocation |
| FPO Management | Manage FPO profiles and member farmers |
| Crop & Season Tracking | Multi-season crop history per farmer |
| Produce Records | Harvest quantity, grade, availability |
| Agro-Waste | Waste listing with type, qty, and availability window |
| Weather & Soil | Current weather + 5-day forecast; NDVI and soil moisture |
| Pest Advisories | Crop and region-tagged alerts |
| POP Library | CSV-uploaded packages of practices per crop |
| Govt Schemes | Filterable scheme directory with eligibility rules |
| Education | Video and article content library |
| Directories | Storage, soil labs, equipment providers |
| Broadcasts | SMS/in-app with farmer filter criteria |
| Support Tickets | Q&A ticketing with answer threads |
| AI Recommendations | Fertiliser advice and climate risk per farm |
| Land Records | Survey-number level land record lookup (Bhoomi/Bhulekh) |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org/) (App Router) |
| Language | JavaScript (ES Modules) |
| UI | Bootstrap 5.3, Bootstrap Icons |
| Charts | Chart.js 4 |
| Database | PostgreSQL (with PostGIS extension) |
| ORM/Driver | `pg` (node-postgres) |
| Auth | Custom session-based auth via `AuthContext` |
| Geospatial | PostGIS (GEOMETRY types, GIST indexes) |

---

## Prerequisites

Ensure the following are installed on your machine before proceeding:

- **Node.js** v18 or higher — [Download](https://nodejs.org/)
- **npm** v9 or higher (bundled with Node.js)
- **PostgreSQL** v14 or higher — [Download](https://www.postgresql.org/download/)
- **PostGIS** extension for PostgreSQL — [Install guide](https://postgis.net/documentation/getting_started/)

To verify installations:

```bash
node -v
npm -v
psql --version
```

---

## Installation

### 1. Clone the repository

```bash
git clone <repository-url>
cd agriconnect
```

### 2. Install Node.js dependencies

```bash
npm install
```

---

## Database Setup

### 1. Create the Database

Connect to PostgreSQL as a superuser (required to enable the PostGIS extension):

```bash
psql -U postgres
```

Then run the following SQL commands:

```sql
-- Create dedicated database user
CREATE USER agriconnect WITH PASSWORD 'agriconnect123';

-- Create the database
CREATE DATABASE agriconnect OWNER agriconnect;

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE agriconnect TO agriconnect;

-- Exit psql
\q
```

> **Note:** PostGIS must be installed on your PostgreSQL server. On Ubuntu/Debian:
> ```bash
> sudo apt install postgresql-16-postgis-3
> ```
> On macOS with Homebrew:
> ```bash
> brew install postgis
> ```

### 2. Configure Environment Variables

Create a `.env.local` file in the project root (it may already exist):

```env
DATABASE_URL=postgresql://agriconnect:agriconnect123@localhost:5432/agriconnect
```

Adjust the credentials if you used a different username, password, or port.

### 3. Load the Schema

This command creates the base **33 tables**, required extensions (`pgcrypto`, `postgis`), and all indexes:

```bash
npm run setup-db
```

Expected output:

```
🌾 AgriConnect DB Setup
Connecting to: postgresql://agriconnect:agriconnect123@localhost:5432/agriconnect
Running DDL...
✅ All 33 tables created (or already exist)
📊 Total tables in public schema: 33
```

> The script is idempotent — running it again is safe and will not duplicate tables (`CREATE TABLE IF NOT EXISTS`).

### 4. Apply Post-DDL Migrations

After running `setup-db`, apply the following manual migrations. These columns exist in the **live database** but are not yet in `setup-db.js` — they were added incrementally after the initial schema creation.

Connect to the database:

```bash
psql "postgresql://agriconnect:agriconnect123@localhost:5432/agriconnect"
```

Then run:

```sql
-- Add geolocation columns to farms table
-- (farms.center/boundary handle PostGIS polygons; lat/lng store simple decimal coords for map pins)
ALTER TABLE farms
  ADD COLUMN IF NOT EXISTS latitude  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- Add geolocation columns to farmers table
-- (may already exist if setup-db.js was run recently; safe to run with IF NOT EXISTS)
ALTER TABLE farmers
  ADD COLUMN IF NOT EXISTS latitude  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- Add agronomic metadata columns to crops table
ALTER TABLE crops
  ADD COLUMN IF NOT EXISTS scientific_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS variety        VARCHAR(200),
  ADD COLUMN IF NOT EXISTS crop_family    VARCHAR(200);
```

> **Why are these not in `setup-db.js`?**  
> These columns were added to the live database via `ALTER TABLE` after the initial schema was deployed. Until `setup-db.js` is updated, new installations must run these migration statements manually after `npm run setup-db`.

### 5. Seed Sample Data

Populate the database with realistic sample data covering Bihar and Karnataka:

```bash
npm run seed
```

Expected output:

```
🌱 Starting AgriConnect seed...
  → Seeding FPOs...
     5 FPOs ready
  → Seeding Farmers...
     13 farmers ready
  → Seeding Users...
     6 users ready
  → Seeding Crops...
     8 crops ready
  → Seeding Seasons...
     6 seasons ready
  → Seeding Farmer Crop Seasons...
     17 farmer-crop-season links done
  → Seeding Produce Records...
     10 produce records done
  → Seeding Agro Waste Records...
     3 agro waste records done
  → Seeding Advisories...
     3 advisories done
  → Seeding Education Content...
     3 education items done
  → Seeding Govt Schemes...
     4 govt schemes done
  → Seeding Storage Locations...
     3 storage locations done
  → Seeding Soil Test Labs...
     3 soil labs done
  → Seeding Equipment Providers...
     3 equipment providers done
  → Seeding Broadcasts...
     5 broadcast messages done
  → Seeding Support Tickets...
     3 support tickets done
  → Seeding POP Library...
     2 POP entries done
  → Seeding Land Records...
     3 land records done
  → Seeding AI Recommendations...
     2 AI recommendations done

✅ Seed complete!
```

> The seed script uses `ON CONFLICT DO NOTHING` / `ON CONFLICT DO UPDATE` so it is safe to run multiple times without creating duplicates.

#### What the seed data includes

| Entity | Sample Records |
|---|---|
| FPOs | Patna Kisan FPO, Nalanda Agri Producer Co., Mandya Raitha Sangha, Dharwad Krishi Cooperative, Muzaffarpur Fruit Growers |
| Farmers | 13 farmers across Patna, Nalanda, Muzaffarpur, Vaishali, Buxar (Bihar) |
| Crops | Paddy (Rice), Wheat, Maize, Sugarcane, Mustard, Lentil, Potato, Ragi |
| Seasons | Kharif 2024/2025/2026, Rabi 2024/2025, Zaid 2025 |
| Govt Schemes | PM-KISAN, Bihar Krishi Yantra Subsidy, Raitha Siri Scheme, PMFBY |

---

## Running the App

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Default Login Credentials

The seed script creates the following user accounts (password field is `hashed_placeholder` — replace with bcrypt hashes in production):

| Username | Role | Description |
|---|---|---|
| `admin` | System Admin | Full platform access |
| `fpo_admin` | FPO Admin | Manages Patna Kisan FPO |
| `agent` | Field Agent | Field data entry access |
| `dalal` | Aadhatiya (Trader) | Market-side produce view |
| `rnd` | Agronomist | POP library and advisory management |
| `farmer` | Farmer | Farmer self-service portal |

---

## Project Structure

```
agriconnect/
├── app/
│   ├── api/                    # Next.js API route handlers (19 route groups)
│   │   ├── advisories/
│   │   ├── agro-waste/
│   │   ├── ai-recommendations/
│   │   ├── broadcasts/
│   │   ├── crops/
│   │   ├── dashboard/
│   │   ├── directories/
│   │   ├── education/
│   │   ├── farmer-crop-seasons/
│   │   ├── farmers/
│   │   ├── farms/
│   │   ├── fpos/
│   │   ├── land-records/
│   │   ├── pop-library/
│   │   ├── produce/
│   │   ├── schemes/
│   │   ├── seasons/
│   │   ├── support-tickets/
│   │   └── weather/
│   ├── components/             # Reusable React components
│   │   ├── dashboards/         # Role-specific dashboard views
│   │   ├── AppShell.js         # Main layout shell
│   │   ├── AuthGuard.js        # Route protection
│   │   ├── FarmerProfileShared.js
│   │   ├── FarmMapModal.js     # Geospatial farm map (PostGIS)
│   │   ├── GeoDirectory.js
│   │   ├── Sidebar.js
│   │   ├── TopNav.js
│   │   └── WeatherWidget.js
│   ├── lib/
│   │   ├── db.js               # PostgreSQL pool (pg)
│   │   ├── auth.js             # Authentication logic
│   │   ├── AuthContext.js      # React auth context
│   │   └── api.js              # Client-side API helpers
│   ├── farmers/                # Farmer pages
│   ├── fpos/                   # FPO pages
│   ├── advisories/             # Pest & disease advisory pages
│   ├── broadcasts/             # Broadcast messaging pages
│   ├── schemes/                # Government scheme pages
│   ├── produce/                # Produce listing pages
│   ├── agro-waste/             # Agro-waste pages
│   ├── education/              # Education content pages
│   ├── pop-library/            # POP library pages
│   ├── directories/            # Geo directory pages
│   ├── chatbot/                # AI chatbot page
│   ├── support/                # Support ticket pages
│   ├── login/                  # Login page
│   ├── layout.js               # Root layout with auth & navigation
│   ├── page.js                 # Dashboard landing page
│   └── globals.css             # Global styles
├── scripts/
│   ├── setup-db.js             # Creates base PostgreSQL tables + PostGIS indexes
│   └── seed.js                 # Seeds all sample data in a single transaction
├── public/
│   └── bihar-districts-blocks.json  # Bihar geography data for maps
├── .env.local                  # Environment variables (DATABASE_URL)
├── next.config.mjs
├── package.json
└── README.md
```

---

## Database Schema Overview

The full base schema is defined in [`scripts/setup-db.js`](scripts/setup-db.js). The live database also includes columns added via subsequent `ALTER TABLE` migrations (see [Step 4](#4-apply-post-ddl-migrations)).

### Live Table Inventory (33 tables)

| Group | Tables |
|---|---|
| Core Identity | `fpos`, `farmers`, `farmer_aadhaar`, `users`, `farmer_fpo_links` |
| Agronomy | `crops`, `seasons`, `farms`, `farmer_crop_seasons` |
| Spatial & Geospatial | `data_providers`, `spatial_grid_tiles`, `grid_tile_data`, `farm_tile_mappings` |
| Produce & Waste | `produce_records`, `agro_waste_records` |
| Climate Intelligence | `weather_snapshots`, `soil_satellite_snapshots`, `climate_risk_flags` |
| Content & Advisory | `pest_disease_advisories`, `crop_pop_content`, `education_content`, `govt_schemes` |
| Land Records | `land_records` |
| Support & AI | `support_tickets`, `ticket_answers`, `chatbot_sessions`, `ai_recommendations` |
| Platform Operations | `broadcast_messages`, `broadcast_recipients`, `audit_logs` |
| Geo Directories | `storage_locations`, `soil_test_labs`, `equipment_providers` |

### Notable Column Differences: DDL vs. Live DB

The following columns exist in the **live database** but are absent from `scripts/setup-db.js`. They must be applied as manual migrations on fresh installs (see [Step 4](#4-apply-post-ddl-migrations)):

| Table | Column | Type | Notes |
|---|---|---|---|
| `farms` | `latitude` | `DOUBLE PRECISION` | Added after initial deploy; complements PostGIS `center` point for lightweight map pins |
| `farms` | `longitude` | `DOUBLE PRECISION` | Same as above |
| `farmers` | `latitude` | `DOUBLE PRECISION` | Column order: appears at end (added via `ALTER TABLE`) |
| `farmers` | `longitude` | `DOUBLE PRECISION` | Same as above |
| `crops` | `scientific_name` | `VARCHAR(200)` | Added after initial `crops` table creation |
| `crops` | `variety` | `VARCHAR(200)` | Same as above |
| `crops` | `crop_family` | `VARCHAR(200)` | Same as above |

### Key Design Decisions

- **UUID primary keys** using `pgcrypto`'s `gen_random_uuid()` on all tables.
- **PostGIS geometry columns** on `farms` (POINT + POLYGON), `spatial_grid_tiles`, `storage_locations`, `soil_test_labs`, and `equipment_providers`.
- **Flat lat/lng columns** on `farms` and `farmers` for lightweight map rendering without a full PostGIS query.
- **JSONB columns** for flexible data: forecast payloads, eligibility rules, region tags, AI recommendation outputs, POP table rows/headers, etc.
- **Cascading deletes** on child-parent relationships (e.g., `farmer_aadhaar`, `farms`, `farmer_fpo_links` cascade on farmer delete).
- **Partial idempotency** — all `INSERT` statements use `ON CONFLICT DO NOTHING` or `DO UPDATE` so setup and seed scripts are safe to re-run.

---

## Database Migrations

There is no automated migration framework in place. Schema changes are tracked manually.

### Applying a new migration

1. Connect directly to the database:
   ```bash
   psql "postgresql://agriconnect:agriconnect123@localhost:5432/agriconnect"
   ```

2. Run your `ALTER TABLE` or `CREATE TABLE IF NOT EXISTS` statement.

3. Add the change to `scripts/setup-db.js` inside the DDL string so future fresh installs pick it up automatically.

### Verifying the live schema

To compare what's currently in the database:

```bash
# List all tables
psql "postgresql://agriconnect:agriconnect123@localhost:5432/agriconnect" -tAc \
  "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name;"

# Describe a specific table
psql "postgresql://agriconnect:agriconnect123@localhost:5432/agriconnect" -c "\d farms"

# Check live row counts
psql "postgresql://agriconnect:agriconnect123@localhost:5432/agriconnect" -tAc \
  "SELECT relname, n_live_tup FROM pg_stat_user_tables ORDER BY relname;"
```

---

> **For production deployments**, replace the `hashed_placeholder` password hashes with bcrypt-hashed values and set a strong `DATABASE_URL` via your hosting environment's secret manager. Never commit `.env.local` to version control.
