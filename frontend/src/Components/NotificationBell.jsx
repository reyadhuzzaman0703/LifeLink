import React, { useState, useEffect, useRef } from 'react';

export default function NotificationBell({
  bloodRequests = [],
  donorNotifications = [],
  emergencyBulletins = [],
  currentUser,
  onAcceptDonate,
  onOpenChat,
  onViewBulletin,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const currentUserId = currentUser?._id || currentUser?.id;
  const storageKey = `lifelink_read_notifs_${currentUserId || currentUser?.email || 'guest'}`;
  const [readIds, setReadIds] = useState([]);
  const dropdownRef = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setReadIds(saved ? JSON.parse(saved) : []);
    } catch {
      setReadIds([]);
    }
  }, [storageKey]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const persistReadIds = (nextIds) => {
    setReadIds(nextIds);
    localStorage.setItem(storageKey, JSON.stringify(nextIds));
  };

  // ১. অ্যাক্টিভ ইমার্জেন্সি বুলেটিন অ্যালার্ট (EmergencyBulletin মডেল অনুযায়ী)
  const bulletinAlerts = (emergencyBulletins || [])
    .filter((b) => b.status === 'active')
    .map((b) => {
      const hospitalNames = (b.hospitals || []).map((h) => h.name).join(', ');
      return {
        id: `bulletin-${b._id}`,
        priority: 3,
        type: 'bulletin',
        title: `🚨 EMERGENCY BULLETIN: ${b.title}`,
        message: `${b.injuredCount ?? 0} injured • Urgent blood needed at ${hospitalNames || 'nearby hospitals'}.`,
        actionLabel: '🏥 View Bulletin & Respond',
        btnClass: 'btn-crimson',
        rawItem: b,
      };
    });

  // ২. সরাসরি ডোনারের কাছে আসা ম্যাচিং নোটিফিকেশন (DonorNotification মডেল অনুযায়ী)
  const directNotifRequestIds = new Set();
  const directAlerts = (donorNotifications || [])
    .filter((n) => ['notified', 'chat_started', 'awaiting_confirmation'].includes(n.status))
    .map((n) => {
      const req = n.bloodRequest || {};
      const reqId = req._id || n.bloodRequest;
      if (reqId) directNotifRequestIds.add(String(reqId));

      const isChatActive = n.status === 'chat_started' || n.status === 'awaiting_confirmation';
      const unitsNeeded = req.remainingUnits ?? req.units ?? 1;

      return {
        id: `donor-notif-${n._id}`,
        priority: 2,
        type: 'donor_notification',
        isChatActive,
        title:
          req.urgency === 'emergency'
            ? `🆘 Direct Emergency Match (${req.bloodGroup || currentUser?.bloodGroup})`
            : `🩸 Direct Donor Match (${req.bloodGroup || currentUser?.bloodGroup})`,
        message: `${unitsNeeded} unit(s) needed at ${req.hospital || 'Hospital'} (${req.location || ''})`,
        actionLabel: isChatActive ? '💬 Open Live Chat' : '🩸 Accept & Start Chat',
        btnClass: isChatActive ? 'btn-blue' : 'btn-emerald',
        rawItem: n,
      };
    });

  // ৩. ফিডে থাকা অন্যান্য ম্যাচিং অ্যাক্টিভ রিকোয়েস্ট (BloodRequest মডেল অনুযায়ী)
  const feedMatchAlerts = (bloodRequests || [])
    .filter((r) => {
      const reqId = String(r._id || r.id);
      const requesterId = String(r.requester?._id || r.requester || '');
      return (
        r.status === 'active' &&
        requesterId !== String(currentUserId) &&
        !directNotifRequestIds.has(reqId) &&
        r.bloodGroup === currentUser?.bloodGroup
      );
    })
    .map((r) => {
      const reqId = r._id || r.id;
      const unitsNeeded = r.remainingUnits ?? r.units ?? 1;
      return {
        id: `req-${reqId}`,
        priority: 1,
        type: 'blood_request',
        title: `🩸 Matching Request (${r.bloodGroup})`,
        message: `${unitsNeeded} unit(s) needed at ${r.hospital} (${r.location})`,
        actionLabel: '🩸 View & Respond',
        btnClass: 'btn-emerald',
        rawItem: r,
      };
    });

  const allAlerts = [...bulletinAlerts, ...directAlerts, ...feedMatchAlerts].sort(
    (a, b) => b.priority - a.priority
  );

  const unreadCount = allAlerts.filter((item) => !readIds.includes(item.id)).length;

  const markAsRead = (id) => {
    if (readIds.includes(id)) return;
    persistReadIds([...readIds, id]);
  };

  const handleMarkAllRead = () => {
    const allIds = allAlerts.map((item) => item.id);
    persistReadIds(Array.from(new Set([...readIds, ...allIds])));
  };

  const handleActionClick = (alertItem) => {
    markAsRead(alertItem.id);
    setIsOpen(false);

    if (alertItem.type === 'bulletin') {
      onViewBulletin?.(alertItem.rawItem);
    } else if (alertItem.type === 'donor_notification') {
      if (alertItem.isChatActive && onOpenChat) {
        onOpenChat(alertItem.rawItem);
      } else {
        onAcceptDonate?.(alertItem.rawItem);
      }
    } else {
      onAcceptDonate?.(alertItem.rawItem);
    }
  };

  return (
    <div ref={dropdownRef} className="notif-wrapper">
      <button
        type="button"
        className="notif-trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        title="Notifications"
      >
        🔔
        {unreadCount > 0 && <span className="notif-badge">{unreadCount}</span>}
      </button>

      {isOpen && (
        <div className="notif-dropdown">
          <div className="notif-header">
            <strong className="notif-header-title">🔔 Alerts ({unreadCount} unread)</strong>
            {allAlerts.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost notif-mark-btn"
                onClick={handleMarkAllRead}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="notif-list">
            {allAlerts.length === 0 ? (
              <p className="notif-empty">No new blood alerts right now.</p>
            ) : (
              allAlerts.map((item) => {
                const isUnread = !readIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    onClick={() => markAsRead(item.id)}
                    className={`notif-item ${isUnread ? 'unread' : ''}`}
                  >
                    <div className="notif-item-top">
                      <strong className="notif-item-title">{item.title}</strong>
                      {isUnread && <span className="status-dot pulse-red notif-unread-dot" />}
                    </div>
                    <p className="notif-item-msg">{item.message}</p>
                    <button
                      type="button"
                      className={`btn ${item.btnClass} notif-action-btn`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleActionClick(item);
                      }}
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}