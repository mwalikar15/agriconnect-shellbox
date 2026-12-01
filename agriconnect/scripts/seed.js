// scripts/seed.js
// Seeds all mock data into the real PostgreSQL database for Uttar Pradesh
// Run: node scripts/seed.js

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const { Pool } = pg;

const __dirname = dirname(fileURLToPath(import.meta.url));
try {
  const envFile = readFileSync(join(__dirname, '../.env.local'), 'utf-8');
  for (const line of envFile.split('\n')) {
    const [key, ...rest] = line.split('=');
    if (key && rest.length) process.env[key.trim()] = rest.join('=').trim();
  }
} catch (_) {}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function seed() {
  const client = await pool.connect();
  console.log('🌱 Starting AgriConnect Uttar Pradesh seed...');

  try {
    await client.query('BEGIN');

    console.log('  → Truncating old tables...');
    await client.query(`
      TRUNCATE TABLE 
        fpos, farmers, farmer_aadhaar, farmer_fpo_links, farmer_crop_seasons, 
        produce_records, agro_waste_records, pest_disease_advisories, 
        education_content, govt_schemes, storage_locations, soil_test_labs, 
        equipment_providers, broadcast_messages, support_tickets, 
        crop_pop_content, land_records, ai_recommendations 
      CASCADE;
    `);

    // ── FPOs ────────────────────────────────────────────────────────────────
    console.log('  → Seeding FPOs...');
    const fpoResult = await client.query(`
      INSERT INTO fpos (name, registration_no, address, state, district, contact_person, contact_phone)
      VALUES
        ('Lucknow Farmer Producer Co.','UP-FPO-2021-0042','Malihabad, Lucknow, Uttar Pradesh','Uttar Pradesh','Lucknow','Rajesh Kumar Verma','9876543210'),
        ('Varanasi Agri Producer Co.','UP-FPO-2022-0118','Sevapuri, Varanasi, Uttar Pradesh','Uttar Pradesh','Varanasi','Sunita Devi Patel','9876543211'),
        ('Gorakhpur Krishi Producer Co.','UP-FPO-2020-0067','Sahjanwa, Gorakhpur, Uttar Pradesh','Uttar Pradesh','Gorakhpur','Venkatesh Pratap Singh','9876543212'),
        ('Prayagraj Farmers Cooperative','UP-FPO-2023-0201','Phulpur, Prayagraj, Uttar Pradesh','Uttar Pradesh','Prayagraj','Basavaraj Shukla','9876543213'),
        ('Agra Fruit & Mango Growers','UP-FPO-2024-0305','Fatehabad, Agra, Uttar Pradesh','Uttar Pradesh','Agra','Anand Sharma','9876543214')
      ON CONFLICT DO NOTHING
      RETURNING id, name
    `);
    const fpoMap = {}; // name -> id
    fpoResult.rows.forEach(r => { fpoMap[r.name] = r.id; });

    // If FPOs already exist, fetch them
    if (Object.keys(fpoMap).length === 0) {
      const existing = await client.query('SELECT id, name FROM fpos');
      existing.rows.forEach(r => { fpoMap[r.name] = r.id; });
    }
    console.log(`     ${Object.keys(fpoMap).length} FPOs ready`);

    // ── FARMERS ─────────────────────────────────────────────────────────────
    console.log('  → Seeding Farmers...');
    const farmersData = [
      { name:'Ram Prasad Yadav', phone:'9112345001', village:'Sarojini Nagar', district:'Lucknow', state:'Uttar Pradesh', address:'Ward 5, Sarojini Nagar, Lucknow, Uttar Pradesh', fpo:'Lucknow Farmer Producer Co.', aadhaar_masked:'XXXX-XXXX-4521', completeness:92, lat: 26.75, lng: 80.88 },
      { name:'Sita Kumari', phone:'9112345002', village:'Malihabad', district:'Lucknow', state:'Uttar Pradesh', address:'Near Market, Malihabad, Lucknow', fpo:'Lucknow Farmer Producer Co.', aadhaar_masked:null, completeness:68, lat: 26.92, lng: 80.71 },
      { name:'Mukesh Singh', phone:'9112345003', village:'Sevapuri', district:'Varanasi', state:'Uttar Pradesh', address:'Sevapuri, Varanasi', fpo:'Varanasi Agri Producer Co.', aadhaar_masked:'XXXX-XXXX-7832', completeness:85, lat: 25.33, lng: 82.80 },
      { name:'Priya Devi', phone:'9112345004', village:'Pindra', district:'Varanasi', state:'Uttar Pradesh', address:'Pindra, Varanasi', fpo:'Varanasi Agri Producer Co.', aadhaar_masked:null, completeness:55, lat: 25.48, lng: 82.84 },
      { name:'Amit Kumar', phone:'9112345005', village:'Harahua', district:'Varanasi', state:'Uttar Pradesh', address:'Harahua, Varanasi', fpo:'Varanasi Agri Producer Co.', aadhaar_masked:'XXXX-XXXX-1290', completeness:78, lat: 25.38, lng: 82.95 },
      { name:'Suresh Manjhi', phone:'9112345006', village:'Mohanlalganj', district:'Lucknow', state:'Uttar Pradesh', address:'Mohanlalganj, Lucknow', fpo:'Lucknow Farmer Producer Co.', aadhaar_masked:null, completeness:38, lat: 26.68, lng: 80.97 },
      { name:'Kavita Devi', phone:'9112345007', village:'Bakshi Ka Talab', district:'Lucknow', state:'Uttar Pradesh', address:'Bakshi Ka Talab, Lucknow', fpo:'Lucknow Farmer Producer Co.', aadhaar_masked:'XXXX-XXXX-5566', completeness:82, lat: 27.02, lng: 80.92 },
      { name:'Mahendra Thakur', phone:'9112345008', village:'Sahjanwa', district:'Gorakhpur', state:'Uttar Pradesh', address:'Sahjanwa, Gorakhpur', fpo:'Gorakhpur Krishi Producer Co.', aadhaar_masked:null, completeness:50, lat: 26.76, lng: 83.18 },
      { name:'Anita Kumari', phone:'9112345009', village:'Bansgaon', district:'Gorakhpur', state:'Uttar Pradesh', address:'Bansgaon, Gorakhpur, Uttar Pradesh', fpo:null, aadhaar_masked:null, completeness:32, lat: 26.56, lng: 83.35 },
      { name:'Deepak Mahato', phone:'9112345010', village:'Phulpur', district:'Prayagraj', state:'Uttar Pradesh', address:'Phulpur, Prayagraj', fpo:null, aadhaar_masked:'XXXX-XXXX-7788', completeness:70, lat: 25.55, lng: 82.07 },
      { name:'Manoj Yadav', phone:'9112345011', village:'Karchhana', district:'Prayagraj', state:'Uttar Pradesh', address:'Karchhana, Prayagraj', fpo:'Prayagraj Farmers Cooperative', aadhaar_masked:null, completeness:58, lat: 25.35, lng: 81.93 },
      { name:'Rekha Devi', phone:'9112345012', village:'Fatehabad', district:'Agra', state:'Uttar Pradesh', address:'Fatehabad, Agra', fpo:'Agra Fruit & Mango Growers', aadhaar_masked:'XXXX-XXXX-1122', completeness:75, lat: 27.10, lng: 78.31 },
      { name:'Shanti Devi', phone:'9112345013', village:'Mawana', district:'Meerut', state:'Uttar Pradesh', address:'Mawana, Meerut', fpo:null, aadhaar_masked:null, completeness:28, lat: 29.10, lng: 77.92 },
    ];

    const farmerMap = {}; // name -> id
    for (const f of farmersData) {
      const res = await client.query(`
        INSERT INTO farmers (name, phone_number, village, district, state, address, profile_completeness, latitude, longitude)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (phone_number) DO UPDATE SET name=EXCLUDED.name, village=EXCLUDED.village, district=EXCLUDED.district, state=EXCLUDED.state, latitude=EXCLUDED.latitude, longitude=EXCLUDED.longitude
        RETURNING id
      `, [f.name, f.phone, f.village, f.district, f.state, f.address, f.completeness, f.lat, f.lng]);
      farmerMap[f.name] = res.rows[0].id;

      // Aadhaar record
      if (f.aadhaar_masked) {
        await client.query(`
          INSERT INTO farmer_aadhaar (farmer_id, aadhaar_masked, consent_given, consent_at)
          VALUES ($1,$2,true,now())
          ON CONFLICT DO NOTHING
        `, [farmerMap[f.name], f.aadhaar_masked]);
      }

      // FPO link
      if (f.fpo && fpoMap[f.fpo]) {
        await client.query(`
          INSERT INTO farmer_fpo_links (farmer_id, fpo_id, status)
          VALUES ($1,$2,'active')
          ON CONFLICT (farmer_id, fpo_id) DO NOTHING
        `, [farmerMap[f.name], fpoMap[f.fpo]]);
      }
    }
    console.log(`     ${Object.keys(farmerMap).length} farmers ready`);

    // ── USERS ───────────────────────────────────────────────────────────────
    console.log('  → Seeding Users...');
    const usersData = [
      { username:'admin', role:'system_admin', name:'System Admin', email:'admin@terrapulse.in', initials:'SA', color:'#1565C0', fpo:null, farmer:null },
      { username:'fpo_admin', role:'fpo_admin', name:'Rajesh Kumar Verma', email:'rajesh@lucknowkisanfpo.in', initials:'RK', color:'#2E7D32', fpo:'Lucknow Farmer Producer Co.', farmer:null },
      { username:'agent', role:'field_agent', name:'Sundar Lal', email:'sundar@terrapulse.in', initials:'SL', color:'#6A1B9A', fpo:null, farmer:null },
      { username:'dalal', role:'aadhatiya', name:'Mohan Das', email:'mohan@market.in', initials:'MD', color:'#E65100', fpo:null, farmer:null },
      { username:'rnd', role:'agronomist', name:'Dr. Priya Iyer', email:'priya.iyer@terrapulse.in', initials:'PI', color:'#00695C', fpo:null, farmer:null },
      { username:'farmer', role:'farmer', name:'Ram Prasad Yadav', email:null, initials:'RP', color:'#558B2F', fpo:'Lucknow Farmer Producer Co.', farmer:'Ram Prasad Yadav' },
    ];
    const userMap = {};
    for (const u of usersData) {
      const res = await client.query(`
        INSERT INTO users (username, password_hash, role, name, email, initials, color, fpo_id, farmer_id)
        VALUES ($1, 'hashed_placeholder', $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (username) DO UPDATE SET name=EXCLUDED.name, fpo_id=EXCLUDED.fpo_id, farmer_id=EXCLUDED.farmer_id
        RETURNING id
      `, [u.username, u.role, u.name, u.email, u.initials, u.color,
          u.fpo ? fpoMap[u.fpo] : null,
          u.farmer ? farmerMap[u.farmer] : null]);
      userMap[u.username] = res.rows[0].id;
    }
    console.log(`     ${Object.keys(userMap).length} users ready`);

    // ── CROPS ───────────────────────────────────────────────────────────────
    console.log('  → Seeding Crops...');
    const cropsData = [
      { name:'Paddy (Rice)', scientific_name:'Oryza sativa', variety:'IR64', crop_family:'Poaceae' },
      { name:'Wheat', scientific_name:'Triticum', variety:'HD2967', crop_family:'Poaceae' },
      { name:'Maize', scientific_name:'Zea mays', variety:'Shaktiman', crop_family:'Poaceae' },
      { name:'Sugarcane', scientific_name:'Saccharum officinarum', variety:'Co 0238', crop_family:'Poaceae' },
      { name:'Mustard', scientific_name:'Brassica juncea', variety:'Pusa Bold', crop_family:'Brassicaceae' },
      { name:'Lentil (Masoor)', scientific_name:'Lens culinaris', variety:'HUL 57', crop_family:'Fabaceae' },
      { name:'Potato', scientific_name:'Solanum tuberosum', variety:'Kufri Jyoti', crop_family:'Solanaceae' },
      { name:'Mango (Dasheri)', scientific_name:'Mangifera indica', variety:'Dasheri', crop_family:'Anacardiaceae' },
    ];
    const cropMap = {};
    for (const c of cropsData) {
      const res = await client.query(`
        INSERT INTO crops (name, scientific_name, variety, crop_family)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (name) DO UPDATE SET 
          scientific_name=EXCLUDED.scientific_name,
          variety=EXCLUDED.variety,
          crop_family=EXCLUDED.crop_family
        RETURNING id
      `, [c.name, c.scientific_name, c.variety, c.crop_family]);
      cropMap[c.name] = res.rows[0].id;
    }
    console.log(`     ${Object.keys(cropMap).length} crops ready`);

    // ── SEASONS ─────────────────────────────────────────────────────────────
    console.log('  → Seeding Seasons...');
    const seasonsData = [
      { name:'Kharif', year:2026, start:'2026-06-15', end:'2026-11-30' },
      { name:'Rabi', year:2025, start:'2025-11-01', end:'2026-03-31' },
      { name:'Kharif', year:2025, start:'2025-06-15', end:'2025-11-30' },
      { name:'Rabi', year:2024, start:'2024-11-01', end:'2025-03-31' },
      { name:'Kharif', year:2024, start:'2024-06-15', end:'2024-11-30' },
      { name:'Zaid', year:2025, start:'2025-03-01', end:'2025-06-14' },
    ];
    const seasonMap = {};
    for (const s of seasonsData) {
      const key = `${s.name}_${s.year}`;
      const res = await client.query(`
        INSERT INTO seasons (name, year, start_date, end_date)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT DO NOTHING
        RETURNING id
      `, [s.name, s.year, s.start, s.end]);
      if (res.rows.length) {
        seasonMap[key] = res.rows[0].id;
      } else {
        const ex = await client.query('SELECT id FROM seasons WHERE name=$1 AND year=$2', [s.name, s.year]);
        seasonMap[key] = ex.rows[0]?.id;
      }
    }
    console.log(`     ${Object.keys(seasonMap).length} seasons ready`);

    // ── FARMER CROP SEASONS ─────────────────────────────────────────────────
    console.log('  → Seeding Farmer Crop Seasons...');
    const fcsData = [
      { farmer:'Ram Prasad Yadav', crop:'Paddy (Rice)', season:'Kharif_2026', area:3.5, sowing:'2026-06-20', status:'sown' },
      { farmer:'Sita Kumari', crop:'Maize', season:'Kharif_2026', area:2.0, sowing:'2026-06-22', status:'sown' },
      { farmer:'Mukesh Singh', crop:'Paddy (Rice)', season:'Kharif_2026', area:4.0, sowing:'2026-06-18', status:'sown' },
      { farmer:'Sita Kumari', crop:'Mango (Dasheri)', season:'Kharif_2026', area:2.5, sowing:'2026-06-25', status:'sown' },
      { farmer:'Priya Devi', crop:'Sugarcane', season:'Kharif_2026', area:5.0, sowing:'2026-06-15', status:'sown' },
      { farmer:'Amit Kumar', crop:'Paddy (Rice)', season:'Kharif_2026', area:3.0, sowing:'2026-06-28', status:'planned' },
      { farmer:'Suresh Manjhi', crop:'Maize', season:'Kharif_2026', area:1.5, sowing:'2026-06-30', status:'planned' },
      { farmer:'Ram Prasad Yadav', crop:'Wheat', season:'Rabi_2025', area:3.5, sowing:'2025-11-10', status:'harvested' },
      { farmer:'Mukesh Singh', crop:'Mustard', season:'Rabi_2025', area:2.0, sowing:'2025-11-15', status:'harvested' },
      { farmer:'Amit Kumar', crop:'Lentil (Masoor)', season:'Rabi_2025', area:1.5, sowing:'2025-11-20', status:'harvested' },
      { farmer:'Sita Kumari', crop:'Wheat', season:'Rabi_2025', area:2.5, sowing:'2025-11-05', status:'harvested' },
      { farmer:'Ram Prasad Yadav', crop:'Paddy (Rice)', season:'Kharif_2025', area:3.0, sowing:'2025-06-20', status:'harvested' },
      { farmer:'Sita Kumari', crop:'Paddy (Rice)', season:'Kharif_2025', area:2.0, sowing:'2025-06-22', status:'harvested' },
      { farmer:'Sita Kumari', crop:'Mango (Dasheri)', season:'Kharif_2025', area:2.5, sowing:'2025-06-25', status:'harvested' },
      { farmer:'Mukesh Singh', crop:'Paddy (Rice)', season:'Kharif_2025', area:3.0, sowing:'2025-06-18', status:'harvested' },
      { farmer:'Ram Prasad Yadav', crop:'Wheat', season:'Rabi_2024', area:3.0, sowing:'2024-11-12', status:'harvested' },
      { farmer:'Mukesh Singh', crop:'Potato', season:'Rabi_2024', area:1.0, sowing:'2024-11-18', status:'harvested' },
    ];
    for (const f of fcsData) {
      if (!farmerMap[f.farmer] || !cropMap[f.crop] || !seasonMap[f.season]) continue;
      await client.query(`
        INSERT INTO farmer_crop_seasons (farmer_id, crop_id, season_id, area_acres, sowing_date, status)
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT DO NOTHING
      `, [farmerMap[f.farmer], cropMap[f.crop], seasonMap[f.season], f.area, f.sowing, f.status]);
    }
    console.log(`     ${fcsData.length} farmer-crop-season links done`);

    // ── PRODUCE RECORDS ─────────────────────────────────────────────────────
    console.log('  → Seeding Produce Records...');
    const produceData = [
      { farmer:'Ram Prasad Yadav', fpo:'Lucknow Farmer Producer Co.', crop:'Wheat', season:'Rabi_2025', qty:42, grade:'A', harvested:'2026-03-15', available:'2026-03-20', source:'farmer', village:'Sarojini Nagar' },
      { farmer:'Mukesh Singh', fpo:'Varanasi Agri Producer Co.', crop:'Mustard', season:'Rabi_2025', qty:18, grade:'B', harvested:'2026-03-10', available:'2026-03-15', source:'fpo_bulk', village:'Sevapuri' },
      { farmer:'Amit Kumar', fpo:'Varanasi Agri Producer Co.', crop:'Lentil (Masoor)', season:'Rabi_2025', qty:8, grade:'A', harvested:'2026-03-20', available:'2026-03-25', source:'fpo_bulk', village:'Harahua' },
      { farmer:'Sita Kumari', fpo:'Lucknow Farmer Producer Co.', crop:'Wheat', season:'Rabi_2025', qty:35, grade:'A', harvested:'2026-03-12', available:'2026-03-18', source:'farmer', village:'Malihabad' },
      { farmer:'Ram Prasad Yadav', fpo:'Lucknow Farmer Producer Co.', crop:'Paddy (Rice)', season:'Kharif_2025', qty:55, grade:'A', harvested:'2025-11-10', available:'2025-11-15', source:'farmer', village:'Sarojini Nagar' },
      { farmer:'Sita Kumari', fpo:'Lucknow Farmer Producer Co.', crop:'Paddy (Rice)', season:'Kharif_2025', qty:30, grade:'B', harvested:'2025-11-12', available:'2025-11-18', source:'fpo_bulk', village:'Malihabad' },
      { farmer:'Sita Kumari', fpo:'Lucknow Farmer Producer Co.', crop:'Mango (Dasheri)', season:'Kharif_2025', qty:22, grade:'A', harvested:'2025-06-15', available:'2025-06-20', source:'farmer', village:'Malihabad' },
      { farmer:'Mukesh Singh', fpo:'Varanasi Agri Producer Co.', crop:'Paddy (Rice)', season:'Kharif_2025', qty:40, grade:'A', harvested:'2025-11-15', available:'2025-11-20', source:'farmer', village:'Sevapuri' },
      { farmer:'Kavita Devi', fpo:'Lucknow Farmer Producer Co.', crop:'Wheat', season:'Rabi_2025', qty:28, grade:'B', harvested:'2026-03-22', available:'2026-03-28', source:'farmer', village:'Bakshi Ka Talab' },
      { farmer:'Deepak Mahato', fpo:null, crop:'Wheat', season:'Rabi_2025', qty:15, grade:'C', harvested:'2026-03-25', available:'2026-04-01', source:'farmer', village:'Phulpur' },
    ];
    for (const p of produceData) {
      await client.query(`
        INSERT INTO produce_records (farmer_id, fpo_id, crop_id, season_id, quantity, quality_grade, harvested_on, available_from, source, village)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT DO NOTHING
      `, [
        farmerMap[p.farmer], p.fpo ? fpoMap[p.fpo] : null,
        cropMap[p.crop], seasonMap[p.season],
        p.qty, p.grade, p.harvested, p.available, p.source, p.village
      ]);
    }
    console.log(`     ${produceData.length} produce records done`);

    // ── AGRO WASTE ──────────────────────────────────────────────────────────
    console.log('  → Seeding Agro Waste Records...');
    await client.query(`
      INSERT INTO agro_waste_records (farmer_id, waste_type, quantity, unit, available_from, available_to, village)
      VALUES
        ($1,'Paddy Straw',20,'quintal','2025-11-20','2025-12-31','Sarojini Nagar'),
        ($2,'Mustard Stalk',10,'quintal','2026-03-25','2026-04-30','Sevapuri'),
        ($3,'Sugarcane Trash',45,'ton','2025-12-15','2026-02-28','Malihabad')
      ON CONFLICT DO NOTHING
    `, [farmerMap['Ram Prasad Yadav'], farmerMap['Mukesh Singh'], farmerMap['Sita Kumari']]);
    console.log('     3 agro waste records done');

    // ── PEST DISEASE ADVISORIES ─────────────────────────────────────────────
    console.log('  → Seeding Advisories...');
    await client.query(`
      INSERT INTO pest_disease_advisories (crop_id, title, symptoms, remedy, severity, region_tags, active_window_start, active_window_end)
      VALUES
        ($1,'Stem Borer Outbreak Warning','Dead hearts in young plants, whiteheads at reproductive stage.','Apply Cartap Hydrochloride 4G @ 10 kg/acre. Maintain proper water level.','High','["Uttar Pradesh","Lucknow"]','2026-06-01','2026-08-15'),
        ($2,'Potato Late Blight Alert','Water-soaked dark lesions on leaf tips and margins with whitish fungus growth underneath.','Spray Mancozeb 75 WP @ 600g/acre or Cymoxanil + Mancozeb @ 600g/acre in 200L water.','High','["Uttar Pradesh","Agra"]','2026-11-15','2026-02-15'),
        ($3,'Fall Armyworm Infestation','Large irregular holes on leaves, presence of sawdust-like frass.','Whorl application of Emamectin benzoate 5 SG @ 80g/acre.','High','["Uttar Pradesh","Varanasi","Uttar Pradesh","Prayagraj"]','2026-05-15','2026-08-01')
      ON CONFLICT DO NOTHING
    `, [cropMap['Paddy (Rice)'], cropMap['Potato'], cropMap['Maize']]);
    console.log('     3 advisories done');

    // ── EDUCATION CONTENT ───────────────────────────────────────────────────
    console.log('  → Seeding Education Content...');
    await client.query(`
      INSERT INTO education_content (crop_id, title, content_type, author, duration, description, views)
      VALUES
        ($1,'System of Rice Intensification (SRI) in UP','video','IISR Lucknow Extension','5:30','Learn how to maximize paddy yields in Gangetic plains using less water and fewer seeds.',1450),
        ($2,'Integrated Pest & Blight Management for Potato','article','ICAR-CPRI Regional Station',null,'Comprehensive guide to identifying and treating Late Blight in UP potato belt.',1120),
        ($3,'Optimal Sowing Depth for Kharif Maize','video','TerraPulse AI','3:15','AI-generated tutorial on maximizing germination rates for Kharif maize.',530)
      ON CONFLICT DO NOTHING
    `, [cropMap['Paddy (Rice)'], cropMap['Potato'], cropMap['Maize']]);
    console.log('     3 education items done');

    // ── GOVT SCHEMES ────────────────────────────────────────────────────────
    console.log('  → Seeding Govt Schemes...');
    await client.query(`
      INSERT INTO govt_schemes (name, provider, amount, description, region_tags)
      VALUES
        ('PM-KISAN Samman Nidhi','Central Govt','₹6,000/year','Direct income support for farmer families with cultivable land.','["All"]'),
        ('UP Pandit Deendayal Upadhyay Kisan Samridhi Yojana','State Govt (Uttar Pradesh)','Up to 50% subsidy','Land reclamation and agricultural productivity enhancement scheme in UP.','["Uttar Pradesh"]'),
        ('UP Solar Pump Subsidy Scheme (PM-KUSUM)','State Govt (Uttar Pradesh)','Up to 60% subsidy','Solar pump set installation for irrigation support across UP districts.','["Uttar Pradesh"]'),
        ('Pradhan Mantri Fasal Bima Yojana (PMFBY)','Central Govt','Crop Insurance','Comprehensive crop insurance coverage against non-preventable natural risks.','["All"]')
      ON CONFLICT DO NOTHING
    `);
    console.log('     4 govt schemes done');

    // ── STORAGE LOCATIONS ───────────────────────────────────────────────────
    console.log('  → Seeding Storage Locations...');
    await client.query(`
      INSERT INTO storage_locations (name, type, capacity_tons, current_utilization, location_desc, distance_km, contact_person, contact_phone, commodities_supported)
      VALUES
        ('Lucknow Central Cold Storage','cold_storage',5000,3200,'Malihabad, Lucknow',12,'Amit Verma','9988776655','["Potato","Mango","Vegetables"]'),
        ('Varanasi Krishi Warehouse','warehouse',10000,8500,'Sevapuri, Varanasi',25,'Rajiv Singh','9988776656','["Paddy","Wheat","Maize"]'),
        ('Gorakhpur Agri Silos','silo',15000,6000,'Sahjanwa, Gorakhpur',8,'Srinivas Singh','9988776657','["Paddy","Wheat"]')
      ON CONFLICT DO NOTHING
    `);
    console.log('     3 storage locations done');

    // ── SOIL TEST LABS ──────────────────────────────────────────────────────
    console.log('  → Seeding Soil Test Labs...');
    await client.query(`
      INSERT INTO soil_test_labs (name, location_desc, distance_km, services_offered, contact_person, contact_phone, govt_or_private)
      VALUES
        ('Govt. Soil Testing Center, Lucknow','Sarojini Nagar, Lucknow',15,'["Macronutrients","Micronutrients","pH","EC"]','Dr. Sharma','1800123456','Govt'),
        ('AgriCare Labs, Varanasi','Harahua, Varanasi',22,'["Complete Soil Health","Water Testing"]','Ramesh Patel','9876123450','Private'),
        ('KVK Gorakhpur Soil Lab','Belipar, Gorakhpur',5,'["Basic Soil Testing","Fertilizer Recommendation"]','Extension Officer','9876123451','Govt')
      ON CONFLICT DO NOTHING
    `);
    console.log('     3 soil labs done');

    // ── EQUIPMENT PROVIDERS ─────────────────────────────────────────────────
    console.log('  → Seeding Equipment Providers...');
    await client.query(`
      INSERT INTO equipment_providers (name, equipment_types, location_desc, distance_km, pricing_notes, contact_person, contact_phone)
      VALUES
        ('Kisan Tractors & Implements','["Tractor","Rotavator","Seed Drill"]','Sarojini Nagar, Lucknow',4,'Hourly rental available','Suresh Kumar','9123456780'),
        ('GreenFarm Drone Services','["Spraying Drone"]','Sevapuri, Varanasi',18,'₹500 per acre','Vikash','9123456781'),
        ('Gorakhpur Harvesters Coop','["Combine Harvester","Thresher"]','Sahjanwa, Gorakhpur',10,'Booking 1 week in advance required','Manjappa Singh','9123456782')
      ON CONFLICT DO NOTHING
    `);
    console.log('     3 equipment providers done');

    // ── BROADCAST MESSAGES ──────────────────────────────────────────────────
    console.log('  → Seeding Broadcasts...');
    await client.query(`
      INSERT INTO broadcast_messages (body, channel, filter_criteria, sent_by, sent_at, recipient_count, status)
      VALUES
        ('Kharif 2026 sowing advisory: Ensure seed treatment before sowing paddy in UP.','sms','{"state":"Uttar Pradesh","crop_id":1}',$1,'2026-06-18 09:00:00',245,'delivered'),
        ('Heavy rainfall expected in Lucknow district over the next 3 days.','sms','{"district":"Lucknow"}',$1,'2026-07-01 14:30:00',89,'delivered'),
        ('Potato growers in Agra: Pest alert — Late Blight activity reported.','in_app','{"district":"Agra"}',$1,'2026-06-28 11:00:00',34,'delivered'),
        ('FPO bulk produce upload for Rabi 2025 is complete.','in_app','{"fpo":"Varanasi"}',$1,'2026-04-05 10:00:00',18,'delivered'),
        ('New government scheme: PM-KISAN installment due.','sms','{"state":"Uttar Pradesh"}',$1,'2026-05-15 08:00:00',312,'delivered')
      ON CONFLICT DO NOTHING
    `, [userMap['admin']]);
    console.log('     5 broadcast messages done');

    // ── SUPPORT TICKETS ─────────────────────────────────────────────────────
    console.log('  → Seeding Support Tickets...');
    await client.query(`
      INSERT INTO support_tickets (asked_by_user_id, question, category, status, created_at)
      VALUES ($1,'today is it raining in Lucknow?','weather','Open','2026-04-29 10:07:00')
      ON CONFLICT DO NOTHING
    `, [userMap['farmer']]);
    await client.query(`
      INSERT INTO support_tickets (asked_by_user_id, question, category, status, created_at)
      VALUES ($1,'when to irrigate paddy at tillering stage','irrigation','Open','2026-04-28 04:45:00')
      ON CONFLICT DO NOTHING
    `, [userMap['farmer']]);
    await client.query(`
      INSERT INTO support_tickets (asked_by_user_id, question, category, status, created_at)
      VALUES ($1,'suggest ideal time to spray for stem borer','Pest Spray','Open','2026-04-28 09:15:00')
      ON CONFLICT DO NOTHING
    `, [userMap['farmer']]);
    console.log('     3 support tickets done');

    // ── POP LIBRARY ─────────────────────────────────────────────────────────
    console.log('  → Seeding POP Library...');
    await client.query(`
      INSERT INTO crop_pop_content (crop_id, pop_name, headers, rows, uploaded_by, file_name, language)
      VALUES
        ($1, 'Kharif Paddy Standard Package of Practices (UP)',
         '["Stage","Duration","Recommendation"]',
         '[{"Stage":"Sowing","Duration":"0-5 Days","Recommendation":"Prepare soil with organic manure. Apply seed treatment of Carbendazim."},{"Stage":"Tillering","Duration":"25-30 Days","Recommendation":"Apply 30kg Nitrogen fertilizer per acre. Maintain shallow water level (2-3 cm)."},{"Stage":"Panicle Initiation","Duration":"60-65 Days","Recommendation":"Apply second dose of Nitrogen and Potassium. Check for leaf folder pest."},{"Stage":"Flowering","Duration":"85-90 Days","Recommendation":"Keep fields flooded. Avoid any chemical sprays during active flowering."},{"Stage":"Harvesting","Duration":"110-120 Days","Recommendation":"Drain fields 10 days before harvest. Harvest when 80-85% grains turn golden."}]',
         $2, 'paddy_kharif_pop.csv', 'en'),
        ($3, 'Rabi Wheat High Yielding SOP (UP)',
         '["Stage","Duration","Recommendation"]',
         '[{"Stage":"Field Preparation","Duration":"Before Sowing","Recommendation":"Plough 2-3 times. Apply 4 tons of Farm Yard Manure (FYM) per acre."},{"Stage":"Sowing","Duration":"Day 0","Recommendation":"Use seed rate of 40kg/acre. Maintain row-to-row spacing of 22.5 cm."},{"Stage":"Crown Root Initiation","Duration":"20-25 Days","Recommendation":"First irrigation is critical. Apply first dose of Nitrogen (Urea)."},{"Stage":"Tillering to Jointing","Duration":"40-45 Days","Recommendation":"Second irrigation. Spray weedicide if broadleaf weeds appear."},{"Stage":"Milking Stage","Duration":"80-85 Days","Recommendation":"Fourth irrigation. Protect crop from hot westerly winds."}]',
         $2, 'wheat_rabi_pop.csv', 'en')
      ON CONFLICT DO NOTHING
    `, [cropMap['Paddy (Rice)'], userMap['rnd'], cropMap['Wheat']]);
    console.log('     2 POP entries done');

    // ── LAND RECORDS ────────────────────────────────────────────────────────
    console.log('  → Seeding Land Records...');
    await client.query(`
      INSERT INTO land_records (farmer_id, survey_number, hissa_number, village, hobli, taluk, district, owner_name, father_name, total_extent, kharab_land, net_extent, soil_type, water_source, joint_owners, source_system, last_updated)
      VALUES
        ($1,'42/1','A','Sarojini Nagar','Sarojini Nagar','Sarojini Nagar','Lucknow','Ram Prasad Yadav','Govinda Yadav','2 Acres 10 Guntas','0 Acres 2 Guntas','2 Acres 8 Guntas','Alluvial Soil','Borewell','None','Bhulekh UP','2026-05-12'),
        ($1,'45/3','*','Sarojini Nagar','Sarojini Nagar','Sarojini Nagar','Lucknow','Ram Prasad Yadav','Govinda Yadav','1 Acre 5 Guntas','0 Acres 0 Guntas','1 Acre 5 Guntas','Alluvial Soil','Canal','Suresh Yadav','Bhulekh UP','2026-05-12'),
        ($2,'112/A','2','Sevapuri','Sevapuri','Sevapuri','Varanasi','Sita Devi','Ram Singh','3 Acres 0 Guntas','0 Acres 5 Guntas','2 Acres 35 Guntas','Alluvial Soil','Tube Well','None','Bhulekh UP','2026-01-20')
      ON CONFLICT DO NOTHING
    `, [farmerMap['Ram Prasad Yadav'], farmerMap['Sita Kumari']]);
    console.log('     3 land records done');

    // ── AI RECOMMENDATIONS ──────────────────────────────────────────────────
    console.log('  → Seeding AI Recommendations...');
    await client.query(`
      INSERT INTO ai_recommendations (farmer_id, crop_id, recommendation_type, fertilizer_recommendation, climate_risk_assessment, growth_stage)
      VALUES
        ($1,$2,'fertilizer','{"crop":"Paddy","recommended":"Urea: 35kg/acre, DAP: 20kg/acre, MOP: 15kg/acre","stage":"Tillering","logic":"Based on last soil test and current growth stage (30 DAS)."}','{"heat_stress_risk":"Low","drought_risk":"Medium","prediction":"Normal rainfall expected over the next 14 days. No immediate irrigation stress."}','Tillering'),
        ($3,$4,'fertilizer','{"crop":"Mango","recommended":"Urea: 20kg/tree, SSP: 40kg/tree","stage":"Vegetative","logic":"Standard recommendation for Lucknow mango belt."}','{"heat_stress_risk":"High","drought_risk":"High","prediction":"Extended dry spell predicted. Consider drip irrigation if available."}','Vegetative')
      ON CONFLICT DO NOTHING
    `, [farmerMap['Ram Prasad Yadav'], cropMap['Paddy (Rice)'], farmerMap['Sita Kumari'], cropMap['Mango (Dasheri)']]);
    console.log('     2 AI recommendations done');

    await client.query('COMMIT');
    console.log('\n✅ Uttar Pradesh Seed complete!');
    console.log('   Run `npm run dev` and open http://localhost:3000');

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Seed failed:', err.message, err.detail);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
