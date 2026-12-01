'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';

export default function NewFarmerPage() {
  const [form, setForm] = useState({
    name: '', phone: '', village: '', district: '', state: '',
    address: '', aadhaar: '', aadhaarConsent: false, fpo_id: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [submittedFarmer, setSubmittedFarmer] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [fpos, setFpos] = useState([]);

  useEffect(() => {
    api.getFpos().then(d => setFpos(d.fpos || [])).catch(() => {});
  }, []);

  const requiredFields = ['name', 'phone', 'state'];
  const allFields = ['name', 'phone', 'village', 'district', 'state', 'address', 'aadhaar'];
  const filledCount = allFields.filter(f => form[f]?.trim()).length;
  const completeness = Math.round((filledCount / allFields.length) * 100);

  const getCompletenessColor = () => {
    if (completeness >= 80) return 'var(--agri-success)';
    if (completeness >= 50) return 'var(--agri-accent)';
    return 'var(--agri-danger)';
  };

  const validate = () => {
    const errs = {};
    if (!form.name.trim()) errs.name = 'Name is required';
    if (!form.phone.trim()) errs.phone = 'Phone is required';
    else if (!/^\d{10}$/.test(form.phone)) errs.phone = 'Enter a valid 10-digit phone number';
    if (!form.state) errs.state = 'State is required';
    if (form.aadhaar && !/^\d{12}$/.test(form.aadhaar.replace(/\s/g, ''))) errs.aadhaar = 'Enter a valid 12-digit Aadhaar number';
    if (form.aadhaar && !form.aadhaarConsent) errs.aadhaarConsent = 'Consent is required to store Aadhaar';
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const result = await api.createFarmer({
        name: form.name,
        phone: form.phone,
        village: form.village,
        district: form.district,
        state: form.state,
        address: form.address,
        aadhaar: form.aadhaar,
        aadhaar_consent: form.aadhaarConsent,
        fpo_id: form.fpo_id || null,
      });
      setSubmittedFarmer(result.farmer);
      setSubmitted(true);
    } catch (err) {
      setErrors({ submit: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: undefined }));
  };

  if (submitted) {
    return (
      <div className="d-flex flex-column align-items-center justify-content-center" style={{ minHeight: '60vh' }}>
        <div className="animate-fade-in text-center">
          <div style={{
            width: '80px', height: '80px', borderRadius: '20px',
            background: 'var(--agri-primary-bg)', color: 'var(--agri-primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '2.5rem', margin: '0 auto 20px'
          }}>
            <i className="bi bi-check-circle-fill"></i>
          </div>
          <h3 style={{ fontWeight: 700, marginBottom: '8px' }}>Farmer Registered!</h3>
          <p style={{ color: 'var(--agri-text-secondary)', marginBottom: '24px' }}>
            {form.name} has been added to the platform successfully.
          </p>
          <div className="d-flex gap-3 justify-content-center">
            {submittedFarmer && (
              <Link href={`/farmers/${submittedFarmer.id}`} className="btn btn-primary">
                <i className="bi bi-person me-2"></i>View Profile
              </Link>
            )}
            <Link href="/farmers" className="btn btn-outline-primary">
              <i className="bi bi-list me-2"></i>View All Farmers
            </Link>
            <button className="btn btn-outline-secondary" onClick={() => {
              setForm({ name: '', phone: '', village: '', district: '', state: '', address: '', aadhaar: '', aadhaarConsent: false, fpo_id: '' });
              setSubmitted(false);
              setSubmittedFarmer(null);
            }}>
              <i className="bi bi-person-plus me-2"></i>Register Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="d-flex align-items-center gap-2 mb-2">
          <Link href="/farmers" style={{ color: 'var(--agri-text-muted)', textDecoration: 'none', fontSize: '0.85rem' }}>
            <i className="bi bi-arrow-left me-1"></i>Farmers
          </Link>
          <span style={{ color: 'var(--agri-text-muted)', fontSize: '0.85rem' }}>/</span>
          <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>Register New</span>
        </div>
        <h1 className="page-title">Register New Farmer</h1>
        <p className="page-subtitle">Create a farmer record in under 60 seconds — only 3 fields required</p>
      </div>

      {errors.submit && (
        <div className="alert alert-danger mb-4">
          <i className="bi bi-exclamation-triangle-fill me-2"></i>
          {errors.submit}
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-8">
          <form onSubmit={handleSubmit}>
            {/* Required Fields */}
            <div className="card mb-4">
              <div className="card-body p-4">
                <div className="form-section">
                  <div className="form-section-title">
                    <i className="bi bi-person-fill"></i>
                    Required Information
                    <span className="badge bg-danger ms-2" style={{ fontSize: '0.68rem' }}>Minimum</span>
                  </div>

                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label fw-semibold" htmlFor="farmer-name">Full Name *</label>
                      <input
                        type="text"
                        className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                        id="farmer-name"
                        placeholder="Enter farmer's full name"
                        value={form.name}
                        onChange={e => handleChange('name', e.target.value)}
                      />
                      {errors.name && <div className="invalid-feedback">{errors.name}</div>}
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold" htmlFor="farmer-phone">Phone Number *</label>
                      <input
                        type="tel"
                        className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
                        id="farmer-phone"
                        placeholder="10-digit mobile number"
                        maxLength={10}
                        value={form.phone}
                        onChange={e => handleChange('phone', e.target.value.replace(/\D/g, ''))}
                      />
                      {errors.phone && <div className="invalid-feedback">{errors.phone}</div>}
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold" htmlFor="farmer-state">State *</label>
                      <select
                        className={`form-select ${errors.state ? 'is-invalid' : ''}`}
                        id="farmer-state"
                        value={form.state}
                        onChange={e => handleChange('state', e.target.value)}
                      >
                        <option value="">Select State</option>
                        <option value="Uttar Pradesh">Uttar Pradesh</option>
                      </select>
                      {errors.state && <div className="invalid-feedback">{errors.state}</div>}
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold" htmlFor="farmer-fpo">FPO (Optional)</label>
                      <select
                        className="form-select"
                        id="farmer-fpo"
                        value={form.fpo_id}
                        onChange={e => handleChange('fpo_id', e.target.value)}
                      >
                        <option value="">No FPO</option>
                        {fpos.map(f => (
                          <option key={f.id} value={f.id}>{f.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Fields */}
            <div className="card mb-4">
              <div className="card-body p-4">
                <div className="form-section">
                  <div className="form-section-title">
                    <i className="bi bi-geo-alt-fill"></i>
                    Additional Details
                    <span className="badge ms-2" style={{ background: 'var(--agri-primary-bg)', color: 'var(--agri-primary)', fontSize: '0.68rem' }}>Optional</span>
                  </div>

                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label fw-semibold" htmlFor="farmer-village">Village</label>
                      <input type="text" className="form-control" id="farmer-village" placeholder="Village name"
                        value={form.village} onChange={e => handleChange('village', e.target.value)} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold" htmlFor="farmer-district">District</label>
                      <input type="text" className="form-control" id="farmer-district" placeholder="District name"
                        value={form.district} onChange={e => handleChange('district', e.target.value)} />
                    </div>
                    <div className="col-12">
                      <label className="form-label fw-semibold" htmlFor="farmer-address">Full Address</label>
                      <textarea className="form-control" id="farmer-address" rows={2} placeholder="Complete address"
                        value={form.address} onChange={e => handleChange('address', e.target.value)} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Aadhaar */}
            <div className="card mb-4">
              <div className="card-body p-4">
                <div className="form-section">
                  <div className="form-section-title">
                    <i className="bi bi-shield-lock-fill"></i>
                    Aadhaar (Optional)
                  </div>

                  <div className="alert" style={{ background: '#FFF3E0', border: '1px solid #FFE0B2', borderRadius: 'var(--agri-radius-sm)', fontSize: '0.82rem', color: '#E65100' }}>
                    <i className="bi bi-info-circle-fill me-2"></i>
                    <strong>Why we ask:</strong> Aadhaar is collected solely to enable future linking with government land records (Bhoomi). It is encrypted at rest and never shared.
                  </div>

                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label fw-semibold" htmlFor="farmer-aadhaar">Aadhaar Number</label>
                      <input
                        type="text"
                        className={`form-control ${errors.aadhaar ? 'is-invalid' : ''}`}
                        id="farmer-aadhaar"
                        placeholder="12-digit Aadhaar number"
                        maxLength={14}
                        value={form.aadhaar}
                        onChange={e => handleChange('aadhaar', e.target.value)}
                      />
                      {errors.aadhaar && <div className="invalid-feedback">{errors.aadhaar}</div>}
                    </div>
                  </div>

                  {form.aadhaar && (
                    <div className="form-check mt-3">
                      <input
                        className={`form-check-input ${errors.aadhaarConsent ? 'is-invalid' : ''}`}
                        type="checkbox"
                        id="aadhaar-consent"
                        checked={form.aadhaarConsent}
                        onChange={e => handleChange('aadhaarConsent', e.target.checked)}
                      />
                      <label className="form-check-label" htmlFor="aadhaar-consent" style={{ fontSize: '0.82rem' }}>
                        I confirm that the farmer has given explicit consent to store their Aadhaar number for the purpose of future government land record linkage, as per the Digital Personal Data Protection Act, 2023.
                      </label>
                      {errors.aadhaarConsent && <div className="invalid-feedback d-block">{errors.aadhaarConsent}</div>}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-3">
              <button type="submit" className="btn btn-primary flex-grow-1 flex-md-grow-0" disabled={saving}>
                {saving ? <><span className="spinner-border spinner-border-sm me-2"></span>Registering...</> : <><i className="bi bi-check-lg me-2"></i>Register Farmer</>}
              </button>
              <Link href="/farmers" className="btn btn-outline-primary flex-grow-1 flex-md-grow-0">Cancel</Link>
            </div>
          </form>
        </div>

        {/* Completeness Sidebar */}
        <div className="col-lg-4">
          <div className="card" style={{ position: 'sticky', top: 'calc(var(--topnav-height) + 28px)' }}>
            <div className="card-body p-4 text-center">
              <h6 className="fw-bold mb-3" style={{ fontSize: '0.88rem' }}>Profile Completeness</h6>
              <div style={{ position: 'relative', width: '120px', height: '120px', margin: '0 auto 16px' }}>
                <svg width="120" height="120" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="60" cy="60" r="52" fill="none" stroke="var(--agri-border-light)" strokeWidth="8" />
                  <circle cx="60" cy="60" r="52" fill="none"
                    stroke={getCompletenessColor()}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 52}
                    strokeDashoffset={2 * Math.PI * 52 * (1 - completeness / 100)}
                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                  />
                </svg>
                <div style={{
                  position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                  fontSize: '1.4rem', fontWeight: 800, color: getCompletenessColor()
                }}>
                  {completeness}%
                </div>
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--agri-text-secondary)' }}>
                Fill in more fields to increase the farmer&apos;s profile completeness score.
              </p>

              <div className="text-start mt-3">
                {allFields.map(field => (
                  <div key={field} className="d-flex align-items-center gap-2 mb-2" style={{ fontSize: '0.82rem' }}>
                    <i className={`bi ${form[field]?.toString().trim() ? 'bi-check-circle-fill text-success' : 'bi-circle text-muted'}`}></i>
                    <span style={{ textTransform: 'capitalize' }}>{field === 'aadhaar' ? 'Aadhaar' : field}</span>
                    {requiredFields.includes(field) && <span className="badge bg-danger" style={{ fontSize: '0.6rem', padding: '2px 5px' }}>Required</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
