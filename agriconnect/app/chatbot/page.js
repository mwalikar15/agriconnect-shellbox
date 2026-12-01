'use client';

import { useState } from 'react';
import BRAND_CONFIG from '../config/branding';

export default function ChatbotPage() {
  const [messages, setMessages] = useState([
    { role: 'system', content: `${BRAND_CONFIG.name} Multilingual AI Assistant` },
    { role: 'assistant', content: `Namaste! I am your ${BRAND_CONFIG.name} Assistant. How can I help you today? You can ask me about weather, fertilizers, crop diseases, or government schemes.` }
  ]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState('en');

  const handleSend = (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const newMsgs = [...messages, { role: 'user', content: input }];
    setMessages(newMsgs);
    setInput('');

    // Mock AI response logic
    setTimeout(() => {
      let response = '';
      const text = input.toLowerCase();
      
      if (text.includes('weather') || text.includes('rain')) {
         response = language === 'en' ? 'There is a high chance of heavy rainfall in the next 48 hours. Please ensure your fields have proper drainage.' : 'अगले 48 घंटों में भारी बारिश की संभावना है। कृपया सुनिश्चित करें कि आपके खेतों में उचित जल निकासी हो।';
      } else if (text.includes('fertilizer') || text.includes('urea')) {
         response = language === 'en' ? 'For Paddy at the tillering stage, it is recommended to apply 35kg/acre of Urea and 20kg/acre of DAP.' : 'कल्ले निकलने की अवस्था में धान के लिए 35 किग्रा/एकड़ यूरिया और 20 किग्रा/एकड़ डीएपी डालने की सलाह दी जाती है।';
      } else {
         response = language === 'en' ? 'I am currently a mock assistant. I can help with weather and fertilizer queries. Try asking "what is the weather?"' : 'मैं अभी एक मॉक असिस्टेंट हूँ। मैं मौसम और उर्वरक के बारे में बता सकता हूँ।';
      }

      setMessages([...newMsgs, { role: 'assistant', content: response }]);
    }, 1000);
  };

  return (
    <div style={{ height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column' }}>
      <div className="page-header d-flex justify-content-between align-items-center mb-3">
        <div>
          <h1 className="page-title d-flex align-items-center gap-2">
            <i className="bi bi-robot text-primary"></i> {BRAND_CONFIG.name} AI
          </h1>
        </div>
        <div>
          <select className="form-select form-select-sm" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="en">English</option>
            <option value="hi">हिंदी (Hindi)</option>
            <option value="kn">ಕನ್ನಡ (Kannada)</option>
          </select>
        </div>
      </div>

      <div className="card flex-grow-1 d-flex flex-column" style={{ overflow: 'hidden' }}>
         <div className="chat-messages flex-grow-1 p-4" style={{ overflowY: 'auto', background: '#F8F9FA' }}>
            {messages.map((msg, idx) => {
               if (msg.role === 'system') {
                  return <div key={idx} className="text-center mb-4"><span className="badge bg-light text-secondary border px-3 py-2">{msg.content}</span></div>
               }

               const isUser = msg.role === 'user';
               return (
                  <div key={idx} className={`d-flex mb-3 ${isUser ? 'justify-content-end' : 'justify-content-start'}`}>
                     {!isUser && (
                        <div className="me-2 mt-auto" style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--agri-primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                           <i className="bi bi-robot"></i>
                        </div>
                     )}
                     <div style={{ 
                        maxWidth: '75%', 
                        padding: '12px 16px', 
                        borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                        background: isUser ? 'var(--agri-primary)' : '#fff',
                        color: isUser ? '#fff' : 'var(--agri-text-primary)',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                        border: isUser ? 'none' : '1px solid var(--agri-border-light)'
                     }}>
                        {msg.content}
                     </div>
                  </div>
               )
            })}
         </div>
         <div className="chat-input p-3 bg-white" style={{ borderTop: '1px solid var(--agri-border-light)' }}>
            <form onSubmit={handleSend} className="d-flex gap-2">
               <button type="button" className="btn btn-light border text-muted" title="Voice Input (Mock)">
                  <i className="bi bi-mic-fill"></i>
               </button>
               <input 
                  type="text" 
                  className="form-control" 
                  placeholder={language === 'en' ? 'Type your question...' : 'अपना प्रश्न टाइप करें...'} 
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
               />
               <button type="submit" className="btn btn-primary px-4">
                  <i className="bi bi-send-fill"></i>
               </button>
            </form>
         </div>
      </div>
    </div>
  );
}
