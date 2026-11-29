import React, { useState, useEffect, useCallback } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function UserDashboard({
  userAvailability,
  user,
  requests: initialRequests = [],
  donorNotifications: initialNotifs = [],
  chats = [],
  referrals = [],
  onAcceptDonate,
  onMarkCompleted,
  onCancelRequest,
  onOpenChat,
}) {
  const [viewFilter, setViewFilter] = useState('all');
  const [requests, setRequests] = useState(initialRequests);
  const [notifications, setNotifications] = useState(initialNotifs);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [error, setError] = useState('');

  const currentUserId = String(user?._id || user?.id || '');

  const getAuthHeaders = () => {
    const token = localStorage.getItem('lifelink_token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  };

  useEffect(() => {
    if (initialRequests.length > 0) setRequests(initialRequests);
  }, [initialRequests]);

  useEffect(() => {
    if (initialNotifs.length > 0) setNotifications(initialNotifs);
  }, [initialNotifs]);

  // ব্যাকএন্ড থেকে ইউজারের নিজের নোটিফিকেশন ও ব্লাড রিকোয়েস্ট সিঙ্ক করা
  const fetchHubData = useCallback(async () => {
    setLoading(true);
    try {
      const [notifRes, reqRes] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/donor-notifications/my`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE_URL}/blood-requests`, { headers: getAuthHeaders() }),
      ]);

      if (notifRes.status === 'fulfilled' && notifRes.value.ok) {
        const nData = await notifRes.value.json();
        setNotifications(Array.isArray(nData) ? nData : nData.notifications || []);
      }

      if (reqRes.status === 'fulfilled' && reqRes.value.ok) {
        const rData = await reqRes.value.json();
        setRequests(Array.isArray(rData) ? rData : rData.bloodRequests || rData.requests || []);
      }
    } catch {
      // সাইলেন্ট ফলব্যাক
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHubData();
  }, [fetchHubData]);

  // ১. ডোনারের চলমান ও সম্পন্ন মিশন (DonorNotification মডেল অনুযায়ী)
  const myMissions = notifications.filter((n) =>
    ['chat_started', 'awaiting_confirmation', 'confirmed'].includes(n.status)
  );
  const activeMissionsCount = myMissions.filter((n) => n.status !== 'confirmed').length;

  // ২. ডোনারের জন্য অপেক্ষমাণ সরাসরি অ্যালার্ট + ফিডের ম্যাচিং রিকোয়েস্ট
  const directPendingNotifs = notifications.filter((n) => n.status === 'notified');
  const directReqIds = new Set(
    notifications.map((n) => String(n.bloodRequest?._id || n.bloodRequest))
  );

  const feedAvailableAlerts = requests.filter((r) => {
    const reqId = String(r._id || r.id);
    const requesterId = String(r.requester?._id || r.requester || '');
    return (
      (r.status || 'active').toLowerCase() === 'active' &&
      requesterId !== currentUserId &&
      !directReqIds.has(reqId)
    );
  });

  const totalAlertsCount = directPendingNotifs.length + feedAvailableAlerts.length;

  // ৩. ইউজারের নিজের তৈরি ব্লাড রিকোয়েস্ট
  const myRequests = requests.filter(
    (r) => String(r.requester?._id || r.requester || '') === currentUserId
  );

  // ৪. রেফারেল তালিকা
  const myReferrals = referrals.filter((ref) =>
    ref.referredByEmail ? ref.referredByEmail === user?.email : ref.referredBy === user?.name
  );

  // অ্যাভেইলেবিলিটি ডিসপ্লে স্ট্রিং (Boolean এবং String উভয় প্রপ সাপোর্ট করে)
  const resolvedAvailability =
    typeof user?.isAvailable === 'boolean'
      ? user.isAvailable
        ? 'Available Today ✅'
        : 'Unavailable ⏸️'
      : userAvailability || 'Not Set';

  // নোটিফিকেশন ডিক্লাইন হ্যান্ডলার
  const handleDeclineNotif = async (notifId) => {
    setActionLoadingId(notifId);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/donor-notifications/${notifId}/decline`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to decline alert.');

      setNotifications((prev) =>
        prev.map((n) => (String(n._id) === String(notifId) ? { ...n, status: 'declined' } : n))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // নিজের ব্লাড রিকোয়েস্ট ক্যানসেল বা ফুলফিল করা
  const handleRequestAction = async (reqId, actionType) => {
    setActionLoadingId(reqId);
    setError('');
    const nextStatus = actionType === 'fulfill' ? 'fulfilled' : 'cancelled';

    try {
      const res = await fetch(`${API_BASE_URL}/blood-requests/${reqId}/${actionType}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || `Failed to ${actionType} request.`);

      setRequests((prev) =>
        prev.map((r) =>
          String(r._id) === String(reqId)
            ? { ...r, status: nextStatus, searchStatus: 'stopped' }
            : r
        )
      );

      if (actionType === 'fulfill') onMarkCompleted?.(reqId);
      if (actionType === 'cancel') onCancelRequest?.(reqId);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const getMissionBadge = (status) => {
    if (status === 'confirmed') return 'Donated & Verified ✅';
    if (status === 'awaiting_confirmation') return 'Awaiting Confirmation ⏳';
    return 'In Coordination (Chat Active) 💬';
  };

  return (
    <div className="dark-card">
      <div className="hub-topbar">
        <h2 className="hub-title">🩸 My Donor & Request Hub</h2>

        <div className="hub-filter-group">
          <button
            type="button"
            className={`btn ${viewFilter === 'all' ? 'btn-crimson' : 'btn-ghost'}`}
            onClick={() => setViewFilter('all')}
          >
            📋 All Activity
          </button>
          <button
            type="button"
            className={`btn ${viewFilter === 'donor' ? 'btn-emerald' : 'btn-ghost'}`}
            onClick={() => setViewFilter('donor')}
          >
            🩸 Alerts ({totalAlertsCount})
          </button>
          <button
            type="button"
            className={`btn ${viewFilter === 'requester' ? 'btn-blue' : 'btn-ghost'}`}
            onClick={() => setViewFilter('requester')}
          >
            🏥 My Requests ({myRequests.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="auth-error" style={{ marginBottom: '14px' }}>
          ⚠️ {error}
        </div>
      )}

      {/* KPI সামারি কার্ড */}
      <div className="kpi-grid">
        <div className="kpi-tile">
          <small className="kpi-label">User Profile</small>
          <h3 className="hub-kpi-val">
            {user?.name} ({user?.bloodGroup || 'N/A'})
          </h3>
        </div>
        <div className="kpi-tile green">
          <small className="kpi-label">Availability Status</small>
          <h3 className="hub-kpi-val">{resolvedAvailability}</h3>
        </div>
        <div className="kpi-tile amber">
          <small className="kpi-label">Active Missions</small>
          <h3 className="hub-kpi-val">{activeMissionsCount} Mission(s)</h3>
        </div>
        <div className="kpi-tile blue">
          <small className="kpi-label">My Blood Requests</small>
          <h3 className="hub-kpi-val">{myRequests.length} Request(s)</h3>
        </div>
      </div>

      {/* ডোনার সেকশন: চলমান মিশন ও অ্যালার্ট */}
      {(viewFilter === 'all' || viewFilter === 'donor') && (
        <div className="hub-section">
          {myMissions.length > 0 && (
            <>
              <h3 className="hub-heading-emerald">
                🤝 My Donation Missions ({myMissions.length})
              </h3>
              {myMissions.map((notif) => {
                const req = notif.bloodRequest || {};
                const reqId = req._id || notif.bloodRequest;
                const linkedChat = chats.find(
                  (c) =>
                    String(c.donorNotification?._id || c.donorNotification) === String(notif._id) ||
                    String(c.bloodRequest?._id || c.bloodRequest) === String(reqId)
                );

                return (
                  <div key={notif._id} className="kpi-tile green hub-mission-card">
                    <div className="hub-row-between">
                      <div>
                        <strong>
                          {req.reason || 'Blood Donation Mission'} ({req.bloodGroup || user?.bloodGroup})
                        </strong>
                        <div className="hub-subtext">
                          🏥 {req.hospital || 'Hospital'} ({req.location || ''})
                        </div>
                        <div className="hub-progress-text">
                          🚦 Status: {getMissionBadge(notif.status)}
                        </div>
                      </div>

                      <div className="hub-btn-group">
                        <button
                          type="button"
                          className="btn btn-crimson"
                          onClick={() => onOpenChat?.(linkedChat || notif)}
                        >
                          {notif.status === 'awaiting_confirmation'
                            ? '✅ Confirm Donation in Chat'
                            : '💬 Open Live Chat'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}

          <h3 className="hub-heading-crimson">
            🔔 Available Emergency Requests ({totalAlertsCount})
          </h3>

          {loading && totalAlertsCount === 0 ? (
            <p className="hub-empty-msg">Checking matching alerts...</p>
          ) : totalAlertsCount === 0 ? (
            <p className="hub-empty-msg">No pending emergency alerts right now.</p>
          ) : (
            <>
              {/* সরাসরি ম্যাচ হওয়া DonorNotification অ্যালার্ট */}
              {directPendingNotifs.map((notif) => {
                const req = notif.bloodRequest || {};
                return (
                  <div
                    key={notif._id}
                    className="kpi-tile hub-row-card"
                    style={{ borderColor: 'rgba(239, 68, 68, 0.5)' }}
                  >
                    <div>
                      <span className="tag-pill tag-emergency" style={{ marginBottom: '4px', display: 'inline-block' }}>
                        🎯 Direct Priority Match
                      </span>
                      <div>
                        <strong>
                          {req.reason || 'Urgent Blood Request'} ({req.bloodGroup})
                        </strong>
                      </div>
                      <div className="hub-subtext-lg">
                        🏥 {req.hospital} ({req.location}) • 🩸{' '}
                        {req.remainingUnits ?? req.units ?? 1} Unit(s)
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={actionLoadingId === notif._id}
                        className="btn btn-emerald"
                        onClick={() => onAcceptDonate?.(notif)}
                      >
                        🩸 Accept & Start Live Chat
                      </button>
                      <button
                        type="button"
                        disabled={actionLoadingId === notif._id}
                        className="btn btn-ghost"
                        onClick={() => handleDeclineNotif(notif._id)}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* ফিডের অন্যান্য অ্যাক্টিভ রিকোয়েস্ট */}
              {feedAvailableAlerts.map((req) => {
                const reqId = req._id || req.id;
                return (
                  <div key={reqId} className="kpi-tile hub-row-card">
                    <div>
                      <strong>
                        {req.reason || 'Blood Request'} ({req.bloodGroup})
                      </strong>
                      <div className="hub-subtext-lg">
                        🏥 {req.hospital} ({req.location}) • 🩸{' '}
                        {req.remainingUnits ?? req.units ?? 1} Unit(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-emerald"
                      onClick={() => onAcceptDonate?.(req)}
                    >
                      🩸 Accept & Start Live Chat
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* রিকোয়েস্টার সেকশন: নিজের তৈরি ব্লাড রিকোয়েস্ট */}
      {(viewFilter === 'all' || viewFilter === 'requester') && (
        <div>
          <h3 className="hub-heading-blue">📋 My Blood Requests ({myRequests.length})</h3>
          {myRequests.length === 0 ? (
            <p className="hub-empty-msg">You have not created any blood requests yet.</p>
          ) : (
            myRequests.map((req) => {
              const reqId = req._id || req.id;
              const status = (req.status || 'active').toLowerCase();
              const isActionable = status === 'active';

              return (
                <div key={reqId} className="kpi-tile blue hub-row-card">
                  <div>
                    <strong>{req.reason || 'Blood Request'}</strong> —{' '}
                    <span className="hub-blood-highlight">{req.bloodGroup}</span>
                    <div className="hub-subtext-lg">
                      🏥 {req.hospital} ({req.location}) • Units: {req.confirmedUnits ?? 0}/
                      {req.units ?? 1} • Radius: {req.currentRadiusKm ?? 5} km • Status:{' '}
                      <strong className="hub-status-white">{status.toUpperCase()}</strong>
                    </div>
                  </div>

                  {isActionable && (
                    <div className="hub-action-pair">
                      <button
                        type="button"
                        disabled={actionLoadingId === reqId}
                        className="btn btn-emerald"
                        onClick={() => handleRequestAction(reqId, 'fulfill')}
                      >
                        Mark Fulfilled
                      </button>
                      <button
                        type="button"
                        disabled={actionLoadingId === reqId}
                        className="btn btn-crimson"
                        onClick={() => handleRequestAction(reqId, 'cancel')}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {myReferrals.length > 0 && (
            <>
              <h3 className="hub-heading-purple">
                🤝 Referred Friends ({myReferrals.length})
              </h3>
              {myReferrals.map((ref) => (
                <div key={ref.id} className="kpi-tile hub-referral-card">
                  👤 <strong>{ref.friendName}</strong> ({ref.friendPhone}) — Referred by{' '}
                  {ref.referredBy}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}