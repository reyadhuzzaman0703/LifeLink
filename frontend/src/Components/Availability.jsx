import React, { useState, useEffect } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function Availability({
  initialAvailable = false,
  lastDonationDate = null,
  onStatusChange,
}) {
  const [isAvailable, setIsAvailable] = useState(Boolean(initialAvailable));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setIsAvailable(Boolean(initialAvailable));
  }, [initialAvailable]);

  // ব্যাকএন্ডের ৯০ দিনের এলিজিবিলিটি চেক (donorMatchingService এর সাথে মিল রেখে)
  const getEligibilityInfo = () => {
    if (!lastDonationDate) return { eligible: true, daysRemaining: 0 };
    const lastDate = new Date(lastDonationDate);
    const eligibleDate = new Date(lastDate);
    eligibleDate.setDate(eligibleDate.getDate() + 90);
    const now = new Date();

    if (now >= eligibleDate) {
      return { eligible: true, daysRemaining: 0 };
    }
    const diffTime = eligibleDate.getTime() - now.getTime();
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return { eligible: false, daysRemaining };
  };

  const { eligible, daysRemaining } = getEligibilityInfo();

  const updateAvailability = async (nextAvailable) => {
    if (loading || nextAvailable === isAvailable) return;

    setError('');
    setLoading(true);
    const previousState = isAvailable;
    setIsAvailable(nextAvailable); // Optimistic UI update

    try {
      const token = localStorage.getItem('lifelink_token');
      const response = await fetch(`${API_BASE_URL}/users/availability`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify({ isAvailable: nextAvailable }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to update availability status.');
      }

      // localStorage-এ থাকা current_user অবজেক্টও সিঙ্ক রাখা
      const storedUser = JSON.parse(localStorage.getItem('lifelink_current_user') || '{}');
      if (storedUser && storedUser._id) {
        const updatedUser = { ...storedUser, isAvailable: nextAvailable };
        localStorage.setItem('lifelink_current_user', JSON.stringify(updatedUser));
      }

      onStatusChange?.(nextAvailable, data.user);
    } catch (err) {
      setIsAvailable(previousState); // এরর হলে আগের স্টেটে ফিরে যাবে
      setError(err.message || 'Could not update status.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`avail-bar ${isAvailable ? 'is-online' : ''}`}>
      <div className="avail-left">
        <span
          className={`status-dot ${
            isAvailable ? 'green pulse-green' : 'gray'
          }`}
        />
        <div>
          <div className="avail-label">DONOR READINESS STATUS</div>
          <div className={`avail-value ${isAvailable ? 'online-text' : ''}`}>
            {isAvailable ? 'Available Today ✅' : 'Unavailable ⏸️'}
          </div>
          {!eligible && (
            <small style={{ color: '#d97706', display: 'block', marginTop: '2px' }}>
              ⏳ Cooldown active: {daysRemaining} day(s) left before next eligible donation
            </small>
          )}
          {error && (
            <small style={{ color: '#dc2626', display: 'block', marginTop: '2px' }}>
              ⚠️ {error}
            </small>
          )}
        </div>
      </div>

      <div className="avail-switch-group">
        <button
          type="button"
          disabled={loading}
          className={`avail-btn ${isAvailable ? 'active-green' : ''}`}
          onClick={() => updateAvailability(true)}
        >
          {loading && !isAvailable ? 'Updating...' : '✅ Go Online'}
        </button>
        <button
          type="button"
          disabled={loading}
          className={`avail-btn ${!isAvailable ? 'active-gray' : ''}`}
          onClick={() => updateAvailability(false)}
        >
          {loading && isAvailable ? 'Updating...' : '⏸️ Unavailable'}
        </button>
      </div>
    </div>
  );
}