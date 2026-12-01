
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import DashboardSidebar from "../components/DashboardSidebar";
import DashboardHeader from "../components/DashboardHeader";
import RouteMap from "../components/RouteMap";
import BloodRequest from "./BloodRequest";
import Profile from "./Profile";
import DonorNotifications from "./DonorNotifications";
import AdminDashboard from "./AdminDashboard";
import AdminCreateBulletin from "./AdminCreateBulletin";
import AdminUsersPanel from "../components/admin/AdminUsersPanel";
import AdminDonationsPanel from "../components/admin/AdminDonationsPanel";
import AdminBloodRequestsPanel from "../components/admin/AdminBloodRequestsPanel";
import AdminBulletinsPanel from "../components/admin/AdminBulletinsPanel";
import EmergencyBulletin from "../components/EmergencyBulletin";
import "./DashboardFeed.css";
import "../components/Dashboard.css";
import "./AdminDashboard.css";

function Dashboard({ user, onLogout, onUserUpdate }) {
  const [activeSection, setActiveSection] = useState(() => {
    const sectionParam = new URLSearchParams(window.location.search).get(
      "section"
    );
    if (sectionParam) return sectionParam;
    return user?.role === "admin" ? "admin" : "overview";
  });
  const [adminUserFilter, setAdminUserFilter] = useState({
    bloodGroup: "",
    availableOnly: false,
  });

  const [requests, setRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState("");

  const [requestSort, setRequestSort] = useState("newest");
  const [filterOpen, setFilterOpen] = useState(false);

  const [locationLoading, setLocationLoading] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [locationMessage, setLocationMessage] = useState("");

  const [isMapExpanded, setIsMapExpanded] = useState(false);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [routeData, setRouteData] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");

  useEffect(() => {
    const sectionParam = new URLSearchParams(window.location.search).get(
      "section"
    );
    if (sectionParam) {
      setActiveSection(sectionParam);
      return;
    }

    if (user?.role === "admin") {
      setActiveSection("admin");
    } else if (user) {
      setActiveSection("overview");
    }
  }, [user?.role]);

  const fetchRequests = useCallback(async () => {
    try {
      setRequestsLoading(true);
      setRequestsError("");

      const token = localStorage.getItem("lifelink_token");

      const response = await api.get("/blood-requests", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setRequests(response.data.requests || []);
    } catch (error) {
      console.error("Blood requests loading error:", error);

      setRequestsError(
        error.response?.data?.message ||
          "Blood requests could not be loaded."
      );
    } finally {
      setRequestsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role !== "admin") {
      fetchRequests();
    } else {
      setRequestsLoading(false);
    }
  }, [fetchRequests, user?.role]);

  const handleRequestCreated = async () => {
    await fetchRequests();
    setActiveSection("overview");
  };

  const filteredRequests = useMemo(() => {
    let result = [...requests];

    if (activeSection === "blood-requests") {
      if (!user?.bloodGroup) {
        return [];
      }
      result = result.filter(
        (request) => request.bloodGroup === user.bloodGroup
      );
    }

    if (requestSort === "emergency") {
      result = result.filter(
        (request) =>
          request.urgency?.toLowerCase() === "emergency"
      );
    }

    result.sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();

      if (requestSort === "oldest") {
        return dateA - dateB;
      }

      return dateB - dateA;
    });

    return result;
  }, [requests, requestSort, activeSection, user?.bloodGroup]);

  const handleSetMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationMessage(
        "Your browser does not support location detection."
      );
      return;
    }

    setLocationLoading(true);
    setLocationMessage("");

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        try {
          const token = localStorage.getItem("lifelink_token");

          const response = await api.patch(
            "/profile/location",
            {
              latitude,
              longitude,
            },
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

          setUserLocation({
            latitude,
            longitude,
          });

          setLocationMessage(
            response.data.message ||
              "Your location has been saved."
          );
        } catch (error) {
          console.error("Location saving error:", error);

          setLocationMessage(
            error.response?.data?.message ||
              "Location detected, but could not be saved."
          );
        } finally {
          setLocationLoading(false);
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setLocationMessage(
            "Please allow location access in your browser."
          );
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setLocationMessage(
            "Your location is currently unavailable."
          );
        } else if (error.code === error.TIMEOUT) {
          setLocationMessage(
            "Location detection timed out. Please try again."
          );
        } else {
          setLocationMessage(
            "Unable to detect your location."
          );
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

  const handleViewRoute = async (request) => {
    try {
      setSelectedRequest(request);
      setRouteData(null);
      setRouteError("");
      setRouteLoading(true);

      const token = localStorage.getItem("lifelink_token");

      const response = await api.get(
        `/blood-requests/${request._id}/route`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setRouteData(response.data);
    } catch (error) {
      console.error("Route loading error:", error);

      setRouteError(
        error.response?.data?.message ||
          "Hospital route could not be loaded."
      );
    } finally {
      setRouteLoading(false);
    }
  };

  const handleCloseRoute = () => {
    setSelectedRequest(null);
    setRouteData(null);
    setRouteError("");
    setRouteLoading(false);
  };

  const activeRequestCount = requests.length;

  const urgentRequestCount = requests.filter((request) => {
    const urgency = request.urgency?.toLowerCase();

    return urgency === "urgent" || urgency === "emergency";
  }).length;

  const hospitalCount = new Set(
    requests
      .map((request) => {
        if (typeof request.hospital === "string") {
          return request.hospital;
        }

        return (
          request.hospitalName ||
          request.hospital?.name
        );
      })
      .filter(Boolean)
  ).size;

  const getRequesterName = (request) => {
    return (
      request.requester?.name ||
      request.requesterName ||
      request.patientName ||
      request.patient ||
      "Blood request"
    );
  };

  const getHospitalName = (request) => {
    if (typeof request.hospital === "string") {
      return request.hospital;
    }

    return (
      request.hospitalName ||
      request.hospital?.name ||
      "Hospital not specified"
    );
  };

  const getRequestLocation = (request) => {
    if (typeof request.location === "string") {
      return request.location;
    }

    return (
      request.location?.address ||
      request.address ||
      request.area ||
      "Location not specified"
    );
  };

  const getUrgency = (request) => {
    const urgency = request.urgency || "Normal";

    return (
      urgency.charAt(0).toUpperCase() +
      urgency.slice(1).toLowerCase()
    );
  };

  const sectionTitles = {
    "donor-notifications": "Donor Notifications",
    "blood-requests": "Blood Requests",
    donations: "Donation History",
    "request-history": "Request History",
    emergency: "Emergency Bulletin",
    profile: "My Profile",
    admin: "Admin Panel",
    "create-bulletin": "Create Bulletin",
  };

  const filterLabels = {
    newest: "New to old",
    oldest: "Old to new",
    emergency: "Emergency",
  };

  const handleNavigate = (section, options = {}) => {
    if (section === "admin-users") {
      setAdminUserFilter({
        bloodGroup: options.bloodGroup || "",
        availableOnly: Boolean(options.availableOnly),
      });
    }
    setActiveSection(section);
  };

  return (
    <div className="dashboard-layout">
      <DashboardSidebar
        user={user}
        onLogout={onLogout}
        activeSection={activeSection}
        onNavigate={(section) => handleNavigate(section)}
      />

      <main className="dashboard-main">
        <DashboardHeader
          user={user}
          activeSection={activeSection}
          onLogout={onLogout}
        />

        {activeSection === "admin" && user?.role === "admin" ? (
          <AdminDashboard user={user} onNavigate={handleNavigate} />
        ) : activeSection === "admin-users" && user?.role === "admin" ? (
          <div className="admin-dashboard">
            <AdminUsersPanel
              key={`${adminUserFilter.bloodGroup}-${adminUserFilter.availableOnly}`}
              initialBloodGroup={adminUserFilter.bloodGroup}
              initialAvailableOnly={adminUserFilter.availableOnly}
            />
          </div>
        ) : activeSection === "admin-donations" && user?.role === "admin" ? (
          <div className="admin-dashboard">
            <AdminDonationsPanel />
          </div>
        ) : activeSection === "admin-blood-requests" &&
          user?.role === "admin" ? (
          <div className="admin-dashboard">
            <AdminBloodRequestsPanel />
          </div>
        ) : activeSection === "admin-bulletins" && user?.role === "admin" ? (
          <div className="admin-dashboard">
            <AdminBulletinsPanel />
          </div>
        ) : activeSection === "create-bulletin" && user?.role === "admin" ? (
          <AdminCreateBulletin
            user={user}
            onNavigate={setActiveSection}
          />
        ) : activeSection === "blood-request" ? (
          <BloodRequest
            user={user}
            onBack={() => setActiveSection("overview")}
            onRequestCreated={handleRequestCreated}
          />
        ) : activeSection === "profile" ||
          activeSection === "donations" ||
          activeSection === "request-history" ? (
          <Profile
            user={user}
            activeSection={activeSection}
            onUserUpdate={onUserUpdate}
          />
        ) : activeSection === "donor-notifications" ? (
          <DonorNotifications user={user} />
        ) : activeSection === "emergency" ? (
          <EmergencyBulletin user={user} />
        ) : activeSection === "overview" ||
          activeSection === "blood-requests" ? (
          <div className="feed-page">
            <section className="feed-heading">
              <div>
                <span className="feed-eyebrow">
                  {activeSection === "blood-requests"
                    ? "MATCHING REQUESTS"
                    : "LIFELINK COMMUNITY"}
                </span>

                <h1>
                  {activeSection === "blood-requests"
                    ? "Blood Requests"
                    : "Blood Request Feed"}
                </h1>

                <p>
                  {activeSection === "blood-requests"
                    ? user?.bloodGroup
                      ? `Showing blood requests matching your blood group (${user.bloodGroup}).`
                      : "Set your blood group in My Profile to see matching blood requests."
                    : "Find nearby blood requests and help someone in need."}
                </p>
              </div>

              <button
                className="feed-create-button"
                onClick={() => setActiveSection("blood-request")}
              >
                + Create Request
              </button>
            </section>

            <section className="feed-stats">
              <div className="feed-stat-card">
                <span>Active Requests</span>
                <strong>
                  {requestsLoading ? "..." : activeRequestCount}
                </strong>
              </div>

              <div className="feed-stat-card">
                <span>Urgent Requests</span>
                <strong className="stat-red">
                  {requestsLoading ? "..." : urgentRequestCount}
                </strong>
              </div>

              <div className="feed-stat-card">
                <span>Nearby Hospitals</span>
                <strong>
                  {requestsLoading ? "..." : hospitalCount}
                </strong>
              </div>
            </section>

            <div className="feed-content">
              <section className="request-feed">
                <div className="feed-section-heading">
                  <div>
                    <h2>Nearby Requests</h2>
                    <p>Blood requests around your location</p>
                  </div>

                  <div className="feed-filter-wrapper">
                    <button
                      type="button"
                      className="feed-filter-button"
                      onClick={() =>
                        setFilterOpen((previous) => !previous)
                      }
                      aria-expanded={filterOpen}
                    >
                      {filterLabels[requestSort]}
                      <span>{filterOpen ? "▲" : "▼"}</span>
                    </button>

                    {filterOpen && (
                      <div className="feed-filter-dropdown">
                        <button
                          type="button"
                          className={
                            requestSort === "newest" ? "active" : ""
                          }
                          onClick={() => {
                            setRequestSort("newest");
                            setFilterOpen(false);
                          }}
                        >
                          New to old
                        </button>

                        <button
                          type="button"
                          className={
                            requestSort === "oldest" ? "active" : ""
                          }
                          onClick={() => {
                            setRequestSort("oldest");
                            setFilterOpen(false);
                          }}
                        >
                          Old to new
                        </button>

                        <button
                          type="button"
                          className={
                            requestSort === "emergency" ? "active" : ""
                          }
                          onClick={() => {
                            setRequestSort("emergency");
                            setFilterOpen(false);
                          }}
                        >
                          Emergency
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="request-list">
                  {requestsLoading && (
                    <p className="feed-status">
                      Loading blood requests...
                    </p>
                  )}

                  {!requestsLoading && requestsError && (
                    <p className="feed-status feed-error">
                      {requestsError}
                    </p>
                  )}

                  {!requestsLoading &&
                    !requestsError &&
                    filteredRequests.length === 0 && (
                      <p className="feed-status">
                        {requestSort === "emergency"
                          ? "No emergency requests found."
                          : "No active blood requests found."}
                      </p>
                    )}

                  {!requestsLoading &&
                    !requestsError &&
                    filteredRequests.map((request) => {
                      const urgency = getUrgency(request);

                      return (
                        <article
                          className="request-card"
                          key={request._id || request.id}
                        >
                          <div className="request-card-top">
                            <div className="blood-group-badge">
                              {request.bloodGroup || "N/A"}
                            </div>

                            <span
                              className={`urgency-badge ${urgency.toLowerCase()}`}
                            >
                              {urgency}
                            </span>
                          </div>

                          <h3>{getRequesterName(request)}</h3>

                          <div className="request-details">
                            <p>
                              <span>Units needed</span>
                              <strong>
                                {request.units ??
                                  request.requiredUnits ??
                                  0} bags
                              </strong>
                            </p>

                            <p>
                              <span>Hospital</span>
                              <strong>
                                {getHospitalName(request)}
                              </strong>
                            </p>

                            <p>
                              <span>Location</span>
                              <strong>
                                {getRequestLocation(request)}
                              </strong>
                            </p>
                          </div>

                          <div className="request-card-bottom">
                            <div className="request-distance">
                              <span>📍</span>

                              {request.distance ||
                                "Distance unavailable"}

                              <span className="request-time">
                                ·{" "}
                                {request.createdAt
                                  ? new Date(
                                      request.createdAt
                                    ).toLocaleString()
                                  : "Recently"}
                              </span>
                            </div>

                            <button
                              className="request-details-button"
                              onClick={() => handleViewRoute(request)}
                            >
                              View Details
                            </button>
                          </div>
                        </article>
                      );
                    })}
                </div>
              </section>

              <aside
                className={`feed-map-panel ${
                  isMapExpanded ? "map-expanded" : ""
                }`}
              >
                <div className="map-panel-heading">
                  <div>
                    <h2>My Location</h2>
                    <p>Your current device location</p>
                  </div>

                  <div className="map-panel-actions">
                    <span className="map-live-dot">GPS</span>

                    <button
                      type="button"
                      className="map-expand-button"
                      onClick={() =>
                        setIsMapExpanded((previous) => !previous)
                      }
                      title={
                        isMapExpanded
                          ? "Restore map"
                          : "Expand map"
                      }
                      aria-label={
                        isMapExpanded
                          ? "Restore map"
                          : "Expand map"
                      }
                    >
                      {isMapExpanded ? (
                        <svg
                          viewBox="0 0 24 24"
                          width="20"
                          height="20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M8 3v5H3" />
                          <path d="M3 8l7-7" />
                          <path d="M16 21v-5h5" />
                          <path d="M21 16l-7 7" />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 24 24"
                          width="20"
                          height="20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M15 3h6v6" />
                          <path d="M21 3l-7 7" />
                          <path d="M9 21H3v-6" />
                          <path d="M3 21l7-7" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="map-placeholder real-map-container">
                  <RouteMap
                    userLocation={userLocation}
                    onMapClick={async ({ latitude, longitude }) => {
                      setUserLocation({ latitude, longitude });
                      try {
                        const token = localStorage.getItem("lifelink_token");
                        const response = await api.patch(
                          "/profile/location",
                          { latitude, longitude },
                          { headers: { Authorization: `Bearer ${token}` } }
                        );
                        setLocationMessage(
                          response.data.message ||
                            "Your location has been pinned and saved."
                        );
                      } catch {
                        setLocationMessage(
                          "Location pinned on map, but could not save to profile."
                        );
                      }
                    }}
                  />

                  <button
                    type="button"
                    className="map-location-button"
                    onClick={handleSetMyLocation}
                    disabled={locationLoading}
                  >
                    {locationLoading
                      ? "Detecting..."
                      : userLocation
                        ? "Update Location"
                        : "Detect My Location"}
                  </button>
                </div>

                {locationMessage ? (
                  <p className="map-note">{locationMessage}</p>
                ) : (
                  <p className="map-note">
                    Detect your device location to use nearby features.
                  </p>
                )}
              </aside>
            </div>

            {selectedRequest && (
              <div
                className="route-modal-overlay"
                onClick={handleCloseRoute}
              >
                <div
                  className="route-modal"
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="route-modal-header">
                    <div>
                      <span className="feed-eyebrow">
                        LIFELINK DIRECTIONS
                      </span>

                      <h2>
                        {getHospitalName(selectedRequest)}
                      </h2>

                      <p>
                        {getRequestLocation(selectedRequest)}
                      </p>
                    </div>

                    <button
                      className="route-modal-close"
                      onClick={handleCloseRoute}
                      aria-label="Close route"
                    >
                      ×
                    </button>
                  </div>

                  <div
                    className="route-summary"
                    style={{ marginBottom: "14px" }}
                  >
                    <div>
                      <span>Requester</span>
                      <strong>{getRequesterName(selectedRequest)}</strong>
                    </div>

                    <div>
                      <span>Blood Group & Units</span>
                      <strong>
                        {selectedRequest.bloodGroup || "N/A"} ·{" "}
                        {selectedRequest.units ??
                          selectedRequest.requiredUnits ??
                          0}{" "}
                        bags
                      </strong>
                    </div>

                    <div>
                      <span>Urgency</span>
                      <strong>{getUrgency(selectedRequest)}</strong>
                    </div>

                    <div>
                      <span>Needed At</span>
                      <strong>
                        {selectedRequest.neededAt
                          ? new Date(selectedRequest.neededAt).toLocaleString()
                          : "As soon as possible"}
                      </strong>
                    </div>

                    {(selectedRequest.contactPerson ||
                      selectedRequest.contactNumber ||
                      selectedRequest.requester?.phone) && (
                      <div>
                        <span>Contact</span>
                        <strong>
                          {selectedRequest.contactPerson ||
                            getRequesterName(selectedRequest)}
                          {selectedRequest.contactNumber ||
                          selectedRequest.requester?.phone
                            ? ` (${
                                selectedRequest.contactNumber ||
                                selectedRequest.requester?.phone
                              })`
                            : ""}
                        </strong>
                      </div>
                    )}

                    {selectedRequest.reason && (
                      <div>
                        <span>Reason</span>
                        <strong>{selectedRequest.reason}</strong>
                      </div>
                    )}
                  </div>

                  {routeLoading && (
                    <div className="route-modal-status">
                      Calculating road route...
                    </div>
                  )}

                  {routeError && (
                    <div className="route-modal-status route-modal-error">
                      {routeError}
                    </div>
                  )}

                  {routeData?.route && (
                    <>
                      <div className="route-summary">
                        <div>
                          <span>Road Distance</span>
                          <strong>
                            {routeData.route.distanceKm} km
                          </strong>
                        </div>

                        <div>
                          <span>Estimated Time</span>
                          <strong>
                            {routeData.route.durationMinutes} min
                          </strong>
                        </div>
                      </div>

                      <div className="route-modal-map">
                        <RouteMap
                          userLocation={routeData.route.start}
                          destination={routeData.route.destination}
                          routeCoordinates={routeData.route.coordinates}
                        />
                      </div>

                      <p className="route-modal-note">
                        Estimated driving route. Actual travel time may vary.
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="feed-page">
            <section className="feed-heading">
              <div>
                <span className="feed-eyebrow">
                  LIFELINK
                </span>
                <h1>{sectionTitles[activeSection] || "Dashboard"}</h1>
                <p>
                  This section will be available soon.
                </p>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default Dashboard;
