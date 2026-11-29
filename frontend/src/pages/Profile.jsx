
import { useEffect, useState } from "react";
import api from "../services/api";
import "./Profile.css";

const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const DONATION_COOLDOWN_DAYS = 90;
const DONATION_COOLDOWN_MS = DONATION_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

const getLocalDateTimeValue = (date) => {
  if (!date) return "";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "";

  const offset = parsedDate.getTimezoneOffset();
  const localDate = new Date(parsedDate.getTime() - offset * 60000);

  return localDate.toISOString().slice(0, 16);
};

function Profile({ user, activeSection = "profile", onUserUpdate }) {
  const [profile, setProfile] = useState(user || {});
  const [formData, setFormData] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    bloodGroup: user?.bloodGroup || "",
    location: user?.location || "",
    isAvailable: user?.isAvailable ?? false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [certificateLoading, setCertificateLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [donations, setDonations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [editingRequestId, setEditingRequestId] = useState(null);
  const [requestEditData, setRequestEditData] = useState({});
  const [requestActionLoadingId, setRequestActionLoadingId] = useState(null);
  const [requestActionMessage, setRequestActionMessage] = useState("");
  const [requestActionError, setRequestActionError] = useState("");

  const token = localStorage.getItem("lifelink_token");
  const headers = { Authorization: `Bearer ${token}` };

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const response = await api.get("/auth/me", { headers });
        const currentUser = response.data.user;

        setProfile(currentUser);
        setFormData({
          name: currentUser.name || "",
          phone: currentUser.phone || "",
          bloodGroup: currentUser.bloodGroup || "",
          location: currentUser.location || "",
          isAvailable: currentUser.isAvailable ?? false,
        });

        onUserUpdate?.(currentUser);
      } catch (loadError) {
        setError(
          loadError.response?.data?.message ||
            "Profile information could not be loaded."
        );
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activeSection !== "donations" && activeSection !== "request-history") {
      return;
    }

    const loadHistory = async () => {
      try {
        setHistoryLoading(true);
        setError("");

        if (activeSection === "donations") {
          const response = await api.get("/profile/donation-history", {
            headers,
          });

          setDonations(response.data.donations || []);
        } else {
          const response = await api.get("/profile/request-history", {
            headers,
          });

          setRequests(response.data.requests || []);
        }
      } catch (historyError) {
        setError(
          historyError.response?.data?.message ||
            "History could not be loaded."
        );
      } finally {
        setHistoryLoading(false);
      }
    };

    loadHistory();
  }, [activeSection]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setError("Your browser does not support GPS location.");
      return;
    }

    setLocationLoading(true);
    setMessage("");
    setError("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        try {
          const response = await api.patch(
            "/profile/location",
            { latitude, longitude },
            { headers }
          );

          const updatedProfile = {
            ...profile,
            locationPoint: {
              type: "Point",
              coordinates: [longitude, latitude],
            },
          };

          setProfile(updatedProfile);
          onUserUpdate?.(updatedProfile);

          setMessage(
            response.data.message || "GPS location saved successfully."
          );
        } catch (locationError) {
          setError(
            locationError.response?.data?.message ||
              "Your location could not be saved."
          );
        } finally {
          setLocationLoading(false);
        }
      },
      (locationError) => {
        if (locationError.code === locationError.PERMISSION_DENIED) {
          setError("Please allow location access in your browser.");
        } else if (
          locationError.code === locationError.POSITION_UNAVAILABLE
        ) {
          setError("Your current location is unavailable.");
        } else if (locationError.code === locationError.TIMEOUT) {
          setError("Location detection timed out. Please try again.");
        } else {
          setError("Unable to detect your location.");
        }

        setLocationLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();

    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await api.patch(
        "/auth/profile",
        {
          name: formData.name,
          phone: formData.phone,
          bloodGroup: formData.bloodGroup || null,
          location: formData.location,
          isAvailable: formData.isAvailable,
        },
        { headers }
      );

      const updatedProfile = { ...profile, ...response.data.user };

      setProfile(updatedProfile);
      setFormData((previous) => ({
        ...previous,
        name: updatedProfile.name || "",
        phone: updatedProfile.phone || "",
        bloodGroup: updatedProfile.bloodGroup || "",
        location: updatedProfile.location || "",
        isAvailable: updatedProfile.isAvailable ?? false,
      }));

      onUserUpdate?.(updatedProfile);
      localStorage.setItem("lifelink_user", JSON.stringify(updatedProfile));

      setMessage(response.data.message || "Profile updated successfully.");
    } catch (saveError) {
      setError(
        saveError.response?.data?.message ||
          "Profile could not be updated."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleGetCertificate = async () => {
    if (Number(profile.donationCount || 0) < 1) {
      setError("Complete your first donation to unlock your certificate.");
      return;
    }

    setCertificateLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await api.get("/certificates/download", {
        headers,
        responseType: "blob",
      });

      const pdfBlob = new Blob([response.data], {
        type: "application/pdf",
      });

      const downloadUrl = window.URL.createObjectURL(pdfBlob);
      const downloadLink = document.createElement("a");

      downloadLink.href = downloadUrl;
      downloadLink.download = "LifeLink-Donation-Certificate.pdf";

      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();

      window.URL.revokeObjectURL(downloadUrl);

      setMessage("Your donation certificate has been downloaded.");
    } catch (certificateError) {
      let errorMessage =
        certificateError.response?.data?.message ||
        "Certificate could not be downloaded.";

      if (certificateError.response?.data instanceof Blob) {
        try {
          const errorData = JSON.parse(
            await certificateError.response.data.text()
          );

          errorMessage = errorData.message || errorMessage;
        } catch {
          errorMessage = "Certificate could not be downloaded.";
        }
      }

      setError(errorMessage);
    } finally {
      setCertificateLoading(false);
    }
  };

  const handleStartRequestEdit = (request) => {
    setEditingRequestId(request._id);
    setRequestActionMessage("");
    setRequestActionError("");

    setRequestEditData({
      bloodGroup: request.bloodGroup || "",
      units: request.units ?? request.requiredUnits ?? 1,
      hospital: request.hospital || "",
      location: request.location || "",
      neededAt: getLocalDateTimeValue(request.neededAt),
      reason: request.reason || "",
      urgency: request.urgency || "normal",
    });
  };

  const handleRequestEditChange = (event) => {
    const { name, value } = event.target;

    setRequestEditData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleCancelRequestEdit = () => {
    setEditingRequestId(null);
    setRequestEditData({});
    setRequestActionError("");
    setRequestActionMessage("");
  };

  const handleSaveRequestEdit = async (event, requestId) => {
    event.preventDefault();

    setRequestActionLoadingId(requestId);
    setRequestActionError("");
    setRequestActionMessage("");

    try {
      const response = await api.patch(
        `/blood-requests/${requestId}`,
        {
          bloodGroup: requestEditData.bloodGroup,
          units: Number(requestEditData.units),
          hospital: requestEditData.hospital.trim(),
          location: requestEditData.location.trim(),
          neededAt: new Date(requestEditData.neededAt).toISOString(),
          reason: requestEditData.reason.trim(),
          urgency: requestEditData.urgency,
        },
        { headers }
      );

      const updatedRequest = response.data.request;

      setRequests((previous) =>
        previous.map((request) =>
          request._id === requestId
            ? { ...request, ...updatedRequest }
            : request
        )
      );

      setEditingRequestId(null);
      setRequestEditData({});

      setRequestActionMessage(
        response.data.message || "Blood request updated successfully."
      );
    } catch (requestError) {
      setRequestActionError(
        requestError.response?.data?.message ||
          "Blood request could not be updated."
      );
    } finally {
      setRequestActionLoadingId(null);
    }
  };

  const handleCancelBloodRequest = async (request) => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this blood request? This action cannot be undone."
    );

    if (!confirmed) return;

    setRequestActionLoadingId(request._id);
    setRequestActionError("");
    setRequestActionMessage("");

    try {
      const response = await api.patch(
        `/blood-requests/${request._id}/cancel`,
        {},
        { headers }
      );

      setRequests((previous) =>
        previous.map((item) =>
          item._id === request._id
            ? {
                ...item,
                ...(response.data.request || {}),
                status: response.data.request?.status || "cancelled",
              }
            : item
        )
      );

      if (editingRequestId === request._id) {
        setEditingRequestId(null);
        setRequestEditData({});
      }

      setRequestActionMessage(
        response.data.message || "Blood request cancelled successfully."
      );
    } catch (requestError) {
      setRequestActionError(
        requestError.response?.data?.message ||
          "Blood request could not be cancelled."
      );
    } finally {
      setRequestActionLoadingId(null);
    }
  };

  const hasGpsLocation =
    profile.locationPoint?.type === "Point" &&
    Array.isArray(profile.locationPoint.coordinates) &&
    profile.locationPoint.coordinates.length === 2;

  const completedFields = [
    Boolean(formData.name.trim()),
    Boolean(formData.phone.trim()),
    Boolean(formData.bloodGroup),
    hasGpsLocation,
  ].filter(Boolean).length;

  const isProfileComplete = completedFields === 4;
  const donationCount = Number(profile.donationCount || 0);

  const lastDonationDate = profile.lastDonationDate
    ? new Date(profile.lastDonationDate)
    : null;

  const validLastDonationDate =
    lastDonationDate && !Number.isNaN(lastDonationDate.getTime());

  const donationEligibleAt = validLastDonationDate
    ? lastDonationDate.getTime() + DONATION_COOLDOWN_MS
    : null;

  const remainingTime =
    donationEligibleAt !== null
      ? Math.max(0, donationEligibleAt - currentTime)
      : 0;

  const countdownDays = Math.floor(remainingTime / 86400000);
  const countdownHours = Math.floor(
    (remainingTime % 86400000) / 3600000
  );
  const countdownMinutes = Math.floor(
    (remainingTime % 3600000) / 60000
  );
  const countdownSeconds = Math.floor(
    (remainingTime % 60000) / 1000
  );

  const isDonationEligible =
    !validLastDonationDate || remainingTime === 0;

  if (loading) {
    return (
      <div className="profile-page">
        <p className="profile-status">Loading your profile...</p>
      </div>
    );
  }

  if (activeSection === "donations") {
    return (
      <div className="profile-page">
        <div className="profile-heading">
          <span className="profile-eyebrow">YOUR CONTRIBUTION</span>
          <h1>Donation History</h1>
          <p>Your confirmed blood donations.</p>
        </div>

        {error && (
          <p className="profile-alert profile-alert-error">{error}</p>
        )}

        {historyLoading ? (
          <p className="profile-status">Loading donation history...</p>
        ) : donations.length === 0 ? (
          <div className="profile-empty">
            <div className="profile-empty-icon">✚</div>
            <h3>No donations yet</h3>
            <p>Your confirmed donations will appear here.</p>
          </div>
        ) : (
          <div className="profile-history-list">
            {donations.map((donation) => (
              <article
                className="profile-history-card"
                key={donation._id}
              >
                <div className="profile-history-blood">
                  {donation.bloodRequest?.bloodGroup || "Blood"}
                </div>

                <div className="profile-history-details">
                  <h3>
                    {donation.bloodRequest?.hospital ||
                      donation.bloodRequest?.location ||
                      "Blood donation"}
                  </h3>
                  <p>
                    Recipient: {donation.requester?.name || "Not available"}
                  </p>
                  <span>
                    {donation.confirmedAt
                      ? new Date(
                          donation.confirmedAt
                        ).toLocaleDateString()
                      : "Date unavailable"}
                  </span>
                </div>

                <span className="profile-confirmed">Confirmed</span>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeSection === "request-history") {
    return (
      <div className="profile-page">
        <div className="profile-heading">
          <span className="profile-eyebrow">YOUR ACTIVITY</span>
          <h1>Request History</h1>
          <p>Blood requests you have created.</p>
        </div>

        {error && (
          <p className="profile-alert profile-alert-error">{error}</p>
        )}

        {requestActionMessage && (
          <p className="profile-alert profile-alert-success">
            {requestActionMessage}
          </p>
        )}

        {requestActionError && (
          <p className="profile-alert profile-alert-error">
            {requestActionError}
          </p>
        )}

        {historyLoading ? (
          <p className="profile-status">Loading request history...</p>
        ) : requests.length === 0 ? (
          <div className="profile-empty">
            <div className="profile-empty-icon">▤</div>
            <h3>No requests yet</h3>
            <p>Your blood requests will appear here.</p>
          </div>
        ) : (
          <div className="profile-history-list">
            {requests.map((request) => {
              const isEditing = editingRequestId === request._id;
              const isActive = request.status === "active";
              const isActionLoading =
                requestActionLoadingId === request._id;

              return (
                <article
                  className="profile-history-card"
                  key={request._id}
                >
                  <div className="profile-history-blood">
                    {request.bloodGroup || "N/A"}
                  </div>

                  <div className="profile-history-details">
                    <h3>
                      {request.hospital || "Hospital not specified"}
                    </h3>
                    <p>
                      {request.location || "Location not specified"} ·{" "}
                      {request.units ?? request.requiredUnits ?? 0} bags
                    </p>
                    <span>
                      {request.createdAt
                        ? new Date(
                            request.createdAt
                          ).toLocaleDateString()
                        : "Date unavailable"}
                    </span>
                  </div>

                  <span className="profile-request-status">
                    {request.status || "Submitted"}
                  </span>

                  {isActive && !isEditing && (
                    <div className="profile-history-actions">
                      <button
                        type="button"
                        className="profile-location-button"
                        onClick={() => handleStartRequestEdit(request)}
                        disabled={isActionLoading}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className="profile-cancel-request-button"
                        onClick={() => handleCancelBloodRequest(request)}
                        disabled={isActionLoading}
                      >
                        {isActionLoading ? "Please wait..." : "Cancel Request"}
                      </button>
                    </div>
                  )}

                  {isEditing && (
                    <form
                      className="profile-request-edit-form"
                      onSubmit={(event) =>
                        handleSaveRequestEdit(event, request._id)
                      }
                    >
                      <div className="profile-form-grid">
                        <label className="profile-field">
                          <span>Blood Group</span>
                          <select
                            name="bloodGroup"
                            value={requestEditData.bloodGroup}
                            onChange={handleRequestEditChange}
                            required
                          >
                            {bloodGroups.map((group) => (
                              <option value={group} key={group}>
                                {group}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="profile-field">
                          <span>Units</span>
                          <input
                            type="number"
                            name="units"
                            min={request.confirmedUnits || 1}
                            max={20}
                            value={requestEditData.units}
                            onChange={handleRequestEditChange}
                            required
                          />
                        </label>

                        <label className="profile-field">
                          <span>Hospital</span>
                          <input
                            type="text"
                            name="hospital"
                            value={requestEditData.hospital}
                            onChange={handleRequestEditChange}
                            required
                          />
                        </label>

                        <label className="profile-field">
                          <span>Location</span>
                          <input
                            type="text"
                            name="location"
                            value={requestEditData.location}
                            onChange={handleRequestEditChange}
                            required
                          />
                        </label>

                        <label className="profile-field">
                          <span>Needed At</span>
                          <input
                            type="datetime-local"
                            name="neededAt"
                            value={requestEditData.neededAt}
                            onChange={handleRequestEditChange}
                            min={getLocalDateTimeValue(new Date())}
                            required
                          />
                        </label>

                        <label className="profile-field">
                          <span>Urgency</span>
                          <select
                            name="urgency"
                            value={requestEditData.urgency}
                            onChange={handleRequestEditChange}
                            required
                          >
                            <option value="normal">Normal</option>
                            <option value="urgent">Urgent</option>
                            {profile.role === "admin" && (
                              <option value="emergency">Emergency</option>
                            )}
                          </select>
                        </label>

                        <label className="profile-field profile-field-full">
                          <span>Reason</span>
                          <textarea
                            name="reason"
                            value={requestEditData.reason}
                            onChange={handleRequestEditChange}
                            maxLength={500}
                            required
                            rows={3}
                          />
                        </label>
                      </div>

                      <div className="profile-history-actions">
                        <button
                          type="submit"
                          className="profile-save-button"
                          disabled={isActionLoading}
                        >
                          {isActionLoading ? "Saving..." : "Save Changes"}
                        </button>

                        <button
                          type="button"
                          className="profile-location-button"
                          onClick={handleCancelRequestEdit}
                          disabled={isActionLoading}
                        >
                          Discard
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="profile-page">
      <div className="profile-heading">
        <span className="profile-eyebrow">LIFELINK ACCOUNT</span>
        <h1>
          {isProfileComplete ? "My Profile" : "Complete Your Profile"}
        </h1>
        <p>
          Keep your information updated to help us connect you with people
          who need blood.
        </p>
      </div>

      {message && (
        <p className="profile-alert profile-alert-success">{message}</p>
      )}

      {error && (
        <p className="profile-alert profile-alert-error">{error}</p>
      )}

      <div className="profile-dashboard-grid">
        <section className="profile-statistics-card">
          <div className="profile-section-heading">
            <div>
              <span className="profile-section-kicker">YOUR OVERVIEW</span>
              <h2>Statistics</h2>
            </div>
            <span className="profile-statistics-mark">✦</span>
          </div>

          <div className="profile-statistics-grid">
            <div className="profile-stat-item">
              <span className="profile-stat-icon">✓</span>
              <div>
                <strong>
                  {completedFields}
                  <small>/4</small>
                </strong>
                <span>Profile Complete</span>
              </div>
            </div>

            <div className="profile-stat-item">
              <span className="profile-stat-icon profile-stat-icon-red">
                ♥
              </span>
              <div>
                <strong>{donationCount}</strong>
                <span>Successful Donations</span>
              </div>
            </div>

            <div className="profile-stat-item">
              <span className="profile-stat-icon profile-stat-icon-gold">
                ●
              </span>
              <div>
                <strong>
                  {formData.isAvailable ? "Active" : "Paused"}
                </strong>
                <span>Donor Availability</span>
              </div>
            </div>
          </div>

          <div className="profile-statistics-footer">
            <span
              className={
                isProfileComplete
                  ? "profile-complete-badge"
                  : "profile-incomplete-badge"
              }
            >
              <i />
              {isProfileComplete
                ? "Profile completed"
                : "Profile needs attention"}
            </span>

            <span className="profile-blood-chip">
              {formData.bloodGroup || "Blood group not set"}
            </span>
          </div>
        </section>

        <section
          className={`profile-countdown-card ${
            isDonationEligible ? "is-eligible" : "is-waiting"
          }`}
        >
          <div className="profile-section-heading">
            <div>
              <span className="profile-section-kicker">
                DONOR READINESS
              </span>
              <h2>Donation Countdown</h2>
            </div>
            <span className="profile-countdown-status-dot" />
          </div>

          <div className="profile-countdown-content">
            <div
              className={`profile-countdown-ring ${
                isDonationEligible ? "ring-eligible" : "ring-waiting"
              }`}
            >
              <div className="profile-countdown-ring-inner">
                {isDonationEligible ? (
                  <>
                    <span className="profile-ring-status">Eligible</span>
                    <span className="profile-ring-caption">
                      Ready to donate
                    </span>
                  </>
                ) : (
                  <>
                    <strong className="profile-ring-days">
                      {countdownDays}
                    </strong>
                    <span className="profile-ring-days-label">DAYS</span>
                    <span className="profile-ring-clock">
                      {String(countdownHours).padStart(2, "0")}:
                      {String(countdownMinutes).padStart(2, "0")}:
                      {String(countdownSeconds).padStart(2, "0")}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="profile-countdown-description">
              <span
                className={`profile-countdown-pill ${
                  isDonationEligible ? "pill-eligible" : "pill-waiting"
                }`}
              >
                {isDonationEligible
                  ? "Donation window open"
                  : "90-day recovery period"}
              </span>

              <p>
                {isDonationEligible
                  ? validLastDonationDate
                    ? "Your recovery period is complete. You can donate again."
                    : "You have not recorded a donation yet. You are ready for your first donation."
                  : "Your next donation eligibility is approaching. The timer updates every second."}
              </p>
            </div>
          </div>
        </section>

        <section className="profile-form-card profile-update-card">
          <div className="profile-card-heading">
            <div>
              <span className="profile-section-kicker">
                ACCOUNT SETTINGS
              </span>
              <h2>Update Profile</h2>
              <p>Personal information and donor preferences.</p>
            </div>

            <div className="profile-avatar">
              {formData.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
          </div>

          <form onSubmit={handleSaveProfile}>
            <div className="profile-form-grid">
              <label className="profile-field">
                <span>Full Name</span>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  required
                  minLength={2}
                />
              </label>

              <label className="profile-field">
                <span>Phone Number</span>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="Enter your phone number"
                  required
                />
              </label>

              <label className="profile-field">
                <span>Email Address</span>
                <input type="email" value={profile.email || ""} disabled />
              </label>

              <label className="profile-field">
                <span>Blood Group</span>
                <select
                  name="bloodGroup"
                  value={formData.bloodGroup}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select blood group</option>
                  {bloodGroups.map((group) => (
                    <option value={group} key={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </label>

              <label className="profile-field profile-field-full">
                <span>Area / Location Name</span>
                <input
                  type="text"
                  name="location"
                  value={formData.location}
                  onChange={handleChange}
                  placeholder="Enter your area, city or address"
                />
              </label>
            </div>

            <div className="profile-location-box">
              <div>
                <h3>GPS Location</h3>
                <p>
                  Save your device location so nearby blood requests can
                  be matched accurately.
                </p>

                <span className={hasGpsLocation ? "gps-saved" : "gps-missing"}>
                  {hasGpsLocation
                    ? "GPS location saved"
                    : "GPS location not saved"}
                </span>
              </div>

              <button
                type="button"
                className="profile-location-button"
                onClick={handleDetectLocation}
                disabled={locationLoading}
              >
                {locationLoading
                  ? "Detecting..."
                  : hasGpsLocation
                    ? "Update GPS"
                    : "Detect My Location"}
              </button>
            </div>

            <label className="profile-availability">
              <input
                type="checkbox"
                name="isAvailable"
                checked={formData.isAvailable}
                onChange={handleChange}
              />

              <span className="profile-toggle-content">
                <strong>Available to donate blood</strong>
                <small>
                  Turn this on if you are currently willing and eligible
                  to donate.
                </small>
              </span>
            </label>

            <button
              type="submit"
              className="profile-save-button"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </form>
        </section>

        <section className="profile-certificate-card">
          <div className="profile-certificate-topline">
            <span className="profile-section-kicker">YOUR IMPACT</span>
            <span className="profile-certificate-seal">✦</span>
          </div>

          <div className="profile-certificate-art">
            <div className="profile-certificate-frame">
              <span className="profile-certificate-brand">LIFELINK</span>
              <span className="profile-certificate-emblem">♥</span>
              <span className="profile-certificate-title">Certificate</span>
              <span className="profile-certificate-subtitle">
                OF APPRECIATION
              </span>
              <span className="profile-certificate-rule" />
              <span className="profile-certificate-script">
                A life-saving contribution
              </span>
            </div>
          </div>

          <div className="profile-certificate-copy">
            <h2>Donation Certificate</h2>
            <p>
              {donationCount >= 1
                ? "Celebrate the difference you have made. Your personalized LifeLink certificate is ready."
                : "Your first successful donation unlocks a personalized certificate of appreciation."}
            </p>

            <div className="profile-certificate-meta">
              <span>
                <b>{donationCount}</b>{" "}
                {donationCount === 1 ? "Donation" : "Donations"} recorded
              </span>

              <span
                className={
                  donationCount >= 1
                    ? "certificate-unlocked"
                    : "certificate-locked"
                }
              >
                {donationCount >= 1
                  ? "Certificate unlocked"
                  : "Not unlocked yet"}
              </span>
            </div>

            <button
              type="button"
              className="profile-certificate-button"
              onClick={handleGetCertificate}
              disabled={certificateLoading || donationCount < 1}
            >
              <span>
                {certificateLoading
                  ? "Preparing Certificate..."
                  : "Download Certificate"}
              </span>
              <span className="profile-certificate-button-icon">↓</span>
            </button>

            <span className="profile-certificate-note">
              PDF certificate · Generated securely by LifeLink
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

export default Profile;
