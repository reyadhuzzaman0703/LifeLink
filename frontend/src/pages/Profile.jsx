
import { useEffect, useState } from "react";
import api from "../services/api";
import "./Profile.css";

const bloodGroups = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
];

const DONATION_COOLDOWN_DAYS = 90;
const DONATION_COOLDOWN_MS =
  DONATION_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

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

  const token = localStorage.getItem("lifelink_token");

  const headers = {
    Authorization: `Bearer ${token}`,
  };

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
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (
      activeSection !== "donations" &&
      activeSection !== "request-history"
    ) {
      return;
    }

    const loadHistory = async () => {
      try {
        setHistoryLoading(true);
        setError("");

        if (activeSection === "donations") {
          const response = await api.get(
            "/profile/donation-history",
            { headers }
          );

          setDonations(response.data.donations || []);
        } else {
          const response = await api.get(
            "/profile/request-history",
            { headers }
          );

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

      const updatedProfile = {
        ...profile,
        ...response.data.user,
      };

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

      localStorage.setItem(
        "lifelink_user",
        JSON.stringify(updatedProfile)
      );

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
          const errorText =
            await certificateError.response.data.text();
          const errorData = JSON.parse(errorText);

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

  const hasGpsLocation =
    profile.locationPoint?.type === "Point" &&
    Array.isArray(profile.locationPoint.coordinates) &&
    profile.locationPoint.coordinates.length === 2;

  const isProfileComplete =
    Boolean(formData.name.trim()) &&
    Boolean(formData.phone.trim()) &&
    Boolean(formData.bloodGroup) &&
    hasGpsLocation;

  const donationCount = Number(profile.donationCount || 0);
  const lastDonationDate = profile.lastDonationDate
    ? new Date(profile.lastDonationDate)
    : null;

  const validLastDonationDate =
    lastDonationDate &&
    !Number.isNaN(lastDonationDate.getTime());

  const donationEligibleAt = validLastDonationDate
    ? lastDonationDate.getTime() + DONATION_COOLDOWN_MS
    : null;

  const remainingTime =
    donationEligibleAt !== null
      ? Math.max(0, donationEligibleAt - currentTime)
      : 0;

  const countdownDays = Math.floor(
    remainingTime / (24 * 60 * 60 * 1000)
  );

  const countdownHours = Math.floor(
    (remainingTime % (24 * 60 * 60 * 1000)) /
      (60 * 60 * 1000)
  );

  const countdownMinutes = Math.floor(
    (remainingTime % (60 * 60 * 1000)) / (60 * 1000)
  );

  const countdownSeconds = Math.floor(
    (remainingTime % (60 * 1000)) / 1000
  );

  const isDonationEligible =
    donationEligibleAt !== null && remainingTime === 0;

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

        {error && <p className="profile-alert profile-alert-error">{error}</p>}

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
              <article className="profile-history-card" key={donation._id}>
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
                      ? new Date(donation.confirmedAt).toLocaleDateString()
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

        {error && <p className="profile-alert profile-alert-error">{error}</p>}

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
            {requests.map((request) => (
              <article className="profile-history-card" key={request._id}>
                <div className="profile-history-blood">
                  {request.bloodGroup || "N/A"}
                </div>
                <div className="profile-history-details">
                  <h3>{request.hospital || "Hospital not specified"}</h3>
                  <p>
                    {request.location || "Location not specified"} ·{" "}
                    {request.units ?? request.requiredUnits ?? 0} bags
                  </p>
                  <span>
                    {request.createdAt
                      ? new Date(request.createdAt).toLocaleDateString()
                      : "Date unavailable"}
                  </span>
                </div>
                <span className="profile-request-status">
                  {request.status || "Submitted"}
                </span>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="profile-page">
      <div className="profile-heading">
        <span className="profile-eyebrow">LIFELINK ACCOUNT</span>
        <h1>{isProfileComplete ? "My Profile" : "Complete Your Profile"}</h1>
        <p>
          Keep your information updated to help us connect you with people
          who need blood.
        </p>
      </div>

      {message && (
        <p className="profile-alert profile-alert-success">{message}</p>
      )}

      {error && <p className="profile-alert profile-alert-error">{error}</p>}

      <div className="profile-layout">
        <section className="profile-form-card">
          <div className="profile-card-heading">
            <div>
              <h2>Personal Information</h2>
              <p>Your basic account and donor details.</p>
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
                <input
                  type="email"
                  value={profile.email || ""}
                  disabled
                />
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
                  Save your device location so nearby blood requests can be
                  matched accurately.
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
                  Turn this on if you are currently willing and eligible to
                  donate.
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

        <aside className="profile-summary-card">
          <h2>Profile Status</h2>
          <div className="profile-completion">
            <div className="profile-completion-number">
              {[
                Boolean(formData.name.trim()),
                Boolean(formData.phone.trim()),
                Boolean(formData.bloodGroup),
                hasGpsLocation,
              ].filter(Boolean).length}
              <span>/4</span>
            </div>
            <p>Required details completed</p>
          </div>

          <ul className="profile-checklist">
            <li className={formData.name.trim() ? "completed" : ""}>
              <span>{formData.name.trim() ? "✓" : "○"}</span>
              Full name
            </li>
            <li className={formData.phone.trim() ? "completed" : ""}>
              <span>{formData.phone.trim() ? "✓" : "○"}</span>
              Phone number
            </li>
            <li className={formData.bloodGroup ? "completed" : ""}>
              <span>{formData.bloodGroup ? "✓" : "○"}</span>
              Blood group
            </li>
            <li className={hasGpsLocation ? "completed" : ""}>
              <span>{hasGpsLocation ? "✓" : "○"}</span>
              GPS location
            </li>
          </ul>

          <div className="profile-donation-count">
            <span>Successful Donations</span>
            <strong>{donationCount}</strong>
          </div>

          <div className="profile-donation-count">
            <span>Donation Eligibility</span>

            {validLastDonationDate && remainingTime > 0 ? (
              <>
                <strong>{countdownDays} Days</strong>
                <p>
                  {String(countdownHours).padStart(2, "0")} Hours :{" "}
                  {String(countdownMinutes).padStart(2, "0")} Minutes :{" "}
                  {String(countdownSeconds).padStart(2, "0")} Seconds
                </p>
                <small>
                  Your 90-day donation cooldown is in progress.
                </small>
              </>
            ) : (
              <>
                <strong>
                  {isDonationEligible
                    ? "Eligible to Donate"
                    : "Ready to Donate"}
                </strong>
                <p>
                  {isDonationEligible
                    ? "Your donation cooldown is complete."
                    : "Your first donation can be recorded when confirmed."}
                </p>
              </>
            )}
          </div>

          <div className="profile-donation-count">
            <span>Donation Certificate</span>
            <p>
              {donationCount >= 1
                ? "Your donation certificate is ready."
                : "Complete your first donation to unlock your certificate."}
            </p>

            <button
              type="button"
              className="profile-save-button"
              onClick={handleGetCertificate}
              disabled={certificateLoading || donationCount < 1}
            >
              {certificateLoading
                ? "Generating Certificate..."
                : "Get Certificate"}
            </button>
          </div>

          <p className="profile-summary-note">
            Your information helps LifeLink connect blood donors with people
            in need.
          </p>
        </aside>
      </div>
    </div>
  );
}

export default Profile;