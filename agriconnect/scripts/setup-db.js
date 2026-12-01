// scripts/setup-db.js
// Creates all 33 tables for AgriConnect
// Run: node scripts/setup-db.js
// Requires DATABASE_URL in .env.local or environment

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const { Pool } = pg;

// Load .env.local manually (no dotenv needed)
const __dirname = dirname(fileURLToPath(import.meta.url));
try {
  const envFile = readFileSync(join(__dirname, '../.env.local'), 'utf-8');
  for (const line of envFile.split('\n')) {
    const [key, ...rest] = line.split('=');
    if (key && rest.length) process.env[key.trim()] = rest.join('=').trim();
  }
} catch (_) {}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const DDL = `
-- ====================================================
-- AgriConnect PostgreSQL Schema  (33 tables)
-- ====================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS postgis;

-- ── CORE IDENTITY ───────────────────────────────────

CREATE TABLE IF NOT EXISTS fpos (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(300) NOT NULL,
  registration_no VARCHAR(100) UNIQUE,
  address       TEXT,
  state         VARCHAR(100),
  district      VARCHAR(100),
  contact_person VARCHAR(200),
  contact_phone  VARCHAR(15),
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farmers (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 VARCHAR(300) NOT NULL,
  phone_number         VARCHAR(15) NOT NULL UNIQUE,
  address              TEXT,
  village              VARCHAR(100),
  district             VARCHAR(100),
  state                VARCHAR(100),
  pin_code             VARCHAR(10),
  source               VARCHAR(30) DEFAULT 'manual',
  profile_completeness INTEGER DEFAULT 0,
  created_at           TIMESTAMPTZ DEFAULT now(),
  updated_at           TIMESTAMPTZ DEFAULT now(),
  -- Added via ALTER TABLE (appear at end in live DB)
  latitude             FLOAT,
  longitude            FLOAT
);

CREATE TABLE IF NOT EXISTS farmer_aadhaar (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  aadhaar_masked VARCHAR(20),
  aadhaar_hash  VARCHAR(200),
  consent_given BOOLEAN DEFAULT false,
  consent_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(200) NOT NULL,
  role          VARCHAR(30) NOT NULL,
  name          VARCHAR(200),
  email         VARCHAR(200),
  fpo_id        UUID REFERENCES fpos(id),
  farmer_id     UUID REFERENCES farmers(id),
  initials      VARCHAR(5),
  color         VARCHAR(10),
  active        BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farmer_fpo_links (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  fpo_id        UUID NOT NULL REFERENCES fpos(id) ON DELETE CASCADE,
  joined_at     DATE,
  status        VARCHAR(20) DEFAULT 'active',
  created_at    TIMESTAMPTZ DEFAULT now(),
  UNIQUE(farmer_id, fpo_id)
);

-- ── AGRONOMY ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS crops (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(200) NOT NULL UNIQUE,
  created_at      TIMESTAMPTZ DEFAULT now(),
  -- Added via ALTER TABLE (appear at end in live DB)
  scientific_name VARCHAR(200),
  variety         VARCHAR(200),
  crop_family     VARCHAR(200)
);

CREATE TABLE IF NOT EXISTS seasons (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(50) NOT NULL,
  year          INTEGER NOT NULL,
  start_date    DATE,
  end_date      DATE,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farms (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  name          VARCHAR(200),
  area_acres    FLOAT,
  center        GEOMETRY(POINT, 4326),
  boundary      GEOMETRY(POLYGON, 4326),
  village       VARCHAR(100),
  district      VARCHAR(100),
  state         VARCHAR(100),
  created_at    TIMESTAMPTZ DEFAULT now(),
  -- Added via ALTER TABLE (appear at end in live DB)
  latitude      FLOAT,
  longitude     FLOAT
);

CREATE TABLE IF NOT EXISTS farmer_crop_seasons (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  crop_id       UUID NOT NULL REFERENCES crops(id),
  season_id     UUID NOT NULL REFERENCES seasons(id),
  farm_id       UUID REFERENCES farms(id),
  area_acres    FLOAT,
  sowing_date   DATE,
  expected_harvest_date DATE,
  status        VARCHAR(30) DEFAULT 'planned',
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- ── SPATIAL & GEOSPATIAL ────────────────────────────

CREATE TABLE IF NOT EXISTS data_providers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(200) NOT NULL,
  provider_type VARCHAR(50),
  grid_system   VARCHAR(50),
  api_base_url  VARCHAR(500),
  api_config    JSONB DEFAULT '{}',
  active        BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS spatial_grid_tiles (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id   UUID REFERENCES data_providers(id),
  tile_code     VARCHAR(50),
  boundary      GEOMETRY(POLYGON, 4326),
  tile_width_km FLOAT DEFAULT 10,
  tile_height_km FLOAT DEFAULT 10,
  centroid      GEOMETRY(POINT, 4326),
  metadata      JSONB DEFAULT '{}',
  active        BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grid_tile_data (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tile_id       UUID REFERENCES spatial_grid_tiles(id),
  provider_id   UUID REFERENCES data_providers(id),
  data_type     VARCHAR(50),
  payload       JSONB DEFAULT '{}',
  observed_at   TIMESTAMPTZ,
  fetched_at    TIMESTAMPTZ DEFAULT now(),
  expires_at    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS farm_tile_mappings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id       UUID REFERENCES farms(id) ON DELETE CASCADE,
  tile_id       UUID REFERENCES spatial_grid_tiles(id),
  match_type    VARCHAR(30),
  computed_at   TIMESTAMPTZ DEFAULT now()
);

-- ── PRODUCE & WASTE ─────────────────────────────────

CREATE TABLE IF NOT EXISTS produce_records (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     UUID REFERENCES farmers(id) ON DELETE SET NULL,
  fpo_id        UUID REFERENCES fpos(id) ON DELETE SET NULL,
  crop_id       UUID NOT NULL REFERENCES crops(id),
  season_id     UUID REFERENCES seasons(id),
  quantity      FLOAT NOT NULL,
  unit          VARCHAR(20) DEFAULT 'quintal',
  quality_grade VARCHAR(5),
  harvested_on  DATE,
  available_from DATE,
  source        VARCHAR(30) DEFAULT 'farmer',
  village       VARCHAR(100),
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agro_waste_records (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     UUID REFERENCES farmers(id) ON DELETE SET NULL,
  waste_type    VARCHAR(100) NOT NULL,
  quantity      FLOAT,
  unit          VARCHAR(20) DEFAULT 'quintal',
  available_from DATE,
  available_to  DATE,
  village       VARCHAR(100),
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- ── CLIMATE INTELLIGENCE ────────────────────────────

CREATE TABLE IF NOT EXISTS weather_snapshots (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id       UUID REFERENCES farms(id) ON DELETE CASCADE,
  farmer_id     UUID REFERENCES farmers(id) ON DELETE CASCADE,
  tile_id       UUID REFERENCES spatial_grid_tiles(id),
  fetched_at    TIMESTAMPTZ DEFAULT now(),
  current_data  JSONB DEFAULT '{}',
  forecast_data JSONB DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS soil_satellite_snapshots (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id       UUID REFERENCES farms(id) ON DELETE CASCADE,
  tile_id       UUID REFERENCES spatial_grid_tiles(id),
  fetched_at    TIMESTAMPTZ DEFAULT now(),
  soil_moisture FLOAT,
  ndvi          FLOAT,
  source_polygon_id VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS climate_risk_flags (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id       UUID REFERENCES farms(id) ON DELETE CASCADE,
  risk_type     VARCHAR(50),
  severity      VARCHAR(20),
  valid_from    DATE,
  valid_to      DATE,
  computation_inputs JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- ── CONTENT & ADVISORY ──────────────────────────────

CREATE TABLE IF NOT EXISTS pest_disease_advisories (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_id       UUID REFERENCES crops(id),
  title         VARCHAR(300) NOT NULL,
  symptoms      TEXT,
  remedy        TEXT,
  severity      VARCHAR(20) DEFAULT 'Medium',
  region_tags   JSONB DEFAULT '[]',
  active_window_start DATE,
  active_window_end   DATE,
  version       INTEGER DEFAULT 1,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crop_pop_content (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_id       UUID REFERENCES crops(id),
  pop_name      VARCHAR(300),
  growth_stage  VARCHAR(100),
  content_md    TEXT,
  media_refs    JSONB DEFAULT '[]',
  source        VARCHAR(200),
  language      VARCHAR(10) DEFAULT 'en',
  version       INTEGER DEFAULT 1,
  uploaded_by   UUID REFERENCES users(id),
  file_name     VARCHAR(300),
  headers       JSONB DEFAULT '[]',
  rows          JSONB DEFAULT '[]',
  upload_date   DATE DEFAULT CURRENT_DATE,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS education_content (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         VARCHAR(300) NOT NULL,
  crop_id       UUID REFERENCES crops(id),
  content_type  VARCHAR(30),
  media_url     VARCHAR(500),
  language      VARCHAR(10) DEFAULT 'en',
  author        VARCHAR(200),
  duration      VARCHAR(20),
  read_time     VARCHAR(20),
  description   TEXT,
  views         INTEGER DEFAULT 0,
  tags          JSONB DEFAULT '[]',
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS govt_schemes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(300) NOT NULL,
  provider      VARCHAR(200),
  description   TEXT,
  amount        VARCHAR(100),
  eligibility_rules JSONB DEFAULT '{}',
  region_tags   JSONB DEFAULT '[]',
  application_link VARCHAR(500),
  active_from   DATE,
  active_to     DATE,
  active        BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- ── LAND RECORDS ────────────────────────────────────

CREATE TABLE IF NOT EXISTS land_records (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id     UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  survey_number VARCHAR(50) NOT NULL,
  hissa_number  VARCHAR(20),
  village       VARCHAR(100) NOT NULL,
  hobli         VARCHAR(100),
  taluk         VARCHAR(100) NOT NULL,
  district      VARCHAR(100) NOT NULL,
  owner_name    VARCHAR(200) NOT NULL,
  father_name   VARCHAR(200),
  total_extent  VARCHAR(100),
  kharab_land   VARCHAR(100),
  net_extent    VARCHAR(100),
  soil_type     VARCHAR(50),
  water_source  VARCHAR(50),
  joint_owners  TEXT,
  source_system VARCHAR(30) DEFAULT 'manual',
  last_updated  DATE,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- ── SUPPORT & AI ────────────────────────────────────

CREATE TABLE IF NOT EXISTS support_tickets (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asked_by_user_id    UUID REFERENCES users(id),
  asked_by_farmer_id  UUID REFERENCES farmers(id),
  question            TEXT NOT NULL,
  category            VARCHAR(50) DEFAULT 'General',
  status              VARCHAR(20) DEFAULT 'Open',
  created_at          TIMESTAMPTZ DEFAULT now(),
  resolved_at         TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ticket_answers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES users(id),
  answer_text TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chatbot_sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id       UUID REFERENCES farmers(id),
  user_id         UUID REFERENCES users(id),
  language        VARCHAR(5) DEFAULT 'en',
  messages        JSONB DEFAULT '[]',
  started_at      TIMESTAMPTZ DEFAULT now(),
  last_message_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ai_recommendations (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id                 UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  farm_id                   UUID REFERENCES farms(id),
  crop_id                   UUID REFERENCES crops(id),
  recommendation_type       VARCHAR(30) NOT NULL,
  fertilizer_recommendation JSONB,
  climate_risk_assessment   JSONB,
  growth_stage              VARCHAR(50),
  generated_at              TIMESTAMPTZ DEFAULT now(),
  valid_until               TIMESTAMPTZ
);

-- ── PLATFORM OPERATIONS ─────────────────────────────

CREATE TABLE IF NOT EXISTS broadcast_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  body            TEXT NOT NULL,
  channel         VARCHAR(20) DEFAULT 'sms',
  filter_criteria JSONB DEFAULT '{}',
  sent_by         UUID REFERENCES users(id),
  sent_at         TIMESTAMPTZ,
  recipient_count INTEGER DEFAULT 0,
  status          VARCHAR(20) DEFAULT 'sent',
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS broadcast_recipients (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  broadcast_id    UUID NOT NULL REFERENCES broadcast_messages(id) ON DELETE CASCADE,
  farmer_id       UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  delivery_status VARCHAR(20) DEFAULT 'delivered',
  delivered_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity      VARCHAR(50) NOT NULL,
  entity_id   UUID,
  actor_id    UUID REFERENCES users(id),
  action      VARCHAR(20) NOT NULL,
  diff        JSONB DEFAULT '{}',
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- ── GEO DIRECTORIES ─────────────────────────────────

CREATE TABLE IF NOT EXISTS storage_locations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                VARCHAR(200) NOT NULL,
  type                VARCHAR(30),
  capacity_tons       FLOAT,
  current_utilization FLOAT DEFAULT 0,
  location            GEOMETRY(POINT, 4326),
  location_desc       VARCHAR(300),
  distance_km         FLOAT,
  contact_person      VARCHAR(200),
  contact_phone       VARCHAR(15),
  commodities_supported JSONB DEFAULT '[]',
  created_at          TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS soil_test_labs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(200) NOT NULL,
  location        GEOMETRY(POINT, 4326),
  location_desc   VARCHAR(300),
  distance_km     FLOAT,
  services_offered JSONB DEFAULT '[]',
  contact_person  VARCHAR(200),
  contact_phone   VARCHAR(15),
  govt_or_private VARCHAR(20),
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS equipment_providers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(200) NOT NULL,
  equipment_types JSONB DEFAULT '[]',
  location        GEOMETRY(POINT, 4326),
  location_desc   VARCHAR(300),
  distance_km     FLOAT,
  pricing_notes   TEXT,
  contact_person  VARCHAR(200),
  contact_phone   VARCHAR(15),
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- ── INDEXES ─────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_farmers_phone        ON farmers(phone_number);
CREATE INDEX IF NOT EXISTS idx_farmers_state        ON farmers(state, district);
CREATE INDEX IF NOT EXISTS idx_farmer_fpo_links     ON farmer_fpo_links(farmer_id);
CREATE INDEX IF NOT EXISTS idx_fcs_farmer_season    ON farmer_crop_seasons(farmer_id, season_id);
CREATE INDEX IF NOT EXISTS idx_produce_crop_season  ON produce_records(crop_id, season_id);
CREATE INDEX IF NOT EXISTS idx_farms_farmer         ON farms(farmer_id);
CREATE INDEX IF NOT EXISTS idx_weather_farm_time    ON weather_snapshots(farmer_id, fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_risk_flags_farm      ON climate_risk_flags(farm_id, valid_from, valid_to);
CREATE INDEX IF NOT EXISTS idx_land_records_farmer  ON land_records(farmer_id);
CREATE INDEX IF NOT EXISTS idx_land_records_survey  ON land_records(district, taluk, survey_number);
CREATE INDEX IF NOT EXISTS idx_tickets_status       ON support_tickets(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_answers       ON ticket_answers(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_rec_farmer        ON ai_recommendations(farmer_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity         ON audit_logs(entity, entity_id);

-- Spatial indexes (PostGIS)
CREATE INDEX IF NOT EXISTS idx_farms_center         ON farms USING GIST(center);
CREATE INDEX IF NOT EXISTS idx_farms_boundary       ON farms USING GIST(boundary);
CREATE INDEX IF NOT EXISTS idx_spatial_tiles_boundary ON spatial_grid_tiles USING GIST(boundary);
CREATE INDEX IF NOT EXISTS idx_storage_location     ON storage_locations USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_soil_labs_location   ON soil_test_labs USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_equipment_location   ON equipment_providers USING GIST(location);
`;

async function setup() {
  console.log('🌾 AgriConnect DB Setup');
  console.log('Connecting to:', process.env.DATABASE_URL);
  const client = await pool.connect();
  try {
    console.log('Running DDL...');
    await client.query(DDL);
    console.log('✅ All 33 tables created (or already exist)');

    // Verify
    const res = await client.query(`
      SELECT COUNT(*) FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    console.log(`📊 Total tables in public schema: ${res.rows[0].count}`);
  } catch (err) {
    console.error('❌ Setup failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

setup();
