import React, { useState, useEffect } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const BLOOD_COMPATIBILITY = {
  'O-': { donateTo: 'All Groups (Universal Donor)', receiveFrom: 'O-' },
  'O+': { donateTo: 'O+, A+, B+, AB+', receiveFrom: 'O+, O-' },
  'A-': { donateTo: 'A+, A-, AB+, AB-', receiveFrom: 'A-, O-' },
  'A+': { donateTo: 'A+, AB+', receiveFrom: 'A+, A-, O+, O-' },
  'B-': { donateTo: 'B+, B-, AB+, AB-', receiveFrom: 'B-, O-' },
  'B+': { donateTo: 'B+, AB+', receiveFrom: 'B+, B-, O+, O-' },
  'AB-': { donateTo: 'AB+, AB-', receiveFrom: 'AB-, A-, B-, O-' },
  'AB+': { donateTo: 'AB+ Only', receiveFrom: 'All Groups (Universal Recipient)' },
};

const DEFAULT_COORDS = { latitude: 23.8103, longitude: 90.4125 };

export default function Location({ currentUser, currentLocation, onLocationUpdate }) {
  const savedUser = (() => {
    if (currentUser) return currentUser;
    try {
      return JSON.parse(localStorage.getItem('lifelink_current_user') || '{}');
    } catch {
      return {};
    }
  })();

  // ব্যাকএন্ড User মডেলের locationPoint.coordinates = [longitude, latitude] থেকে কো-অর্ডিনেট নেওয়া
  const extractCoords = (userObj) => {
    const pointCoords = userObj?.locationPoint?.coordinates;
    if (Array.isArray(pointCoords) && pointCoords.length === 2) {
      return {
        longitude: Number(pointCoords[0]),
        latitude: Number(pointCoords[1]),
      };
    }
    return DEFAULT_COORDS;
  };

  const [locationText, setLocationText] = useState(
    currentLocation || savedUser?.location || 'Dhaka, Bangladesh'
  );
  const [coords, setCoords] = useState(() => extractCoords(savedUser));
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [selectedGroup, setSelectedGroup] = useState(savedUser?.bloodGroup || 'O+');

  useEffect(() => {
    if (currentLocation) setLocationText(currentLocation);
  }, [currentLocation]);

  useEffect(() => {
    if (currentUser?.locationPoint?.coordinates?.length === 2) {
      setCoords(extractCoords(currentUser));
    }
    if (currentUser?.bloodGroup) {
      setSelectedGroup(currentUser.bloodGroup);
    }
  }, [currentUser]);

  // ব্যাকএন্ড ডাটাবেসে location এবং GeoJSON locationPoint সেভ করার ফাংশন
  const syncLocationWithBackend = async (formattedLocation, { latitude, longitude }) => {
    const token = localStorage.getItem('lifelink_token');
    const locationPoint = {
      type: 'Point',
      coordinates: [longitude, latitude], // GeoJSON: [lng, lat]
    };

    const response = await fetch(`${API_BASE_URL}/users/location`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({
        location: formattedLocation,
        locationPoint,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to save location to server.');
    }

    // localStorage সিঙ্ক রাখা
    const existingUser = JSON.parse(localStorage.getItem('lifelink_current_user') || '{}');
    const updatedUser = data.user || {
      ...existingUser,
      location: formattedLocation,
      locationPoint,
    };
    localStorage.setItem('lifelink_current_user', JSON.stringify(updatedUser));

    onLocationUpdate?.({
      location: formattedLocation,
      locationPoint,
      latitude,
      longitude,
      user: updatedUser,
    });
  };

  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      setStatusMsg({ type: 'error', text: 'Geolocation is not supported by your browser.' });
      return;
    }

    setLoading(true);
    setStatusMsg(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ latitude, longitude });

        let formatted = locationText;
        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&accept-language=en&lat=${latitude}&lon=${longitude}`
          );
          const geoData = await geoRes.json();
          const city =
            geoData.address?.city ||
            geoData.address?.town ||
            geoData.address?.suburb ||
            geoData.address?.state ||
            'Dhaka';
          const country = geoData.address?.country || 'Bangladesh';
          formatted = `${city}, ${country}`;
          setLocationText(formatted);
        } catch {
          // Reverse geocoding ফেইল করলে আগের টেক্সট রেখেই কো-অর্ডিনেট সেভ করবে
        }

        try {
          await syncLocationWithBackend(formatted, { latitude, longitude });
          setStatusMsg({ type: 'success', text: `GPS & Server updated: ${formatted}` });
        } catch (err) {
          setStatusMsg({ type: 'error', text: err.message || 'GPS found, but server sync failed.' });
        } finally {
          setLoading(false);
        }
      },
      () => {
        setLoading(false);
        setStatusMsg({ type: 'error', text: 'Unable to access GPS location.' });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleManualSave = async (e) => {
    e.preventDefault();
    const trimmed = locationText.trim();
    if (!trimmed) return;

    setSearching(true);
    setStatusMsg(null);

    let targetCoords = coords;
    let mapFound = false;

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&accept-language=en&limit=1&q=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();

      if (data && data.length > 0) {
        targetCoords = {
          latitude: parseFloat(data[0].lat),
          longitude: parseFloat(data[0].lon),
        };
        setCoords(targetCoords);
        mapFound = true;
      }
    } catch {
      // Geocoding অফলাইন থাকলে বর্তমান কো-অর্ডিনেট ব্যবহার করবে
    }

    try {
      await syncLocationWithBackend(trimmed, targetCoords);
      setStatusMsg({
        type: mapFound ? 'success' : 'warn',
        text: mapFound
          ? `Location & map pin saved: ${trimmed}`
          : 'Location saved, exact map pin not found.',
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to save location.' });
    } finally {
      setSearching(false);
    }
  };

  const compatInfo = BLOOD_COMPATIBILITY[selectedGroup] || BLOOD_COMPATIBILITY['O+'];

  return (
    <div className="sidebar-stack">
      {/* 1. Bright White City Map Widget */}
      <div className="white-map-card">
        <div className="white-map-header">
          <h3 className="white-map-title">📍 Live City & Hospital Map</h3>
          <span className="live-gps-badge">Live GPS</span>
        </div>

        <iframe
          className="map-iframe"
          title="Live Location Map"
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${coords.longitude - 0.03}%2C${coords.latitude - 0.03}%2C${coords.longitude + 0.03}%2C${coords.latitude + 0.03}&layer=mapnik&marker=${coords.latitude}%2C${coords.longitude}`}
        />

        <form onSubmit={handleManualSave}>
          <input
            className="white-map-input"
            type="text"
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
            placeholder="Enter city (e.g., Mymensingh, Dhaka)"
          />

          <div className="map-btn-row">
            <button
              type="submit"
              disabled={searching || loading}
              className="btn btn-blue map-action-btn"
            >
              {searching ? '🔍 Saving...' : 'Save Location'}
            </button>
            <button
              type="button"
              onClick={handleDetectGPS}
              disabled={loading || searching}
              className="btn btn-emerald map-action-btn"
            >
              {loading ? '📡 Locating...' : '🎯 Use GPS'}
            </button>
          </div>

          {statusMsg && (
            <div className={`map-status-msg ${statusMsg.type}`}>{statusMsg.text}</div>
          )}
        </form>
      </div>

      {/* 2. Blood Compatibility Matrix Card */}
      <div className="dark-card">
        <h4 className="widget-heading">🩸 Blood Compatibility Matrix</h4>

        <div className="compat-grid-btns">
          {Object.keys(BLOOD_COMPATIBILITY).map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => setSelectedGroup(bg)}
              className={`compat-btn ${selectedGroup === bg ? 'active' : ''}`}
            >
              {bg}
            </button>
          ))}
        </div>

        <div className="compat-result-box">
          <div>
            <span className="compat-donate-label">✅ Can Donate To: </span>
            <span className="compat-value">{compatInfo.donateTo}</span>
          </div>
          <div>
            <span className="compat-receive-label">💉 Can Receive From: </span>
            <span className="compat-value">{compatInfo.receiveFrom}</span>
          </div>
        </div>
      </div>

      {/* 3. Emergency Helplines */}
      <div className="dark-card">
        <h4 className="widget-heading">🚑 Emergency Helplines</h4>
        <div className="helpline-list">
          <div className="helpline-row">
            <span>🚨 National Emergency</span>
            <a href="tel:999" className="helpline-link">999</a>
          </div>
          <div className="helpline-row">
            <span>🏥 Red Crescent Blood</span>
            <a href="tel:01811458537" className="helpline-link">01811-458537</a>
          </div>
          <div className="helpline-row">
            <span>🩸 Quantum Blood Lab</span>
            <a href="tel:01714010869" className="helpline-link">01714-010869</a>
          </div>
        </div>
      </div>
    </div>
  );
}