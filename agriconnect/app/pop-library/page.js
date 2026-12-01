'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '../lib/AuthContext';
import { crops } from '../lib/mockData';

const INITIAL_POPS = [
  {
    id: 1,
    cropName: "Paddy (Rice)",
    popName: "Kharif Paddy Standard Package of Practices",
    uploadDate: "15/06/2026",
    uploadedBy: "Dr. Priya Iyer",
    fileName: "paddy_kharif_pop.csv",
    headers: ["Stage", "Duration", "Recommendation"],
    rows: [
      { Stage: "Sowing", Duration: "0-5 Days", Recommendation: "Prepare soil with organic manure. Apply seed treatment of Carbendazim." },
      { Stage: "Tillering", Duration: "25-30 Days", Recommendation: "Apply 30kg Nitrogen fertilizer per acre. Maintain shallow water level (2-3 cm)." },
      { Stage: "Panicle Initiation", Duration: "60-65 Days", Recommendation: "Apply second dose of Nitrogen and Potassium. Check for leaf folder pest." },
      { Stage: "Flowering", Duration: "85-90 Days", Recommendation: "Keep fields flooded. Avoid any chemical sprays during active flowering." },
      { Stage: "Harvesting", Duration: "110-120 Days", Recommendation: "Drain fields 10 days before harvest. Harvest when 80-85% grains turn golden." }
    ]
  },
  {
    id: 2,
    cropName: "Wheat",
    popName: "Rabi Wheat High Yielding SOP",
    uploadDate: "20/06/2026",
    uploadedBy: "Dr. Priya Iyer",
    fileName: "wheat_rabi_pop.csv",
    headers: ["Stage", "Duration", "Recommendation"],
    rows: [
      { Stage: "Field Preparation", Duration: "Before Sowing", Recommendation: "Plough 2-3 times. Apply 4 tons of Farm Yard Manure (FYM) per acre." },
      { Stage: "Sowing", Duration: "Day 0", Recommendation: "Use seed rate of 40kg/acre. Maintain row-to-row spacing of 22.5 cm." },
      { Stage: "Crown Root Initiation", Duration: "20-25 Days", Recommendation: "First irrigation is critical. Apply first dose of Nitrogen (Urea)." },
      { Stage: "Tillering to Jointing", Duration: "40-45 Days", Recommendation: "Second irrigation. Spray weedicide if broadleaf weeds appear." },
      { Stage: "Milking Stage", Duration: "80-85 Days", Recommendation: "Fourth irrigation. Protect crop from hot westerly winds." }
    ]
  }
];

