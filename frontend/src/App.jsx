import React, { useState, useEffect, useCallback } from 'react';
import './App.css';

// Components
import Navbar from './components/Navbar';
import Auth from './components/Auth';
import Availability from './components/Availability';
import Location from './components/Location';
import Realtime from './components/Realtime';

// Pages
import HomeFeed from './pages/HomeFeed';
import CreateRequest from './pages/CreateRequest';
import UserDashboard from './pages/UserDashboard';
import Dashboard from './pages/Dashboard';
import Certificate from './pages/Certificate';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const safeReadStorage = (key, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
};

export default function App() {
  const [user, setUser] = useState(() => safeReadStorage('lifelink_current_user', null));
  const [token, setToken] = useState(() => localStorage.getItem('lifelink_token') || '');
  const [activeTab, setActiveTab] = useState('feed');

  // ব্যাকএন্ড ডেটা স্টেট
  const [bloodRequests, setBloodRequests] = useState([]);
  const [donorNotifications, setDonorNotifications] = useState([]);
  const [emergencyBulletins, setEmergencyBulletins] = useState([]);
  const [chats, setChats] = useState([]);
  const [referrals, setReferrals] = useState(() => safeReadStorage('lifelink_referrals', []));

  const [activeChatContext, setActiveChatContext] = useState(null);
  const [toastAlert, setToastAlert] = useState(null);

  const isAdmin = user?.role === 'admin' || user?.isAdmin === true;
  const showRightMap = activeTab === 'feed' || activeTab === 'chat';
  const activeFeedCount = bloodRequests.filter(
    (r) => (r.status || 'active').toLowerCase() === 'active'
  ).length;

  const showToast = useCallback((msg) => {
    setToastAlert(msg);
    setTimeout(() => setToastAlert(null), 5000);
  }, []);

  const getAuthHeaders = useCallback(() => {
    const activeToken = token || localStorage.getItem('lifelink_token');
    return {
      'Content-Type': 'application/json',
      ...(activeToken && { Authorization: `Bearer ${activeToken}` }),
    };
  }, [token]);

  // ইউজার স্টেট আপডেট ও localStorage সিঙ্ক
  const updateCurrentUser = useCallback((updater) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      localStorage.setItem('lifelink_current_user', JSON.stringify(updated));
      return updated;
    });
  }, []);

  // ব্যাকএন্ড থেকে ইউজার প্রোফাইল ও লাইভ অ্যাপ ডেটা লোড করা
  const syncAppData = useCallback(async () => {
    const activeToken = token || localStorage.getItem('lifelink_token');
    if (!activeToken) return;

    try {
      const [meRes, reqRes, notifRes, bulletinRes, chatRes] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/auth/me`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE_URL}/blood-requests`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE_URL}/donor-notifications/my`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE_URL}/emergency-bulletins`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE_URL}/chats`, { headers: getAuthHeaders() }),
      ]);

      // টোকেন এক্সপায়ার্ড বা ইনভ্যালিড হলে লগআউট
      if (meRes.status === 'fulfilled' && meRes.value.status === 401) {
        localStorage.removeItem('lifelink_token');
        localStorage.removeItem('lifelink_current_user');
        setToken('');
        setUser(null);
        return;
      }

      if (meRes.status === 'fulfilled' && meRes.value.ok) {
        const meData = await meRes.value.json();
        const freshUser = meData.user || meData;
        if (freshUser && (freshUser._id || freshUser.id)) {
          setUser(freshUser);
          localStorage.setItem('lifelink_current_user', JSON.stringify(freshUser));
        }
      }

      if (reqRes.status === 'fulfilled' && reqRes.value.ok) {
        const rData = await reqRes.value.json();
        setBloodRequests(
          Array.isArray(rData) ? rData : rData.bloodRequests || rData.requests || []
        );
      }

      if (notifRes.status === 'fulfilled' && notifRes.value.ok) {
        const nData = await notifRes.value.json();
        setNotificationsSafe(nData);
      }

      if (bulletinRes.status === 'fulfilled' && bulletinRes.value.ok) {
        const bData = await bulletinRes.value.json();
        setEmergencyBulletins(Array.isArray(bData) ? bData : bData.bulletins || []);
      }

      if (chatRes.status === 'fulfilled' && chatRes.value.ok) {
        const cData = await chatRes.value.json();
        setChats(Array.isArray(cData) ? cData : cData.chats || []);
      }
    } catch {
      // অফলাইন বা সাময়িক নেটওয়ার্ক এরর হলে লোকাল স্টেট ধরে রাখবে
    }
  }, [token, getAuthHeaders]);

  const setNotificationsSafe = (nData) => {
    setDonorNotifications(Array.isArray(nData) ? nData : nData.notifications || []);
  };

  useEffect(() => {
    if (user && token) {
      syncAppData();
    }
  }, [user?._id, token, syncAppData]);

  useEffect(() => {
    localStorage.setItem('lifelink_referrals', JSON.stringify(referrals));
  }, [referrals]);

  // লগইন না থাকলে Auth পেজ দেখাবে
  if (!user) {
    return (
      <Auth
        onLoginSuccess={(userData, authToken) => {
          setUser(userData);
          if (authToken) setToken(authToken);
          setActiveTab('feed');
        }}
      />
    );
  }

  // ১. নতুন ব্লাড রিকোয়েস্ট তৈরি হওয়ার পর
  const handleAddRequest = (createdReq) => {
    setBloodRequests((prev) => [createdReq, ...prev]);
    showToast(
      `🩸 Blood Request Broadcasted: ${createdReq.bloodGroup} at ${createdReq.hospital}`
    );
    setActiveTab('feed');
    syncAppData();
  };

  // ২. ডোনার "I Will Donate / Accept" বাটনে ক্লিক করলে ব্যাকএন্ডে রেসপন্স পাঠানো ও চ্যাট ওপেন করা
  const handleAcceptDonate = async (targetItem) => {
    if (!targetItem) return;

    // targetItem সরাসরি DonorNotification হতে পারে অথবা BloodRequest অবজেক্ট হতে পারে
    const isNotifObj = Boolean(targetItem.bloodRequest && targetItem._id);
    const notifId = isNotifObj ? targetItem._id : null;
    const reqObj = isNotifObj ? targetItem.bloodRequest : targetItem;
    const reqId = reqObj?._id || reqObj?.id;

    if (!reqId) return;

    try {
      const endpoint = notifId
        ? `${API_BASE_URL}/donor-notifications/${notifId}/respond`
        : `${API_BASE_URL}/blood-requests/${reqId}/respond`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ response: 'yes' }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Could not accept blood request.');
      }

      const createdChat = data.chat || null;
      await syncAppData();

      if (createdChat) {
        setActiveChatContext(createdChat);
      }
      setActiveTab('chat');
      showToast('💬 Connected! Live coordination chat is now active.');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to connect to requester.'}`);
    }
  };

  // ৩. ইমার্জেন্সি বুলেটিনে ডোনারের রেসপন্স ("Going to Hospital")
  const handleRespondBulletin = async (bulletin) => {
    if (!bulletin?._id) return;
    const firstHospital = bulletin.hospitals?.[0];

    try {
      const res = await fetch(`${API_BASE_URL}/emergency-bulletins/${bulletin._id}/respond`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          response: 'going',
          ...(firstHospital?._id && { hospitalId: firstHospital._id }),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to register emergency response.');
      }

      showToast('🚑 Response recorded! Hospital emergency desk has been notified.');
      syncAppData();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  };

  // ৪. রেফারেল সাবমিট
  const handleReferSuccess = (requestId, referralInfo) => {
    setReferrals((prev) => [
      {
        id: Date.now(),
        requestId,
        referredBy: user.name,
        referredByEmail: user.email,
        ...referralInfo,
      },
      ...prev,
    ]);
    showToast(`🤝 Referral for ${referralInfo.friendName} saved!`);
  };

  // ৫. রিকোয়েস্ট স্ট্যাটাস আপডেট ও ডিলিট হ্যান্ডলার
  const handleMarkCompleted = (reqId) => {
    setBloodRequests((prev) =>
      prev.map((r) =>
        String(r._id || r.id) === String(reqId) ? { ...r, status: 'fulfilled' } : r
      )
    );
  };

  const handleCancelRequest = (reqId) => {
    setBloodRequests((prev) =>
      prev.map((r) =>
        String(r._id || r.id) === String(reqId) ? { ...r, status: 'cancelled' } : r
      )
    );
  };

  const handleDeleteRequest = (reqId) => {
    setBloodRequests((prev) => prev.filter((r) => String(r._id || r.id) !== String(reqId)));
  };

  // ৬. চ্যাট ওপেন করা
  const handleOpenChat = (chatOrNotifObj) => {
    if (!chatOrNotifObj) {
      setActiveTab('chat');
      return;
    }

    // যদি সরাসরি Chat অবজেক্ট হয়
    if (chatOrNotifObj.participants) {
      setActiveChatContext(chatOrNotifObj);
    } else {
      // DonorNotification বা BloodRequest থেকে ম্যাচিং চ্যাট খোঁজা
      const targetReqId = String(
        chatOrNotifObj.bloodRequest?._id ||
          chatOrNotifObj.bloodRequest ||
          chatOrNotifObj._id ||
          chatOrNotifObj.id ||
          ''
      );
      const matchedChat = chats.find(
        (c) => String(c.bloodRequest?._id || c.bloodRequest) === targetReqId
      );
      if (matchedChat) setActiveChatContext(matchedChat);
    }
    setActiveTab('chat');
  };

  // ৭. লগআউট
  const handleLogout = () => {
    localStorage.removeItem('lifelink_token');
    localStorage.removeItem('lifelink_current_user');
    setToken('');
    setUser(null);
    setBloodRequests([]);
    setDonorNotifications([]);
    setChats([]);
    setActiveChatContext(null);
    setActiveTab('feed');
  };

  return (
    <div className="app-shell">
      {toastAlert && (
        <div className="toast-banner no-print">
          <span className="toast-text">{toastAlert}</span>
          <button type="button" className="toast-close" onClick={() => setToastAlert(null)}>
            ✕
          </button>
        </div>
      )}

      <Navbar
        user={user}
        isAdmin={isAdmin}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activeFeedCount={activeFeedCount}
        bloodRequests={bloodRequests}
        donorNotifications={donorNotifications}
        emergencyBulletins={emergencyBulletins}
        onAcceptDonate={handleAcceptDonate}
        onLogout={handleLogout}
      />

      <main className="main-layout">
        <div className="main-column">
          <div className="no-print">
            <Availability
              initialAvailable={Boolean(user.isAvailable)}
              lastDonationDate={user.lastDonationDate}
              onStatusChange={(nextAvailable, updatedUser) => {
                if (updatedUser) {
                  updateCurrentUser(updatedUser);
                } else {
                  updateCurrentUser({ isAvailable: nextAvailable });
                }
              }}
            />
          </div>

          {activeTab === 'feed' && (
            <HomeFeed
              currentUser={user}
              requests={bloodRequests}
              donorNotifications={donorNotifications}
              emergencyBulletins={emergencyBulletins}
              chats={chats}
              onAcceptDonate={handleAcceptDonate}
              onRespondBulletin={handleRespondBulletin}
              onReferSuccess={handleReferSuccess}
              onOpenChat={handleOpenChat}
              onGoToCreate={() => setActiveTab('create')}
            />
          )}

          {activeTab === 'create' && (
            <CreateRequest onAddRequest={handleAddRequest} currentUser={user} />
          )}

          {activeTab === 'chat' && (
            <Realtime
              currentUser={user}
              activeChatContext={activeChatContext}
              chats={chats}
              onSelectChat={(chatObj) => setActiveChatContext(chatObj)}
              onConfirmationSuccess={async (reqId) => {
                if (reqId) handleMarkCompleted(reqId);
                await syncAppData();
                showToast('🏅 Donation verified! Opening your certificate...');
                setActiveTab('certificate');
              }}
            />
          )}

          {activeTab === 'user-request' && (
            <UserDashboard
              userAvailability={user.isAvailable ? 'Available Today ✅' : 'Unavailable ⏸️'}
              user={user}
              requests={bloodRequests}
              donorNotifications={donorNotifications}
              chats={chats}
              referrals={referrals}
              onAcceptDonate={handleAcceptDonate}
              onMarkCompleted={handleMarkCompleted}
              onCancelRequest={handleCancelRequest}
              onOpenChat={handleOpenChat}
            />
          )}

          {activeTab === 'dashboard' &&
            (isAdmin ? (
              <Dashboard
                activeRequests={bloodRequests}
                onMarkCompleted={handleMarkCompleted}
                onCancelRequest={handleCancelRequest}
                onDeleteRequest={handleDeleteRequest}
              />
            ) : (
              <div className="dark-card access-denied-card">
                <h2 className="access-denied-title">⛔ Access Denied</h2>
                <p className="access-denied-desc">
                  Only authorized Admins can access the Dashboard.
                </p>
                <button
                  type="button"
                  className="btn btn-crimson"
                  onClick={() => setActiveTab('feed')}
                >
                  Back to Feed
                </button>
              </div>
            ))}

          {activeTab === 'certificate' && <Certificate user={user} />}
        </div>

        {showRightMap && (
          <aside className="sidebar-column no-print">
            <Location
              currentUser={user}
              currentLocation={user.location}
              onLocationUpdate={(locData) => {
                if (locData.user) {
                  updateCurrentUser(locData.user);
                } else {
                  updateCurrentUser({
                    location: locData.location,
                    locationPoint: locData.locationPoint,
                  });
                }
              }}
            />
          </aside>
        )}
      </main>
    </div>
  );
}