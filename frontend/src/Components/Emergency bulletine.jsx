import React, { useState, useEffect, useCallback } from 'react';
import './EmergencyBulletin.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export default function EmergencyBulletin({
  currentUser,
  bulletins: externalBulletins = [],
  onRespondSuccess,
}) {
  const [bulletins, setBulletins] = useState(externalBulletins);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [selectedHospitalMap, setSelectedHospitalMap] = useState({});
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // অ্যাডমিন ফর্ম স্টেট
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    injuredCount: 1,
    hospitalName: '',
    hospitalAddress: '',
    latitude: '23.8103',
    longitude: '90.4125',
    bloodGroup: 'O+',
    requiredUnits: 5,
  });

  const currentUserId = String(currentUser?._id || currentUser?.id || '');
  const isAdmin = currentUser?.role === 'admin' || currentUser?.isAdmin === true;

  const getAuthHeaders = useCallback(() => {
    const token = localStorage.getItem('lifelink_token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }, []);

  useEffect(() => {
    if (externalBulletins.length > 0) {
      setBulletins(externalBulletins);
    }
  }, [externalBulletins]);

  const fetchBulletins = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/emergency-bulletins`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setBulletins(Array.isArray(data) ? data : data.bulletins || []);
      }
    } catch {
      // সাইলেন্ট ফলব্যাক
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchBulletins();
  }, [fetchBulletins]);

  // ডোনারের রেসপন্স পাঠানো (POST /api/emergency-bulletins/:id/respond)
  const handleDonorRespond = async (bulletin) => {
    const bId = bulletin._id;
    const hospitals = bulletin.hospitals || [];
    const chosenHospitalId =
      selectedHospitalMap[bId] || hospitals[0]?._id || undefined;

    setActionLoadingId(bId);
    setError('');
    setSuccessMsg('');

    try {
      const res = await fetch(`${API_BASE_URL}/emergency-bulletins/${bId}/respond`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          response: 'going',
          ...(chosenHospitalId && { hospitalId: chosenHospitalId }),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to register emergency response.');
      }

      setSuccessMsg('🚑 Emergency response confirmed! Hospital emergency desk has been alerted.');
      await fetchBulletins();
      onRespondSuccess?.(bulletin, data);
    } catch (err) {
      setError(err.message || 'Unable to send response.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // অ্যাডমিন: নতুন ইমার্জেন্সি বুলেটিন পাবলিশ করা
  const handleCreateBulletin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const lng = parseFloat(formData.longitude);
    const lat = parseFloat(formData.latitude);

    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      setError('Please enter valid latitude and longitude coordinates.');
      return;
    }

    const payload = {
      title: formData.title.trim(),
      description: formData.description.trim(),
      injuredCount: Number(formData.injuredCount) || 0,
      hospitals: [
        {
          name: formData.hospitalName.trim(),
          address: formData.hospitalAddress.trim(),
          locationPoint: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          bloodRequirements: [
            {
              bloodGroup: formData.bloodGroup,
              requiredUnits: Number(formData.requiredUnits) || 1,
            },
          ],
        },
      ],
    };

    setActionLoadingId('create');
    try {
      const res = await fetch(`${API_BASE_URL}/emergency-bulletins`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to create emergency bulletin.');
      }

      const created = data.bulletin || data;
      setBulletins((prev) => [created, ...prev]);
      setShowCreateForm(false);
      setSuccessMsg('🚨 Emergency Bulletin broadcasted to eligible donors within 20 km!');
      setFormData((prev) => ({ ...prev, title: '', description: '' }));
    } catch (err) {
      setError(err.message || 'Failed to broadcast bulletin.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // অ্যাডমিন: বুলেটিন বন্ধ করা (PATCH /api/emergency-bulletins/:id/close)
  const handleCloseBulletin = async (bId) => {
    if (!window.confirm('Close this emergency bulletin and stop further alerts?')) return;

    setActionLoadingId(bId);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/emergency-bulletins/${bId}/close`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to close bulletin.');
      }

      setBulletins((prev) =>
        prev.map((b) => (String(b._id) === String(bId) ? { ...b, status: 'closed' } : b))
      );
      setSuccessMsg('✅ Emergency Bulletin closed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const activeBulletins = bulletins.filter((b) => (b.status || 'active') === 'active');

  return (
    <section className="eb-wrapper">
      {/* হেডার বার */}
      <div className="eb-header-bar">
        <div className="eb-header-left">
          <span className="eb-siren-badge">
            <span className="eb-pulse-dot" />
            DISASTER & MASS CASUALTY ALERT
          </span>
          <h2 className="eb-main-title">🚨 Emergency Blood Bulletins</h2>
          <p className="eb-subtitle">
            High-priority hospital broadcasts within 20 km radius for major emergencies
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            className="eb-btn eb-btn-primary"
            onClick={() => setShowCreateForm((prev) => !prev)}
          >
            {showCreateForm ? '✖ Cancel Broadcast' : '➕ Broadcast New Bulletin'}
          </button>
        )}
      </div>

      {/* ফিডব্যাক মেসেজ */}
      {error && <div className="eb-alert eb-alert-error">⚠️ {error}</div>}
      {successMsg && <div className="eb-alert eb-alert-success">{successMsg}</div>}

      {/* অ্যাডমিন বুলেটিন তৈরির ফর্ম */}
      {isAdmin && showCreateForm && (
        <form onSubmit={handleCreateBulletin} className="eb-create-card">
          <h3 className="eb-form-heading">📡 Broadcast Mass-Casualty Emergency Alert</h3>

          <div className="eb-form-grid">
            <div className="eb-field">
              <label>Incident Title *</label>
              <input
                type="text"
                required
                placeholder="e.g., Major Highway Accident — Urgent Blood Needed"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />
            </div>

            <div className="eb-field">
              <label>Estimated Injured People *</label>
              <input
                type="number"
                min="0"
                required
                value={formData.injuredCount}
                onChange={(e) => setFormData({ ...formData, injuredCount: e.target.value })}
              />
            </div>
          </div>

          <div className="eb-field">
            <label>Emergency Situation Details *</label>
            <textarea
              rows="2"
              required
              placeholder="Provide critical instructions for responding donors..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div className="eb-form-grid">
            <div className="eb-field">
              <label>Receiving Hospital Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., Dhaka Medical College Hospital"
                value={formData.hospitalName}
                onChange={(e) => setFormData({ ...formData, hospitalName: e.target.value })}
              />
            </div>

            <div className="eb-field">
              <label>Hospital Address *</label>
              <input
                type="text"
                required
                placeholder="e.g., Secretariate Rd, Dhaka"
                value={formData.hospitalAddress}
                onChange={(e) => setFormData({ ...formData, hospitalAddress: e.target.value })}
              />
            </div>
          </div>

          <div className="eb-form-grid-4">
            <div className="eb-field">
              <label>Latitude *</label>
              <input
                type="number"
                step="any"
                required
                value={formData.latitude}
                onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
              />
            </div>

            <div className="eb-field">
              <label>Longitude *</label>
              <input
                type="number"
                step="any"
                required
                value={formData.longitude}
                onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
              />
            </div>

            <div className="eb-field">
              <label>Blood Group *</label>
              <select
                value={formData.bloodGroup}
                onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div className="eb-field">
              <label>Units Needed *</label>
              <input
                type="number"
                min="1"
                required
                value={formData.requiredUnits}
                onChange={(e) => setFormData({ ...formData, requiredUnits: e.target.value })}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={actionLoadingId === 'create'}
            className="eb-btn eb-btn-primary eb-btn-full"
          >
            {actionLoadingId === 'create'
              ? '📡 Broadcasting to Nearby Donors...'
              : '🚨 Publish Emergency Bulletin Now'}
          </button>
        </form>
      )}

      {/* অ্যাক্টিভ বুলেটিন কার্ড লিস্ট */}
      {loading && activeBulletins.length === 0 ? (
        <div className="eb-empty-state">Checking active emergency broadcasts...</div>
      ) : activeBulletins.length === 0 ? (
        <div className="eb-empty-state">
          <span className="eb-safe-icon">🛡️</span>
          <h3>No Active Mass-Casualty Bulletins</h3>
          <p>All emergency bulletin channels are currently clear.</p>
        </div>
      ) : (
        <div className="eb-cards-stack">
          {activeBulletins.map((bulletin) => {
            const bId = bulletin._id;
            const hospitals = bulletin.hospitals || [];
            const responses = bulletin.responses || [];

            // বর্তমান ইউজার ইতিমধ্যে রেসপন্স করেছে কি না চেক
            const userResponse = responses.find(
              (r) => String(r.donor?._id || r.donor) === currentUserId
            );
            const hasResponded = userResponse?.response === 'going';
            const goingCount = responses.filter((r) => r.response === 'going').length;

            const selectedHospId = selectedHospitalMap[bId] || hospitals[0]?._id || '';

            return (
              <article key={bId} className="eb-card">
                <div className="eb-card-top">
                  <div className="eb-card-badges">
                    <span className="eb-live-pill">
                      <span className="eb-pulse-dot" /> LIVE EMERGENCY
                    </span>
                    <span className="eb-injured-pill">
                      🚑 {bulletin.injuredCount ?? 0} Injured
                    </span>
                    <span className="eb-responders-pill">
                      🩸 {goingCount} Donor(s) Responding
                    </span>
                  </div>

                  {bulletin.createdAt && (
                    <time className="eb-timestamp">
                      Issued:{' '}
                      {new Date(bulletin.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                  )}
                </div>

                <h3 className="eb-card-title">{bulletin.title}</h3>
                <p className="eb-card-desc">{bulletin.description}</p>

                {/* হাসপাতাল এবং রক্তের চাহিদার তালিকা */}
                <div className="eb-hospitals-grid">
                  {hospitals.map((hosp, idx) => {
                    const hospKey = hosp._id || idx;
                    const isSelected = String(selectedHospId) === String(hosp._id);

                    return (
                      <div
                        key={hospKey}
                        className={`eb-hospital-box ${isSelected ? 'selected' : ''}`}
                        onClick={() =>
                          hosp._id &&
                          setSelectedHospitalMap((prev) => ({ ...prev, [bId]: hosp._id }))
                        }
                      >
                        <div className="eb-hosp-header">
                          <strong>🏥 {hosp.name}</strong>
                          {hospitals.length > 1 && isSelected && (
                            <span className="eb-selected-tag">Selected</span>
                          )}
                        </div>
                        <div className="eb-hosp-address">📍 {hosp.address}</div>

                        <div className="eb-blood-reqs">
                          {(hosp.bloodRequirements || []).map((br, bIdx) => {
                            const fulfilled = br.fulfilledUnits ?? 0;
                            const required = br.requiredUnits ?? 1;
                            const isUserMatch = currentUser?.bloodGroup === br.bloodGroup;

                            return (
                              <span
                                key={bIdx}
                                className={`eb-blood-chip ${isUserMatch ? 'match' : ''}`}
                              >
                                <strong>{br.bloodGroup}</strong>: {fulfilled}/{required} Units
                                {isUserMatch && ' ★'}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* অ্যাকশন বাটন ফুটার */}
                <div className="eb-card-footer">
                  {hasResponded ? (
                    <div className="eb-confirmed-banner">
                      ✅ You are registered as <strong>En Route to Hospital</strong>. Thank you for
                      stepping up!
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={actionLoadingId === bId}
                      className="eb-btn eb-btn-respond"
                      onClick={() => handleDonorRespond(bulletin)}
                    >
                      {actionLoadingId === bId
                        ? 'Registering Response...'
                        : '🚑 I Am Going to Hospital to Donate'}
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      disabled={actionLoadingId === bId}
                      className="eb-btn eb-btn-secondary"
                      onClick={() => handleCloseBulletin(bId)}
                    >
                      🔒 Close Bulletin
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}