export default function PopLibraryPage() {
  const { user } = useAuth();
  const [pops, setPops] = useState([]);
  const [selectedPop, setSelectedPop] = useState(null);
  
  // Form states
  const [cropId, setCropId] = useState('');
  const [popName, setPopName] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');

  // Access check
  const canUpload = user?.role === 'agronomist' || user?.role === 'system_admin';

  // Load from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('agriconnect_pops');
    if (stored) {
      try {
        setPops(JSON.parse(stored));
      } catch (e) {
        setPops(INITIAL_POPS);
      }
    } else {
      setPops(INITIAL_POPS);
      localStorage.setItem('agriconnect_pops', JSON.stringify(INITIAL_POPS));
    }
  }, []);

  // Save pops helper
  const savePops = (updatedPops) => {
    setPops(updatedPops);
    localStorage.setItem('agriconnect_pops', JSON.stringify(updatedPops));
  };

  // Download CSV template
  const handleDownloadTemplate = () => {
    const csvContent = "Stage,Duration,Recommendation\n" +
      "Sowing,0-5 Days,\"Prepare soil with organic manure. Apply seed treatment of Carbendazim.\"\n" +
      "Tillering,25-30 Days,\"Apply 30kg Nitrogen fertilizer per acre. Maintain shallow water level (2-3 cm).\"\n" +
      "Panicle Initiation,60-65 Days,\"Apply second dose of Nitrogen and Potassium. Check for leaf folder pest.\"\n" +
      "Flowering,85-90 Days,\"Keep fields flooded. Avoid any chemical sprays during active flowering.\"\n" +
      "Harvesting,110-120 Days,\"Drain fields 10 days before harvest. Harvest when 80-85% grains turn golden.\"";
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "crop_pop_template.csv");
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // CSV Parser
  const parseCSV = (text) => {
    const lines = text.split(/\r?\n/);
    if (lines.length === 0) return { headers: [], rows: [] };
    
    // Header row
    const rawHeaders = lines[0].split(',');
    const headers = rawHeaders.map(h => h.trim().replace(/^["']|["']$/g, ''));
    
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const row = [];
      let insideQuote = false;
      let entry = '';
      
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"') {
          insideQuote = !insideQuote;
        } else if (char === ',' && !insideQuote) {
          row.push(entry.trim().replace(/^["']|["']$/g, ''));
          entry = '';
        } else {
          entry += char;
        }
      }
      row.push(entry.trim().replace(/^["']|["']$/g, ''));
      
      const rowObj = {};
      headers.forEach((header, index) => {
        rowObj[header] = row[index] || '';
      });
      rows.push(rowObj);
    }
    
    return { headers, rows };
  };

  // Handle upload submit
  const handleUploadSubmit = (e) => {
    e.preventDefault();
    setUploadError('');
    setUploadSuccess('');

    if (!cropId) {
      setUploadError('Please select a crop.');
      return;
    }
    if (!popName.trim()) {
      setUploadError('Please enter a POP Name.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Please select a CSV file.');
      return;
    }

    const selectedCrop = crops.find(c => c.id === parseInt(cropId));
    if (!selectedCrop) {
      setUploadError('Invalid crop selected.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target.result;
        const { headers, rows } = parseCSV(text);

        if (headers.length === 0 || rows.length === 0) {
          setUploadError('Failed to parse CSV. Make sure it contains a header row and data.');
          return;
        }

        const now = new Date();
        const newPop = {
          id: Date.now(),
          cropName: selectedCrop.name,
          popName: popName.trim(),
          uploadDate: now.toLocaleDateString('en-GB'),
          uploadedBy: user?.name || 'Dr. Priya Iyer',
          fileName: selectedFile.name,
          headers,
          rows
        };

        const updated = [newPop, ...pops];
        savePops(updated);
        
        // Reset form
        setCropId('');
        setPopName('');
        setSelectedFile(null);
        setUploadSuccess('Package of Practice uploaded and parsed successfully!');
        
        // Clear file input manually
        const fileInput = document.getElementById('popCsvFile');
        if (fileInput) fileInput.value = '';
      } catch (err) {
        setUploadError('Error reading or parsing CSV file.');
      }
    };

    reader.onerror = () => {
      setUploadError('Error reading file.');
    };

    reader.readAsText(selectedFile);
  };

  // Delete POP
  const handleDeletePop = (id) => {
    if (confirm('Are you sure you want to delete this POP library record?')) {
      const updated = pops.filter(p => p.id !== id);
      savePops(updated);
    }
  };

  return (
    <div className="container-fluid py-2">
      {/* Page Header */}
      <div className="mb-4">
        <h1 
          style={{ 
            fontFamily: "Georgia, 'Times New Roman', serif", 
            fontSize: '2.5rem', 
            fontWeight: '700',
            color: '#0A2B16',
            margin: '0' 
          }}
        >
          POP Library
        </h1>
        <p className="text-muted m-0" style={{ fontSize: '0.95rem' }}>
          Crop Packages of Practices (POP) management
        </p>
      </div>

      {/* Agronomist Upload Panel */}
      {canUpload && (
        <div className="card shadow-sm border-0 mb-4" style={{ borderRadius: '16px', borderLeft: '5px solid #1B5E37' }}>
          <div className="card-body p-4">
            <h5 
              className="mb-3"
              style={{ 
                fontFamily: "Georgia, 'Times New Roman', serif", 
                fontWeight: '700',
                color: '#0A2B16' 
              }}
            >
              Upload Crop POP CSV
            </h5>
            
            {uploadError && <div className="alert alert-danger py-2 px-3" style={{ fontSize: '0.9rem', borderRadius: '8px' }}>{uploadError}</div>}
            {uploadSuccess && <div className="alert alert-success py-2 px-3" style={{ fontSize: '0.9rem', borderRadius: '8px' }}>{uploadSuccess}</div>}

            <form onSubmit={handleUploadSubmit} className="row g-3 align-items-end">
              <div className="col-md-3">
                <label className="form-label fw-bold mb-1" style={{ fontSize: '0.85rem', color: '#546E54' }}>CROP *</label>
                <select 
                  className="form-select" 
                  value={cropId} 
                  onChange={(e) => setCropId(e.target.value)}
                  style={{ borderRadius: '8px', border: '1.5px solid #D5E5D5' }}
                >
                  <option value="">Select Crop...</option>
                  {crops.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold mb-1" style={{ fontSize: '0.85rem', color: '#546E54' }}>POP NAME *</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Sowing & Irrigation SOP"
                  value={popName}
                  onChange={(e) => setPopName(e.target.value)}
                  style={{ borderRadius: '8px', border: '1.5px solid #D5E5D5' }}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold mb-1" style={{ fontSize: '0.85rem', color: '#546E54' }}>CSV FILE *</label>
                <input 
                  id="popCsvFile"
                  type="file" 
                  accept=".csv"
                  className="form-control"
                  onChange={(e) => setSelectedFile(e.target.files[0])}
                  style={{ borderRadius: '8px', border: '1.5px solid #D5E5D5' }}
                />
              </div>
              <div className="col-md-3 d-flex gap-2">
                <button 
                  type="submit" 
                  className="btn btn-primary flex-grow-1"
                  style={{ background: '#1B5E37', borderColor: '#1B5E37', borderRadius: '8px', fontWeight: '600' }}
                >
                  <i className="bi bi-upload me-2"></i>Upload
                </button>
                <button 
                  type="button" 
                  onClick={handleDownloadTemplate}
                  title="Download Sample CSV Template"
                  className="btn btn-outline-secondary"
                  style={{ borderRadius: '8px', border: '1.5px solid #C8D8C8', color: '#546E54' }}
                >
                  <i className="bi bi-file-earmark-arrow-down"></i>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POP List Table */}
      <div className="card shadow-sm border-0" style={{ borderRadius: '16px', overflow: 'hidden' }}>
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead style={{ background: '#F8FAF6' }}>
              <tr>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>CROP</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>POP NAME</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>UPLOAD DATE</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>UPLOAD BY</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>UPLOADED FILE</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', width: '120px' }}></th>
              </tr>
            </thead>
            <tbody>
              {pops.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5 text-muted">
                    No Package of Practice templates uploaded yet.
                  </td>
                </tr>
              ) : (
                pops.map((pop) => (
                  <tr key={pop.id} style={{ borderBottom: '1px solid #F0F4F0' }}>
                    <td style={{ padding: '18px 16px', fontWeight: '600', color: '#1B5E37' }}>
                      {pop.cropName}
                    </td>
                    <td style={{ padding: '18px 16px', color: '#1A2E1A', fontWeight: '500' }}>
                      {pop.popName}
                    </td>
                    <td style={{ padding: '18px 16px', color: '#546E54' }}>{pop.uploadDate}</td>
                    <td style={{ padding: '18px 16px', color: '#1A2E1A' }}>{pop.uploadedBy}</td>
                    <td style={{ padding: '18px 16px', color: '#546E54' }}>
                      <span className="d-flex align-items-center gap-1">
                        <i className="bi bi-file-earmark-spreadsheet text-success"></i>
                        {pop.fileName}
                      </span>
                    </td>
                    <td style={{ padding: '18px 16px', textAlign: 'right' }}>
                      <div className="d-flex gap-2 justify-content-end">
                        <button 
                          onClick={() => setSelectedPop(pop)}
                          className="btn btn-light btn-sm d-inline-flex align-items-center gap-1"
                          style={{
                            border: '1px solid #D5E5D5',
                            background: '#FFFFFF',
                            borderRadius: '8px',
                            padding: '6px 12px',
                            color: '#546E54',
                            fontWeight: '500'
                          }}
                        >
                          <i className="bi bi-eye"></i> View
                        </button>
                        {canUpload && (
                          <button 
                            onClick={() => handleDeletePop(pop.id)}
                            className="btn btn-outline-danger btn-sm"
                            style={{
                              borderRadius: '8px',
                              padding: '6px 10px',
                            }}
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ============================================================ */}
      {/* POP DETAILS VIEWER MODAL */}
      {/* ============================================================ */}
      {selectedPop && (
        <div 
          className="modal-overlay" 
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(15, 33, 21, 0.4)',
            backdropFilter: 'blur(4px)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setSelectedPop(null)}
        >
          <div 
            className="modal-content-card"
            style={{
              background: '#FFFFFF',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '800px',
              boxShadow: '0 12px 40px rgba(10, 43, 22, 0.15)',
              overflow: 'hidden',
              animation: 'slideUp 0.3s ease'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="d-flex justify-content-between align-items-center p-4" style={{ borderBottom: '1px solid #F0F4F0' }}>
              <div>
                <h5 
                  style={{ 
                    fontFamily: "Georgia, 'Times New Roman', serif", 
                    fontSize: '1.4rem', 
                    fontWeight: '700',
                    color: '#0A2B16',
                    margin: '0' 
                  }}
                >
                  POP Details: {selectedPop.cropName}
                </h5>
                <span className="text-muted" style={{ fontSize: '0.85rem' }}>
                  {selectedPop.popName} (Source: {selectedPop.fileName})
                </span>
              </div>
              <button 
                onClick={() => setSelectedPop(null)}
                className="btn-close"
                style={{ cursor: 'pointer' }}
                aria-label="Close"
              />
            </div>

            {/* Modal Body */}
            <div className="p-4" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              <div className="table-responsive" style={{ border: '1px solid #E8F0E8', borderRadius: '12px', overflow: 'hidden' }}>
                <table className="table mb-0 align-middle">
                  <thead style={{ background: '#F8FAF6' }}>
                    <tr>
                      {selectedPop.headers.map((header) => (
                        <th key={header} style={{ borderBottom: '2px solid #D5E5D5', padding: '12px 16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>
                          {header.toUpperCase()}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPop.rows.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #F0F4F0' }}>
                        {selectedPop.headers.map((header) => (
                          <td 
                            key={header} 
                            style={{ 
                              padding: '14px 16px', 
                              fontSize: '0.9rem', 
                              color: header.toLowerCase() === 'stage' ? '#1B5E37' : '#1A2E1A',
                              fontWeight: header.toLowerCase() === 'stage' ? '600' : 'normal'
                            }}
                          >
                            {row[header]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 text-end" style={{ borderTop: '1px solid #F0F4F0', background: '#FAFBF9' }}>
              <button
                type="button"
                onClick={() => setSelectedPop(null)}
                className="btn btn-outline-secondary px-4"
                style={{
                  border: '1px solid #C8D8C8',
                  color: '#546E54',
                  background: '#FFFFFF',
                  borderRadius: '8px',
                  fontWeight: '600'
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
