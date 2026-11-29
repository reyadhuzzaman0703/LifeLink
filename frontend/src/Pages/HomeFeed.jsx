import React, { useState } from 'react';

const BLOOD_GROUPS = ['All', 'O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

const CAN_DONATE_TO = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

export default function HomeFeed({
  currentUser,
  requests = [],
  donorNotifications = [],
  emergencyBulletins = [],
  chats = [],
  onAcceptDonate,
  onRespondBulletin,
  onReferSuccess,
  onOpenChat,
  onGoToCreate,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBlood, setSelectedBlood] = useState('All');
  const [quickFilter, setQuickFilter] = useState('ALL');
  const [referModalId, setReferModalId] = useState(null);
  const [friendName, setFriendName] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [acceptingId, setAcceptingId] = useState(null);

  const currentUserId = String(currentUser?._id || currentUser?.id || '');

  // ব্যাকএন্ডের ৯০-দিনের ডোনেশন এলিজিবিলিটি চেক
  const isDonorEligible = (() => {
    if (!currentUser?.lastDonationDate) return true;
    const eligibleDate = new Date(currentUser.lastDonationDate);
    eligibleDate.setDate(eligibleDate.getDate() + 90);
    return new Date() >= eligibleDate;
  })();

  const checkCompatibility = (donorGroup, patientGroup) => {
    if (!donorGroup || !patientGroup) return null;
    if (donorGroup === patientGroup) return 'EXACT';
    if (CAN_DONATE_TO[donorGroup]?.includes(patientGroup)) return 'COMPATIBLE';
    return null;
  };

  const activeBulletins = (emergencyBulletins || []).filter((b) => b.status === 'active');

  const activeRequests = (requests || []).filter(
    (r) => (r.status || 'active').toLowerCase() === 'active'
  );
  const criticalCount = activeRequests.filter(
    (r) => (r.urgency || '').toLowerCase() === 'emergency'
  ).length;
  const fulfilledCount = (requests || []).filter(
    (r) => (r.status || '').toLowerCase() === 'fulfilled'
  ).length;

  const compatibleCount = activeRequests.filter((r) => {
    const requesterId = String(r.requester?._id || r.requester || '');
    const isOwn = currentUserId && requesterId === currentUserId;
    return !isOwn && Boolean(checkCompatibility(currentUser?.bloodGroup, r.bloodGroup));
  }).length;

  const filteredRequests = activeRequests.filter((req) => {
    const matchesBlood = selectedBlood === 'All' || req.bloodGroup === selectedBlood;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (req.reason || '').toLowerCase().includes(q) ||
      (req.hospital || '').toLowerCase().includes(q) ||
      (req.location || '').toLowerCase().includes(q) ||
      (req.bloodGroup || '').toLowerCase().includes(q) ||
      (req.requester?.name || '').toLowerCase().includes(q);

    const requesterId = String(req.requester?._id || req.requester || '');
    const isOwn = currentUserId && requesterId === currentUserId;
    const compat = !isOwn ? checkCompatibility(currentUser?.bloodGroup, req.bloodGroup) : null;

    const matchesQuick =
      quickFilter === 'ALL' ||
      (quickFilter === 'EMERGENCY' && (req.urgency || '').toLowerCase() === 'emergency') ||
      (quickFilter === 'MATCH' && Boolean(compat));

    return matchesBlood && matchesSearch && matchesQuick;
  });

  const toggleReferModal = (reqId) => {
    setReferModalId((prev) => (prev === reqId ? null : reqId));
    setFriendName('');
    setFriendPhone('');
  };

  const handleReferSubmit = (e, reqId) => {
    e.preventDefault();
    if (!friendName.trim() || !friendPhone.trim()) return;
    onReferSuccess?.(reqId, {
      friendName: friendName.trim(),
      friendPhone: friendPhone.trim(),
    });
    setFriendName('');
    setFriendPhone('');
    setReferModalId(null);
  };

  const handleCopyAlert = (req) => {
    const reqId = req._id || req.id;
    const units = req.remainingUnits ?? req.units ?? 1;
    const phone = req.contactPhone || req.requester?.phone || 'See LifeLink App';
    const shareText = `🩸 EMERGENCY BLOOD NEEDED (${req.bloodGroup})\nDetails: ${req.reason || 'Urgent Blood Request'}\nUnits Needed: ${units}\nHospital: ${req.hospital} (${req.location})\nContact: ${phone}`;
    navigator.clipboard?.writeText(shareText);
    setCopiedId(reqId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedBlood('All');
    setQuickFilter('ALL');
  };

  const handleDonateClick = async (req, linkedNotif) => {
    const reqId = req._id || req.id;
    if (acceptingId === reqId) return;
    setAcceptingId(reqId);
    try {
      await onAcceptDonate?.(linkedNotif || req);
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div>
      {/* 0. Active Emergency Bulletins Banner (যদি অ্যাডমিন কোনো ইমার্জেন্সি বুলেটিন পাবলিশ করে) */}
      {activeBulletins.map((bulletin) => (
        <div
          key={bulletin._id}
          className="dark-card"
          style={{
            border: '1px solid rgba(239, 68, 68, 0.6)',
            background: 'linear-gradient(135deg, rgba(153, 27, 27, 0.35), rgba(15, 23, 42, 0.95))',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <span className="tag-pill tag-emergency" style={{ marginBottom: '6px', display: 'inline-flex' }}>
                <span className="status-dot pulse-red urg-dot" />
                MASS CASUALTY EMERGENCY BULLETIN • {bulletin.injuredCount ?? 0} INJURED
              </span>
              <h3 style={{ margin: '4px 0', color: '#fff' }}>{bulletin.title}</h3>
              <p style={{ margin: '0 0 8px', color: '#cbd5e1', fontSize: '14px' }}>
                {bulletin.description}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(bulletin.hospitals || []).map((hosp) => (
                  <span
                    key={hosp._id || hosp.name}
                    style={{
                      background: 'rgba(15, 23, 42, 0.7)',
                      border: '1px solid rgba(248, 113, 113, 0.35)',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#fecaca',
                    }}
                  >
                    🏥 {hosp.name}:{' '}
                    {(hosp.bloodRequirements || [])
                      .map((br) => `${br.bloodGroup} (${br.requiredUnits}u)`)
                      .join(', ')}
                  </span>
                ))}
              </div>
            </div>

            {onRespondBulletin && (
              <button
                type="button"
                className="btn btn-crimson"
                onClick={() => onRespondBulletin(bulletin)}
              >
                🚑 I Am Going to Hospital
              </button>
            )}
          </div>
        </div>
      ))}

      {/* 1. Hero Banner */}
      <div className="hero-banner">
        <svg viewBox="0 0 600 120" preserveAspectRatio="none" className="hero-ecg">
          <path
            d="M0,65 L140,65 L165,20 L195,105 L225,35 L250,80 L275,65 L600,65"
            fill="none"
            stroke="#ffffff"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className="hero-top">
          <div>
            <div className="hero-badge">
              <span className="status-dot green pulse-green hero-live-dot" />
              24/7 LIVE EMERGENCY BLOOD NETWORK
            </div>
            <h2 className="hero-title">Every Second Counts — Save a Life Today</h2>
            <p className="hero-desc">
              Broadcasting urgent blood requests in real time. Filter by blood group or connect
              directly with nearby hospital wards.
            </p>
          </div>

          <button type="button" className="btn hero-post-btn" onClick={onGoToCreate}>
            ➕ Post Blood Request
          </button>
        </div>

        <div className="hero-kpi-grid">
          <div className="hero-kpi-card">
            <span className="hero-kpi-label">🩸 ACTIVE REQUESTS</span>
            <strong className="hero-kpi-num">{activeRequests.length}</strong>
          </div>
          <div className="hero-kpi-card">
            <span className="hero-kpi-label">🚨 CRITICAL CASES</span>
            <strong className="hero-kpi-num">{criticalCount}</strong>
          </div>
          <div className="hero-kpi-card">
            <span className="hero-kpi-label">🎯 YOUR MATCHES</span>
            <strong className="hero-kpi-num">{compatibleCount}</strong>
          </div>
          <div className="hero-kpi-card">
            <span className="hero-kpi-label">🏅 FULFILLED</span>
            <strong className="hero-kpi-num">{fulfilledCount}</strong>
          </div>
        </div>
      </div>

      {/* 2. Search & Blood Filter Bar */}
      <div className="filter-box">
        <div className="filter-top-row">
          <div className="search-wrap">
            <span className="search-icon">🔍</span>
            <input
              className="dark-input search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by hospital, city, patient details, or blood group..."
            />
            {searchQuery && (
              <button type="button" className="search-clear" onClick={() => setSearchQuery('')}>
                ✕
              </button>
            )}
          </div>

          <div className="quick-filter-group">
            <button
              type="button"
              className={`btn ${quickFilter === 'ALL' ? 'btn-crimson' : 'btn-ghost'}`}
              onClick={() => setQuickFilter('ALL')}
            >
              All ({activeRequests.length})
            </button>
            <button
              type="button"
              className={`btn ${quickFilter === 'EMERGENCY' ? 'btn-crimson' : 'btn-ghost'}`}
              onClick={() => setQuickFilter('EMERGENCY')}
            >
              🚨 Critical ({criticalCount})
            </button>
            <button
              type="button"
              className={`btn ${quickFilter === 'MATCH' ? 'btn-emerald' : 'btn-ghost'}`}
              onClick={() => setQuickFilter('MATCH')}
            >
              ✨ Matches ({compatibleCount})
            </button>
          </div>
        </div>

        <div className="filter-pills-row">
          <span className="filter-group-label">Blood Group:</span>
          {BLOOD_GROUPS.map((bg) => {
            const count =
              bg === 'All'
                ? activeRequests.length
                : activeRequests.filter((r) => r.bloodGroup === bg).length;
            return (
              <button
                key={bg}
                type="button"
                onClick={() => setSelectedBlood(bg)}
                className={`blood-pill ${selectedBlood === bg ? 'active' : ''}`}
              >
                {bg} {count > 0 && `(${count})`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      <div className="feed-results-bar">
        <span className="feed-results-text">
          🩸 Showing {filteredRequests.length} of {activeRequests.length} active request(s)
        </span>
        {(selectedBlood !== 'All' || searchQuery || quickFilter !== 'ALL') && (
          <button type="button" onClick={resetFilters} className="feed-reset-btn">
            Reset Filters
          </button>
        )}
      </div>

      {/* 3. Request Cards */}
      {filteredRequests.length === 0 ? (
        <div className="dark-card feed-empty-card">
          <h3 className="feed-empty-title">No matching requests found</h3>
          <p className="feed-empty-desc">
            Clear active filters or post a new request if someone needs urgent blood.
          </p>
          {activeRequests.length > 0 && (
            <button type="button" className="btn btn-crimson" onClick={resetFilters}>
              Show All Requests
            </button>
          )}
        </div>
      ) : (
        filteredRequests.map((req) => {
          const reqId = req._id || req.id;
          const requesterId = String(req.requester?._id || req.requester || '');
          const isOwnRequest = Boolean(currentUserId && requesterId === currentUserId);

          const compatType = !isOwnRequest
            ? checkCompatibility(currentUser?.bloodGroup, req.bloodGroup)
            : null;

          // ডোনারের সরাসরি নোটিফিকেশন বা অ্যাক্টিভ চ্যাট রুম খোঁজা
          const linkedNotif = (donorNotifications || []).find(
            (n) => String(n.bloodRequest?._id || n.bloodRequest) === String(reqId)
          );
          const linkedChat = (chats || []).find(
            (c) => String(c.bloodRequest?._id || c.bloodRequest) === String(reqId)
          );
          const hasStartedChat =
            Boolean(linkedChat) ||
            ['chat_started', 'awaiting_confirmation', 'confirmed'].includes(linkedNotif?.status);

          const isEmergency = (req.urgency || '').toLowerCase() === 'emergency';
          const totalUnits = Math.max(1, Number(req.units) || 1);
          const confirmedUnits = Number(req.confirmedUnits) || 0;
          const remainingUnits = Math.max(0, totalUnits - confirmedUnits);
          const contactNumber = req.contactPhone || req.requester?.phone;

          return (
            <div
              key={reqId}
              className={`dark-card dark-card-hover req-card ${
                hasStartedChat ? 'accepted' : isOwnRequest ? 'own' : ''
              }`}
            >
              <div className="req-card-inner">
                <div className="req-left">
                  <div className="blood-medallion">
                    <span className="medallion-group">{req.bloodGroup}</span>
                    <span className="medallion-sub">Blood</span>
                  </div>

                  <div className="req-details-col">
                    <div className="req-header-row">
                      <strong className="patient-name">
                        {req.reason || `Urgent ${req.bloodGroup} Blood Needed`}
                      </strong>

                      <span className={`tag-pill ${isEmergency ? 'tag-emergency' : 'tag-scheduled'}`}>
                        {isEmergency && <span className="status-dot pulse-red urg-dot" />}
                        {isEmergency ? '🚨 Emergency' : '📅 Scheduled'}
                      </span>

                      {linkedNotif?.status === 'notified' && (
                        <span className="tag-pill tag-urgent">🔔 Direct Alert</span>
                      )}

                      {compatType && (
                        <span className="tag-pill tag-match">
                          {compatType === 'EXACT'
                            ? `🎯 Exact Match (${currentUser.bloodGroup})`
                            : `✨ Compatible (${currentUser.bloodGroup} → ${req.bloodGroup})`}
                        </span>
                      )}
                    </div>

                    <div className="req-hospital">
                      🏥 <strong>{req.hospital}</strong> •{' '}
                      <span className="req-location-muted">{req.location}</span>
                      {req.currentRadiusKm && (
                        <span className="req-location-muted"> • 📡 {req.currentRadiusKm} km radius</span>
                      )}
                    </div>

                    <div className="req-meta-row">
                      <div className="bag-chip">
                        <span>
                          🩸 {remainingUnits} of {totalUnits} Unit(s) Needed
                        </span>
                        <span className="bag-bars">
                          {Array.from({ length: Math.min(totalUnits, 5) }).map((_, i) => (
                            <span
                              key={i}
                              className="bag-bar-segment"
                              style={{ opacity: i < confirmedUnits ? 0.35 : 1 }}
                            />
                          ))}
                        </span>
                      </div>

                      {contactNumber && (
                        <a href={`tel:${contactNumber}`} className="contact-chip">
                          📞 {contactNumber}
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="req-actions">
                  {isOwnRequest ? (
                    <span className="own-badge">📌 Your Request</span>
                  ) : hasStartedChat ? (
                    <button
                      type="button"
                      className="btn btn-blue"
                      onClick={() => onOpenChat?.(linkedChat || linkedNotif || req)}
                    >
                      💬 Open Live Chat
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={acceptingId === reqId || !isDonorEligible}
                      title={
                        !isDonorEligible
                          ? '90-day donation cooldown is active'
                          : 'Respond to this blood request'
                      }
                      className="btn btn-emerald"
                      onClick={() => handleDonateClick(req, linkedNotif)}
                    >
                      {acceptingId === reqId
                        ? 'Connecting...'
                        : !isDonorEligible
                        ? '⏳ Cooldown Active'
                        : '🩸 I Will Donate'}
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => toggleReferModal(reqId)}
                  >
                    🤝 Refer
                  </button>

                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => handleCopyAlert(req)}
                  >
                    {copiedId === reqId ? '✅ Copied' : '📋 Share'}
                  </button>
                </div>
              </div>

              {referModalId === reqId && (
                <form className="refer-drawer" onSubmit={(e) => handleReferSubmit(e, reqId)}>
                  <input
                    className="dark-input refer-input"
                    type="text"
                    required
                    placeholder="Friend's Full Name"
                    value={friendName}
                    onChange={(e) => setFriendName(e.target.value)}
                  />
                  <input
                    className="dark-input refer-input"
                    type="tel"
                    required
                    placeholder="Friend's Phone Number"
                    value={friendPhone}
                    onChange={(e) => setFriendPhone(e.target.value)}
                  />
                  <button type="submit" className="btn btn-crimson">
                    Send Referral ➤
                  </button>
                </form>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}