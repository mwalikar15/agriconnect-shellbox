'use client';

import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function SupportPage() {
  const [tickets, setTickets] = useState([]);
  const [activeTab, setActiveTab] = useState('All'); // 'All' | 'Open' | 'Resolved'
  const [loading, setLoading] = useState(true);
  
  // Modal states
  const [isRaiseModalOpen, setIsRaiseModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  
  // New ticket form states
  const [newQuestion, setNewQuestion] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [saving, setSaving] = useState(false);
  
  // Post answer state
  const [answerText, setAnswerText] = useState('');
  const [postingAnswer, setPostingAnswer] = useState(false);

  const loadTickets = async () => {
    try {
      setLoading(true);
      const data = await api.getTickets();
      setTickets(data.tickets || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const handleRaiseTicket = async (e) => {
    e.preventDefault();
    if (!newQuestion.trim()) return;

    setSaving(true);
    try {
      await api.createTicket({
        question: newQuestion,
        category: newCategory.trim() || 'General',
      });
      setNewQuestion('');
      setNewCategory('');
      setIsRaiseModalOpen(false);
      loadTickets();
    } catch (err) {
      console.error(err);
      alert('Failed to raise ticket');
    } finally {
      setSaving(false);
    }
  };

  const handlePostAnswer = async (e) => {
    e.preventDefault();
    if (!answerText.trim() || !selectedTicket) return;

    setPostingAnswer(true);
    try {
      await api.createAnswer(selectedTicket.id, {
        answer_text: answerText,
      });
      setAnswerText('');
      const answersData = await api.getTicketAnswers(selectedTicket.id);
      setSelectedTicket(prev => ({ ...prev, answers: answersData.answers || [] }));
      loadTickets();
    } catch (err) {
      console.error(err);
      alert('Failed to post answer');
    } finally {
      setPostingAnswer(false);
    }
  };

  const handleMarkResolved = async () => {
    if (!selectedTicket) return;
    try {
      await api.resolveTicket(selectedTicket.id);
      setSelectedTicket(prev => ({ ...prev, status: 'Resolved' }));
      loadTickets();
    } catch (err) {
      console.error(err);
      alert('Failed to resolve ticket');
    }
  };

  const openTicketDetails = async (ticket) => {
    try {
      setSelectedTicket({ ...ticket, answers: [] }); // Set initially empty or loading
      const answersData = await api.getTicketAnswers(ticket.id);
      setSelectedTicket({ ...ticket, answers: answersData.answers || [] });
    } catch (e) {
      console.error(e);
      setSelectedTicket({ ...ticket, answers: [] });
    }
  };

  const filteredTickets = tickets.filter(t => {
    if (activeTab === 'All') return true;
    return t.status.toLowerCase() === activeTab.toLowerCase();
  });

  return (
    <div className="container-fluid py-2">
      {/* Page Header */}
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
        <div>
          <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '2.5rem', fontWeight: '700', color: '#0A2B16', margin: '0' }}>
            Support
          </h1>
          <p className="text-muted m-0" style={{ fontSize: '0.95rem' }}>
            Q&amp;A between operators and agronomists
          </p>
        </div>
        <button 
          onClick={() => setIsRaiseModalOpen(true)}
          className="btn btn-primary d-flex align-items-center gap-2"
          style={{ background: '#1B5E37', borderColor: '#1B5E37', fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: '600', padding: '8px 20px', borderRadius: '8px' }}
        >
          <i className="bi bi-plus-lg"></i> New Ticket
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="d-flex gap-2 mb-4">
        {['All', 'Open', 'Resolved'].map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className="btn btn-sm"
              style={{
                background: isActive ? '#1B5E37' : '#FFFFFF',
                color: isActive ? '#FFFFFF' : '#1B5E37',
                border: '1px solid #D5E5D5',
                borderRadius: '20px',
                padding: '6px 18px',
                fontWeight: '500',
                transition: 'all 0.2s'
              }}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Tickets Table Card */}
      <div className="card shadow-sm border-0" style={{ borderRadius: '16px', overflow: 'hidden' }}>
        <div className="table-responsive">
          <table className="table mb-0 align-middle">
            <thead style={{ background: '#F8FAF6' }}>
              <tr>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>QUESTION</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>CATEGORY</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>ASKED BY</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>DATE</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', fontSize: '0.78rem', fontWeight: '700', color: '#546E54' }}>STATUS</th>
                <th style={{ borderBottom: '1px solid #E8F0E8', padding: '16px', width: '80px' }}></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="text-center py-5"><div className="spinner-border text-primary"></div></td></tr>
              ) : filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5 text-muted">
                    No tickets found in this tab.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((ticket) => (
                  <tr key={ticket.id} style={{ borderBottom: '1px solid #F0F4F0' }}>
                    <td style={{ padding: '18px 16px', fontWeight: '500', color: '#1A2E1A', maxWidth: '350px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ticket.question}
                    </td>
                    <td style={{ padding: '18px 16px' }}>
                      <span style={{ background: '#E6F4FF', color: '#0958D9', padding: '4px 12px', borderRadius: '12px', fontSize: '0.8rem', fontWeight: '500' }}>
                        {ticket.category || 'General'}
                      </span>
                    </td>
                    <td style={{ padding: '18px 16px', color: '#1A2E1A' }}>
                      {ticket.asked_by_name || 'Anonymous Farmer'}
                    </td>
                    <td style={{ padding: '18px 16px', color: '#546E54', fontSize: '0.85rem' }}>
                      {new Date(ticket.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </td>
                    <td style={{ padding: '18px 16px' }}>
                      <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        background: ticket.status === 'Open' ? '#FFF3E0' : '#E8F5E9',
                        color: ticket.status === 'Open' ? '#D87A00' : '#1B5E37',
                        padding: '4px 12px', borderRadius: '12px', fontSize: '0.8rem', fontWeight: '600',
                        border: ticket.status === 'Open' ? '1px solid #FFE0B2' : '1px solid #C8E6C9'
                      }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: ticket.status === 'Open' ? '#E65100' : '#2E7D32', display: 'inline-block' }} />
                        {ticket.status}
                      </div>
                    </td>
                    <td style={{ padding: '18px 16px', textAlign: 'right' }}>
                      <button 
                        onClick={() => openTicketDetails(ticket)}
                        className="btn btn-light btn-sm"
                        style={{ border: '1px solid #D5E5D5', background: '#FFFFFF', borderRadius: '8px', padding: '6px 10px', color: '#546E54', transition: 'all 0.2s' }}
                      >
                        <i className="bi bi-eye"></i>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RAISE SUPPORT TICKET MODAL */}
      {isRaiseModalOpen && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 33, 21, 0.4)', backdropFilter: 'blur(4px)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setIsRaiseModalOpen(false)}>
          <div className="modal-content-card" style={{ background: '#FFFFFF', borderRadius: '20px', width: '100%', maxWidth: '550px', boxShadow: '0 12px 40px rgba(10, 43, 22, 0.15)', overflow: 'hidden', animation: 'slideUp 0.3s ease' }} onClick={(e) => e.stopPropagation()}>
            <div className="d-flex justify-content-between align-items-center p-4" style={{ borderBottom: '1px solid #F0F4F0' }}>
              <h5 style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '1.4rem', fontWeight: '700', color: '#0A2B16', margin: '0' }}>Raise Support Ticket</h5>
              <button onClick={() => setIsRaiseModalOpen(false)} className="btn-close" style={{ cursor: 'pointer' }} aria-label="Close" />
            </div>
            <form onSubmit={handleRaiseTicket}>
              <div className="p-4">
                <div className="mb-4">
                  <label className="form-label fw-bold mb-2" style={{ color: '#1A2E1A', fontSize: '0.9rem' }}>Question *</label>
                  <textarea required rows="4" value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)} className="form-control" placeholder="Describe your question or issue.." style={{ border: '1.5px solid #D5E5D5', borderRadius: '8px', padding: '12px', resize: 'none', fontSize: '0.95rem' }} />
                </div>
                <div className="mb-2">
                  <label className="form-label fw-bold mb-2" style={{ color: '#1A2E1A', fontSize: '0.9rem' }}>Category</label>
                  <input type="text" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="form-control" placeholder="e.g. fertilizer, pest, irrigation" style={{ border: '1.5px solid #D5E5D5', borderRadius: '8px', padding: '10px 14px', fontSize: '0.95rem' }} />
                </div>
              </div>
              <div className="d-flex justify-content-end gap-3 p-4" style={{ borderTop: '1px solid #F0F4F0', background: '#FAFBF9' }}>
                <button type="button" onClick={() => setIsRaiseModalOpen(false)} className="btn btn-outline-secondary px-4" style={{ border: '1px solid #C8D8C8', color: '#546E54', background: '#FFFFFF', borderRadius: '8px', fontWeight: '600' }}>Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary px-4 d-flex align-items-center gap-2" style={{ background: '#1B5E37', borderColor: '#1B5E37', borderRadius: '8px', fontWeight: '600' }}>
                  {saving ? <span className="spinner-border spinner-border-sm"></span> : <><i className="bi bi-send-fill" style={{ fontSize: '0.85rem' }}></i> Submit Ticket</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TICKET DETAILS MODAL */}
      {selectedTicket && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 33, 21, 0.4)', backdropFilter: 'blur(4px)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setSelectedTicket(null)}>
          <div className="modal-content-card" style={{ background: '#FFFFFF', borderRadius: '20px', width: '100%', maxWidth: '650px', boxShadow: '0 12px 40px rgba(10, 43, 22, 0.15)', overflow: 'hidden', animation: 'slideUp 0.3s ease' }} onClick={(e) => e.stopPropagation()}>
            <div className="d-flex justify-content-between align-items-center p-4" style={{ borderBottom: '1px solid #F0F4F0' }}>
              <div className="d-flex align-items-center gap-3">
                <h5 style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '1.4rem', fontWeight: '700', color: '#0A2B16', margin: '0' }}>Ticket Details</h5>
                <span className={`badge ${selectedTicket.status === 'Resolved' ? 'bg-success' : 'bg-warning text-dark'}`}>{selectedTicket.status}</span>
              </div>
              <button onClick={() => setSelectedTicket(null)} className="btn-close" style={{ cursor: 'pointer' }} aria-label="Close" />
            </div>
            <div className="p-4" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              <div style={{ background: '#E6F4FF', borderRadius: '12px', padding: '20px', marginBottom: '24px', border: '1px solid #BAE0FF' }}>
                <div className="fw-bold mb-2" style={{ color: '#0958D9', fontSize: '0.75rem', letterSpacing: '0.08em' }}>QUESTION</div>
                <h6 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#002C8C', marginBottom: '8px' }}>{selectedTicket.question}</h6>
                <div style={{ fontSize: '0.8rem', color: '#595959' }}>
                  {selectedTicket.asked_by_name || 'Anonymous Farmer'} · {new Date(selectedTicket.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </div>
              </div>

              <div className="mb-4">
                <div className="fw-bold mb-3 d-flex justify-content-between align-items-center" style={{ color: '#546E54', fontSize: '0.85rem' }}>
                  <span>ANSWERS ({selectedTicket.answers?.length || 0})</span>
                  {selectedTicket.status === 'Open' && (
                    <button onClick={handleMarkResolved} className="btn btn-sm btn-outline-success" style={{ fontSize: '0.75rem' }}>
                      <i className="bi bi-check2-circle me-1"></i> Mark Resolved
                    </button>
                  )}
                </div>
                {(!selectedTicket.answers || selectedTicket.answers.length === 0) ? (
                  <div className="text-muted italic py-3" style={{ fontSize: '0.9rem', fontStyle: 'italic' }}>
                    No answers posted yet. Agronomists or Admins can post the first reply below.
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-3">
                    {selectedTicket.answers.map((ans) => (
                      <div key={ans.id} style={{ background: '#F8FAF6', borderRadius: '10px', padding: '16px', border: '1px solid #E8F0E8' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <div style={{ fontWeight: '600', color: '#1B5E37', fontSize: '0.85rem' }}>
                            {ans.author_name || 'Support Agent'} <span className="text-muted fw-normal" style={{ fontSize: '0.78rem' }}>({ans.author_email || 'staff'})</span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#8FA98F' }}>
                            {new Date(ans.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                          </div>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.9rem', color: '#2B4A30', whiteSpace: 'pre-line' }}>{ans.answer_text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedTicket.status === 'Open' && (
                <form onSubmit={handlePostAnswer} className="mt-4 pt-3" style={{ borderTop: '1px solid #F0F4F0' }}>
                  <div className="mb-3">
                    <label className="form-label fw-bold mb-2" style={{ color: '#1A2E1A', fontSize: '0.9rem' }}>Post Answer</label>
                    <textarea rows="3" value={answerText} onChange={(e) => setAnswerText(e.target.value)} className="form-control" placeholder="Type your answer.." style={{ border: '1.5px solid #D5E5D5', borderRadius: '8px', padding: '12px', resize: 'none', fontSize: '0.95rem' }} />
                  </div>
                  <div className="text-end">
                    <button type="submit" disabled={postingAnswer} className="btn btn-primary px-4 d-inline-flex align-items-center gap-2" style={{ background: '#1B5E37', borderColor: '#1B5E37', borderRadius: '8px', fontWeight: '600' }}>
                      {postingAnswer ? <span className="spinner-border spinner-border-sm"></span> : <><i className="bi bi-reply-fill"></i> Post Answer</>}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
