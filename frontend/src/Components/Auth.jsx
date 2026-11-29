import React, { useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function Auth({ onLoginSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    bloodGroup: 'O+',
    location: 'Dhaka, Bangladesh',
    phone: '',
    isAvailable: true,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    setError('');
  };

  // ব্রাউজার থেকে ইউজারের বর্তমান GPS লোকেশন নেওয়ার হেল্পার (GeoJSON [lng, lat] ফরম্যাটে)
  const getCurrentLocationPoint = () => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(undefined);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            type: 'Point',
            coordinates: [position.coords.longitude, position.coords.latitude],
          });
        },
        () => {
          // ইউজার লোকেশন পারমিশন না দিলে undefined পাঠাবে (ব্যাকএন্ডে optional)
          resolve(undefined);
        },
        { timeout: 5000 }
      );
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const normalizedEmail = formData.email.trim().toLowerCase();
    if (!normalizedEmail || !formData.password) {
      setError('Please enter both your email and password.');
      return;
    }

    if (isRegister) {
      const trimmedName = formData.name.trim();
      const trimmedLocation = formData.location.trim();
      const trimmedPhone = formData.phone.trim();

      if (!trimmedName || !trimmedLocation || !trimmedPhone) {
        setError('Please fill in all required fields.');
        return;
      }

      // ব্যাকএন্ড User মডেলে minlength: 8 দেওয়া আছে
      if (formData.password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
    }

    setLoading(true);

    try {
      let endpoint = `${API_BASE_URL}/auth/login`;
      let payload = {
        email: normalizedEmail,
        password: formData.password,
      };

      if (isRegister) {
        endpoint = `${API_BASE_URL}/auth/register`;
        const locationPoint = await getCurrentLocationPoint();

        payload = {
          name: formData.name.trim(),
          email: normalizedEmail,
          password: formData.password,
          phone: formData.phone.trim(),
          bloodGroup: formData.bloodGroup,
          location: formData.location.trim(),
          isAvailable: formData.isAvailable,
          ...(locationPoint && { locationPoint }),
        };
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed. Please try again.');
      }

      // ব্যাকএন্ড থেকে আসা JWT token ও user ডেটা সংরক্ষণ
      if (data.token) {
        localStorage.setItem('lifelink_token', data.token);
      }

      const userData = data.user || data;
      localStorage.setItem('lifelink_current_user', JSON.stringify(userData));

      onLoginSuccess(userData, data.token);
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-swirl" />

      <div className="auth-card">
        <div className="auth-left">
          <svg viewBox="0 0 400 120" className="auth-ecg">
            <path
              d="M0,60 L90,60 L110,20 L135,100 L160,40 L180,75 L200,60 L400,60"
              fill="none"
              stroke="#ffffff"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div>
            <div className="auth-brand-pill">
              <span className="auth-brand-icon">🩸</span>
              <strong className="auth-brand-name">LifeLink</strong>
            </div>

            <h1 className="auth-headline">
              Every Drop <br /> Saves a Precious Life.
            </h1>
          </div>

          <div className="auth-footer-note">
            Trusted by Donors, Hospitals & Volunteers ❤️
          </div>
        </div>

        <div className="auth-right">
          <div className="auth-header">
            <h2 className="auth-title">
              {isRegister ? 'Create your account' : 'Welcome back'}
            </h2>
            <p className="auth-subtitle">
              {isRegister
                ? 'Register as a donor or requester to join LifeLink'
                : 'Enter your credentials to access your dashboard'}
            </p>
          </div>

          <div className="auth-tabs">
            <button
              type="button"
              disabled={loading}
              className={`auth-tab-btn ${!isRegister ? 'active' : ''}`}
              onClick={() => {
                setIsRegister(false);
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              disabled={loading}
              className={`auth-tab-btn ${isRegister ? 'active' : ''}`}
              onClick={() => {
                setIsRegister(true);
                setError('');
              }}
            >
              Register
            </button>
          </div>

          {error && <div className="auth-error">⚠️ {error}</div>}

          <form onSubmit={handleSubmit} className="auth-form">
            {isRegister && (
              <div>
                <label className="auth-label">Full Name</label>
                <input
                  className="auth-input"
                  type="text"
                  name="name"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="e.g., Ahosan Sabbir"
                  value={formData.name}
                  onChange={handleChange}
                />
              </div>
            )}

            <div>
              <label className="auth-label">Email Address</label>
              <input
                className="auth-input"
                type="email"
                name="email"
                required
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
              />
            </div>

            <div>
              <label className="auth-label">Password</label>
              <div className="auth-pass-wrap">
                <input
                  className="auth-input auth-pass-input"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={isRegister ? 8 : undefined}
                  placeholder={isRegister ? 'At least 8 characters' : '••••••••'}
                  value={formData.password}
                  onChange={handleChange}
                />
                <button
                  type="button"
                  className="auth-pass-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            {isRegister && (
              <>
                <div className="grid-2">
                  <div>
                    <label className="auth-label">Blood Group</label>
                    <select
                      className="auth-input"
                      name="bloodGroup"
                      value={formData.bloodGroup}
                      onChange={handleChange}
                    >
                      {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="auth-label">Phone Number</label>
                    <input
                      className="auth-input"
                      type="tel"
                      name="phone"
                      required
                      placeholder="017XXXXXXXX"
                      value={formData.phone}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div>
                  <label className="auth-label">City / Area Address</label>
                  <input
                    className="auth-input"
                    type="text"
                    name="location"
                    required
                    placeholder="e.g., Dhanmondi, Dhaka"
                    value={formData.location}
                    onChange={handleChange}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <input
                    id="isAvailable"
                    type="checkbox"
                    name="isAvailable"
                    checked={formData.isAvailable}
                    onChange={handleChange}
                  />
                  <label htmlFor="isAvailable" className="auth-label" style={{ marginBottom: 0, cursor: 'pointer' }}>
                    Available to donate blood right now
                  </label>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn btn-crimson auth-submit-btn"
            >
              {loading
                ? isRegister
                  ? 'Creating Account...'
                  : 'Signing In...'
                : isRegister
                ? 'Create LifeLink Account →'
                : 'Sign In to LifeLink →'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}