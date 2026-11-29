import React, { useState, useEffect, useCallback } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export default function Dashboard({
  registeredUsers: initialUsers = [],
  activeRequests: initialRequests = [],
  onMarkCompleted,
  onCancelRequest,
  onDeleteRequest,
}) {
  const [users, setUsers] = useState(initialUsers);
  const [requests, setRequests] = useState(initialRequests);
  const [bulletins, setBulletins] = useState([]);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // ইমার্জেন্সি বুলেটিন তৈরির ফর্ম স্টেট (EmergencyBulletin মডেল অনুযায়ী)
  const [showBulletinForm, setShowBulletinForm] = useState(false);
  const [bulletinForm, setBulletinForm] = useState({
    title: '',
    description: '',
    injuredCount: 1,
    hospitalName: '',
    hospitalAddress: '',
    latitude: '24.7471', // ডিফল্ট ময়মনসিংহ কো-অর্ডিনেট, ইউজার পরিবর্তন করতে পারবে
    longitude: '90.4203',
    bloodGroup: 'O+',
    requiredUnits: 5,
  });

  const getAuthHeaders = () => {
    const token = localStorage.getItem('lifelink_token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  };

  // ব্যাকএন্ড থেকে লাইভ অ্যাডমিন ডেটা লোড করা
  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersRes, reqsRes, bulletinsRes] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/admin/users`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE_URL}/admin/blood-requests`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE_URL}/emergency-bulletins`, { headers: getAuthHeaders() }),
      ]);

      if (usersRes.status === 'fulfilled' && usersRes.value.ok) {
        const uData = await usersRes.value.json();
        setUsers(Array.isArray(uData) ? uData : uData.users || []);
      }

      if (reqsRes.status === 'fulfilled' && reqsRes.value.ok) {
        const rData = await reqsRes.value.json();
        setRequests(Array.isArray(rData) ? rData : rData.bloodRequests || rData.requests || []);
      }

      if (bulletinsRes.status === 'fulfilled' && bulletinsRes.value.ok) {
        const bData = await bulletinsRes.value.json();
        setBulletins(Array.isArray(bData) ? bData : bData.bulletins || []);
      }
    } catch {
      setError('Failed to sync live admin data from server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  // KPI গণনা (ব্যাকএন্ড BloodRequest status enum অনুযায়ী)
  const totalRequests = requests.length;
  const activeCount = requests.filter((r) => (r.status || 'active') === 'active').length;
  const fulfilledCount = requests.filter((r) => r.status === 'fulfilled').length;

  const filteredRequests = requests.filter((req) => {
    if (filterStatus === 'ALL') return true;
    return (req.status || 'active').toLowerCase() === filterStatus.toLowerCase();
  });

  // ব্লাড রিকোয়েস্ট স্ট্যাটাস আপডেট (Fulfilled / Cancelled)
  const handleStatusUpdate = async (reqId, nextStatus) => {
    setActionLoadingId(reqId);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/admin/blood-requests/${reqId}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Status update failed.');

      setRequests((prev) =>
        prev.map((r) => (String(r._id) === String(reqId) ? { ...r, status: nextStatus } : r))
      );

      if (nextStatus === 'fulfilled') onMarkCompleted?.(reqId);
      if (nextStatus === 'cancelled') onCancelRequest?.(reqId);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // ব্লাড রিকোয়েস্ট ডিলিট
  const handleDeleteClick = async (req) => {
    const reqId = req._id || req.id;
    const label = req.reason || req.hospital || 'this request';
    if (!window.confirm(`Delete blood request "${label}" (${req.bloodGroup})?`)) return;

    setActionLoadingId(reqId);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/admin/blood-requests/${reqId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Delete failed.');
      }

      setRequests((prev) => prev.filter((r) => String(r._id) !== String(reqId)));
      onDeleteRequest?.(reqId);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // ইউজার অ্যাকাউন্ট Active / Inactive টগল
  const handleToggleUserActive = async (userObj) => {
    const uId = userObj._id || userObj.id;
    const nextActive = userObj.isActive === false ? true : false;
    setActionLoadingId(uId);
    setError('');

    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/${uId}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ isActive: nextActive }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update user status.');

      setUsers((prev) =>
        prev.map((u) => (String(u._id) === String(uId) ? { ...u, isActive: nextActive } : u))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // নতুন ইমার্জেন্সি বুলেটিন তৈরি (POST /api/emergency-bulletins)
  const handleCreateBulletin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const lng = parseFloat(bulletinForm.longitude);
    const lat = parseFloat(bulletinForm.latitude);

    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      setError('Valid hospital latitude and longitude are required.');
      return;
    }

    const payload = {
      title: bulletinForm.title.trim(),
      description: bulletinForm.description.trim(),
      injuredCount: Number(bulletinForm.injuredCount) || 0,
      hospitals: [
        {
          name: bulletinForm.hospitalName.trim(),
          address: bulletinForm.hospitalAddress.trim(),
          locationPoint: {
            type: 'Point',
            coordinates: [lng, lat], // GeoJSON: [longitude, latitude]
          },
          bloodRequirements: [
            {
              bloodGroup: bulletinForm.bloodGroup,
              requiredUnits: Number(bulletinForm.requiredUnits) || 1,
            },
          ],
        },
      ],
    };

    setActionLoadingId('new-bulletin');
    try {
      const res = await fetch(`${API_BASE_URL}/emergency-bulletins`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to broadcast bulletin.');

      const created = data.bulletin || data;
      setBulletins((prev) => [created, ...prev]);
      setShowBulletinForm(false);
      setSuccessMsg('🚨 Emergency Bulletin broadcasted to eligible donors within 20 km!');
      setBulletinForm((prev) => ({ ...prev, title: '', description: '' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="dark-card">
      <div className="dash-topbar">
        <h2 className="dash-title">📊 Admin Control Center</h2>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-crimson"
            onClick={() => setShowBulletinForm((prev) => !prev)}
          >
            {showBulletinForm ? '✖ Close Bulletin Form' : '🚨 Broadcast Emergency Bulletin'}
          </button>
          <span className="tag-pill tag-emergency">System Moderation</span>
        </div>
      </div>

      {error && (
        <div className="auth-error" style={{ marginBottom: '12px' }}>
          ⚠️ {error}
        </div>
      )}

      {successMsg && (
        <div
          style={{
            background: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            color: '#34d399',
            padding: '10px 14px',
            borderRadius: '8px',
            marginBottom: '12px',
            fontSize: '14px',
          }}
        >
          {successMsg}
        </div>
      )}

      {/* ইমার্জেন্সি বুলেটিন তৈরির ফর্ম */}
      {showBulletinForm && (
        <form
          onSubmit={handleCreateBulletin}
          style={{
            background: 'rgba(220, 38, 38, 0.08)',
            border: '1px solid rgba(220, 38, 38, 0.35)',
            borderRadius: '12px',
            padding: '16px',
            marginBottom: '20px',
          }}
        >
          <h3 style={{ marginTop: 0, marginBottom: '12px', color: '#fca5a5' }}>
            🚨 New Mass-Casualty / Emergency Bulletin (20 km Radius Alert)
          </h3>

          <div className="grid-2">
            <div>
              <label className="form-label">Incident Title *</label>
              <input
                className="dark-input"
                type="text"
                required
                placeholder="e.g., Highway Bus Accident — Urgent Blood Needed"
                value={bulletinForm.title}
                onChange={(e) => setBulletinForm({ ...bulletinForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label">Estimated Injured Count *</label>
              <input
                className="dark-input"
                type="number"
                min="0"
                required
                value={bulletinForm.injuredCount}
                onChange={(e) =>
                  setBulletinForm({ ...bulletinForm, injuredCount: e.target.value })
                }
              />
            </div>
          </div>

          <div style={{ marginTop: '10px' }}>
            <label className="form-label">Incident Details *</label>
            <input
              className="dark-input"
              type="text"
              required
              placeholder="Brief details for nearby donors..."
              value={bulletinForm.description}
              onChange={(e) => setBulletinForm({ ...bulletinForm, description: e.target.value })}
            />
          </div>

          <div className="grid-2" style={{ marginTop: '10px' }}>
            <div>
              <label className="form-label">Hospital Name *</label>
              <input
                className="dark-input"
                type="text"
                required
                placeholder="e.g., Mymensingh Medical College Hospital"
                value={bulletinForm.hospitalName}
                onChange={(e) =>
                  setBulletinForm({ ...bulletinForm, hospitalName: e.target.value })
                }
              />
            </div>
            <div>
              <label className="form-label">Hospital Address *</label>
              <input
                className="dark-input"
                type="text"
                required
                placeholder="e.g., Charpara, Mymensingh"
                value={bulletinForm.hospitalAddress}
                onChange={(e) =>
                  setBulletinForm({ ...bulletinForm, hospitalAddress: e.target.value })
                }
              />
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: '10px' }}>
            <div>
              <label className="form-label">Hospital Latitude *</label>
              <input
                className="dark-input"
                type="number"
                step="any"
                required
                value={bulletinForm.latitude}
                onChange={(e) => setBulletinForm({ ...bulletinForm, latitude: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label">Hospital Longitude *</label>
              <input
                className="dark-input"
                type="number"
                step="any"
                required
                value={bulletinForm.longitude}
                onChange={(e) => setBulletinForm({ ...bulletinForm, longitude: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: '10px' }}>
            <div>
              <label className="form-label">Primary Blood Group Needed *</label>
              <select
                className="dark-select"
                value={bulletinForm.bloodGroup}
                onChange={(e) => setBulletinForm({ ...bulletinForm, bloodGroup: e.target.value })}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Required Units *</label>
              <input
                className="dark-input"
                type="number"
                min="1"
                required
                value={bulletinForm.requiredUnits}
                onChange={(e) =>
                  setBulletinForm({ ...bulletinForm, requiredUnits: e.target.value })
                }
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={actionLoadingId === 'new-bulletin'}
            className="btn btn-crimson"
            style={{ marginTop: '14px', width: '100%' }}
          >
            {actionLoadingId === 'new-bulletin'
              ? '📡 Broadcasting Bulletin...'
              : '🚨 Publish & Notify Donors Now'}
          </button>
        </form>
      )}

      {/* KPI মেট্রিক্স */}
      <div className="kpi-grid">
        <div className="kpi-tile blue">
          <small className="kpi-label">Registered Users</small>
          <h2 className="kpi-num blue">{users.length}</h2>
        </div>
        <div className="kpi-tile amber">
          <small className="kpi-label">Active Requests</small>
          <h2 className="kpi-num amber">{activeCount}</h2>
        </div>
        <div className="kpi-tile green">
          <small className="kpi-label">Fulfilled Requests</small>
          <h2 className="kpi-num green">{fulfilledCount}</h2>
        </div>
        <div className="kpi-tile">
          <small className="kpi-label">Active Bulletins</small>
          <h2 className="kpi-num crimson">
            {bulletins.filter((b) => b.status === 'active').length}
          </h2>
        </div>
      </div>

      {/* ব্লাড রিকোয়েস্ট ফিল্টার ও টেবিল */}
      <div className="dash-section-bar">
        <h3 className="dash-section-title">
          📋 Manage Blood Requests ({filteredRequests.length})
        </h3>
        <div className="dash-filter-group">
          {['ALL', 'active', 'fulfilled', 'cancelled', 'expired'].map((status) => (
            <button
              key={status}
              type="button"
              className={`btn ${filterStatus === status ? 'btn-crimson' : 'btn-ghost'} dash-filter-btn`}
              onClick={() => setFilterStatus(status)}
            >
              {status.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {loading && requests.length === 0 ? (
        <p className="dash-empty">Loading live system records...</p>
      ) : filteredRequests.length === 0 ? (
        <p className="dash-empty">No blood requests found under "{filterStatus}" filter.</p>
      ) : (
        <div className="table-scroll">
          <table className="dark-table">
            <thead>
              <tr>
                <th>Request / Patient</th>
                <th>Blood</th>
                <th>Hospital & Radius</th>
                <th>Status</th>
                <th>Admin Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map((req, idx) => {
                const reqId = req._id || req.id;
                const status = (req.status || 'active').toLowerCase();
                const statusClass =
                  status === 'fulfilled'
                    ? 'status-completed'
                    : status === 'cancelled' || status === 'expired'
                    ? 'status-cancelled'
                    : 'status-active';

                const requesterLabel =
                  req.requester?.name || req.requester?.email || 'Registered User';

                return (
                  <tr key={reqId || idx}>
                    <td>
                      <strong>{req.reason || 'Emergency Blood Request'}</strong>
                      <div className="table-subtext">
                        {req.confirmedUnits ?? 0}/{req.units ?? 1} unit(s) • By: {requesterLabel}
                      </div>
                    </td>
                    <td>
                      <span className="user-blood-tag">{req.bloodGroup}</span>
                    </td>
                    <td>
                      {req.hospital} ({req.location})
                      <div className="table-subtext">
                        Radius: {req.currentRadiusKm ?? 5} km • Urgency: {req.urgency || 'normal'}
                      </div>
                    </td>
                    <td>
                      <strong className={statusClass}>{status.toUpperCase()}</strong>
                    </td>
                    <td>
                      <div className="table-actions">
                        {status === 'active' && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoadingId === reqId}
                              className="btn btn-emerald table-btn"
                              onClick={() => handleStatusUpdate(reqId, 'fulfilled')}
                            >
                              Fulfill
                            </button>
                            <button
                              type="button"
                              disabled={actionLoadingId === reqId}
                              className="btn btn-ghost table-btn"
                              onClick={() => handleStatusUpdate(reqId, 'cancelled')}
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={actionLoadingId === reqId}
                          className="btn btn-crimson table-btn"
                          onClick={() => handleDeleteClick(req)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* রেজিস্টার্ড ইউজার লিস্ট */}
      <h3 className="dash-users-heading">
        👥 Registered Users & Donation Records ({users.length})
      </h3>
      <div className="dash-users-list">
        {users.map((u, idx) => {
          const uId = u._id || u.id;
          const isUserAdmin = u.role === 'admin';
          const isActive = u.isActive !== false;

          return (
            <div key={uId || idx} className="helpline-row dash-user-row">
              <div>
                <strong className="dash-user-name">{u.name}</strong> ({u.bloodGroup || 'N/A'}) — 📧{' '}
                {u.email} | 📍 {u.location || 'Not set'}
              </div>
              <div className="dash-user-badges">
                <span className="tag-pill tag-urgent">🩸 {u.donationCount ?? 0} Time(s)</span>
                <span className={`tag-pill ${isUserAdmin ? 'tag-emergency' : 'tag-scheduled'}`}>
                  {isUserAdmin ? '🛡️ Admin' : '👤 User'}
                </span>
                {!isUserAdmin && (
                  <button
                    type="button"
                    disabled={actionLoadingId === uId}
                    className={`btn ${isActive ? 'btn-ghost' : 'btn-emerald'} table-btn`}
                    onClick={() => handleToggleUserActive(u)}
                  >
                    {isActive ? 'Suspend' : 'Activate'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}