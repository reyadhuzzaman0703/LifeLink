import React, { useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

// ডিফল্টভাবে ২ ঘণ্টা পরের সময় (datetime-local ইনপুট ফরম্যাটে)
const getDefaultNeededAt = () => {
  const future = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const offset = future.getTimezoneOffset() * 60000;
  return new Date(future.getTime() - offset).toISOString().slice(0, 16);
};

export default function CreateRequest({ onAddRequest, currentUser }) {
  const [formData, setFormData] = useState({
    patientName: '',
    bloodGroup: 'O+',
    hospital: '',
    location: currentUser?.location || '',
    units: 1,
    urgency: 'emergency', // ব্যাকএন্ড enum: 'emergency' | 'normal'
    neededAt: getDefaultNeededAt(),
    contactPhone: currentUser?.phone || '',
    reason: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedPatient = formData.patientName.trim();
    const trimmedHospital = formData.hospital.trim();
    const trimmedLocation = formData.location.trim();
    const trimmedPhone = formData.contactPhone.trim();

    if (!trimmedPatient || !trimmedHospital || !trimmedLocation) {
      setError('Please fill in Patient Name, Hospital, and City/Area.');
      return;
    }

    const neededDate = new Date(formData.neededAt);
    if (Number.isNaN(neededDate.getTime()) || neededDate <= new Date()) {
      setError('Please select a valid future date and time when blood is needed.');
      return;
    }

    const units = Math.min(10, Math.max(1, Number(formData.units) || 1));

    // ব্যাকএন্ড BloodRequest মডেলের সাথে সামঞ্জস্যপূর্ণ reason ও payload
    const formattedReason = formData.reason.trim()
      ? `Patient: ${trimmedPatient} — ${formData.reason.trim()}`
      : `Patient: ${trimmedPatient}`;

    const payload = {
      bloodGroup: formData.bloodGroup,
      units,
      hospital: trimmedHospital,
      location: trimmedLocation,
      urgency: formData.urgency, // 'emergency' | 'normal'
      neededAt: neededDate.toISOString(),
      reason: formattedReason.slice(0, 300),
      ...(trimmedPhone && { contactPhone: trimmedPhone }),
    };

    setLoading(true);

    try {
      const token = localStorage.getItem('lifelink_token');
      const response = await fetch(`${API_BASE_URL}/blood-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create blood request.');
      }

      const createdRequest = data.bloodRequest || data.request || data;
      onAddRequest?.(createdRequest);
    } catch (err) {
      setError(err.message || 'Unable to broadcast blood request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dark-card create-req-card">
      <div className="create-req-header">
        <h2 className="create-req-title">🩸 Post Emergency Blood Request</h2>
        <p className="create-req-subtitle">
          Fill in patient details to alert nearby matching donors immediately
        </p>
      </div>

      {!currentUser?.locationPoint?.coordinates?.length && (
        <div
          style={{
            background: 'rgba(245, 158, 11, 0.15)',
            border: '1px solid rgba(245, 158, 11, 0.4)',
            color: '#fbbf24',
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            marginBottom: '14px',
          }}
        >
          ⚠️ Tip: Make sure your GPS location is saved in the sidebar map so our radius matcher
          can find nearby donors automatically.
        </div>
      )}

      {error && (
        <div className="auth-error" style={{ marginBottom: '14px' }}>
          ⚠️ {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="create-req-form">
        <div>
          <label className="form-label">Select Required Blood Group *</label>
          <div className="bg-selector-grid">
            {BLOOD_GROUPS.map((bg) => (
              <button
                key={bg}
                type="button"
                disabled={loading}
                onClick={() => setFormData({ ...formData, bloodGroup: bg })}
                className={`bg-select-btn ${formData.bloodGroup === bg ? 'active' : ''}`}
              >
                {bg}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-2">
          <div>
            <label className="form-label">Patient Full Name *</label>
            <input
              className="dark-input"
              type="text"
              required
              placeholder="Enter patient's full name"
              value={formData.patientName}
              onChange={(e) => setFormData({ ...formData, patientName: e.target.value })}
            />
          </div>

          <div>
            <label className="form-label">Required Units / Bags *</label>
            <input
              className="dark-input"
              type="number"
              min="1"
              max="10"
              required
              value={formData.units}
              onChange={(e) => setFormData({ ...formData, units: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="form-label">Hospital Name & Ward *</label>
          <input
            className="dark-input"
            type="text"
            required
            placeholder="e.g., Mymensingh Medical College Hospital, Ward-4"
            value={formData.hospital}
            onChange={(e) => setFormData({ ...formData, hospital: e.target.value })}
          />
        </div>

        <div className="grid-2">
          <div>
            <label className="form-label">City / Area *</label>
            <input
              className="dark-input"
              type="text"
              required
              placeholder="e.g., Mymensingh, Bangladesh"
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
            />
          </div>

          <div>
            <label className="form-label">Attendant Contact Number</label>
            <input
              className="dark-input"
              type="tel"
              placeholder="017XXXXXXXX"
              value={formData.contactPhone}
              onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
            />
          </div>
        </div>

        <div className="grid-2">
          <div>
            <label className="form-label">Urgency Level *</label>
            <select
              className="dark-select"
              value={formData.urgency}
              onChange={(e) => setFormData({ ...formData, urgency: e.target.value })}
            >
              <option value="emergency">🚨 Emergency (5-min Radius Expansion)</option>
              <option value="normal">📅 Normal / Scheduled (1-hr Expansion)</option>
            </select>
          </div>

          <div>
            <label className="form-label">Blood Needed By (Date & Time) *</label>
            <input
              className="dark-input"
              type="datetime-local"
              required
              value={formData.neededAt}
              onChange={(e) => setFormData({ ...formData, neededAt: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="form-label">Medical Reason / Notes (Optional)</label>
          <input
            className="dark-input"
            type="text"
            maxLength={220}
            placeholder="e.g., Emergency surgery, Thalassemia transfusion, Accident"
            value={formData.reason}
            onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn btn-crimson create-req-submit"
        >
          {loading ? '📡 Broadcasting & Matching Donors...' : '🚨 Broadcast Blood Request Now'}
        </button>
      </form>
    </div>
  );
}