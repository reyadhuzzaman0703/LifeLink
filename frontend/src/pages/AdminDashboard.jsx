import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import AdminUsersPanel from "../components/admin/AdminUsersPanel";
import AdminDonationsPanel from "../components/admin/AdminDonationsPanel";
import AdminBloodRequestsPanel from "../components/admin/AdminBloodRequestsPanel";
import AdminBulletinsPanel from "../components/admin/AdminBulletinsPanel";
import "./AdminDashboard.css";

const DEFAULT_BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
];

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function getPercentage(value, total) {
  if (!total) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

function buildConicGradient(items, total) {
  if (!total) return "#303030";
  let cumulative = 0;
  const stops = [];

  for (const item of items) {
    const pct = (Number(item.value || 0) / total) * 100;
    if (pct <= 0) continue;
    const start = cumulative;
    const end = cumulative + pct;
    stops.push(`${item.color} ${start.toFixed(2)}% ${end.toFixed(2)}%`);
    cumulative = end;
  }

  return stops.length > 0 ? `conic-gradient(${stops.join(", ")})` : "#303030";
}

function StatCard({
  title,
  value,
  subtitle,
  icon,
  accent,
  active,
  onClick,
  actionLabel = "View",
}) {
  return (
    <button
      type="button"
      className={`admin-stat-card admin-stat-card-clickable ${accent || ""} ${
        active ? "is-active" : ""
      }`}
      onClick={onClick}
    >
      <div className="admin-stat-card-top">
        <span className="admin-stat-icon">{icon}</span>
        <span className="admin-stat-label">{title}</span>
        <span className="admin-stat-action">{actionLabel} →</span>
      </div>

      <h3>{formatNumber(value)}</h3>
      <p>{subtitle}</p>
    </button>
  );
}

function StatusBar({ label, value, total, color }) {
  const percentage = getPercentage(value, total);

  return (
    <div className="admin-status-row">
      <div className="admin-status-info">
        <span>{label}</span>
        <strong>{formatNumber(value)}</strong>
      </div>

      <div className="admin-status-track">
        <div
          className="admin-status-fill"
          style={{
            width: `${percentage}%`,
            background: color,
          }}
        />
      </div>
    </div>
  );
}

function BloodGroupChart({ bloodGroups, onSelectBloodGroup }) {
  const normalized =
    bloodGroups && bloodGroups.length > 0
      ? bloodGroups
      : DEFAULT_BLOOD_GROUPS.map((bg) => ({
          bloodGroup: bg,
          total: 0,
          available: 0,
        }));

  const maxCount = Math.max(
    1,
    ...normalized.map((item) => Number(item.total || 0))
  );
  const totalRegistered = normalized.reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );

  return (
    <div className="admin-chart-card admin-bloodgroup-card">
      <div className="admin-chart-heading">
        <div>
          <h3>Registered Blood Groups</h3>
          <p>
            Distribution of registered users by blood group (click a group to
            filter users)
          </p>
        </div>

        <span className="admin-chart-total">
          {formatNumber(totalRegistered)}
        </span>
      </div>

      <div className="admin-bloodgroup-chart">
        {normalized.map((item) => {
          const total = Number(item.total || 0);
          const available = Number(item.available || 0);
          const heightPct =
            total > 0 ? Math.max(10, Math.round((total / maxCount) * 100)) : 4;
          const availHeightPct =
            total > 0 ? Math.round((available / total) * 100) : 0;

          return (
            <button
              type="button"
              key={item.bloodGroup}
              className="admin-bg-bar-col"
              onClick={() => onSelectBloodGroup(item.bloodGroup)}
              title={`${item.bloodGroup}: ${total} registered (${available} available)`}
            >
              <span className="admin-bg-count">{formatNumber(total)}</span>

              <div className="admin-bg-track">
                <div
                  className="admin-bg-fill"
                  style={{ height: `${heightPct}%` }}
                >
                  {available > 0 && (
                    <div
                      className="admin-bg-avail-fill"
                      style={{ height: `${availHeightPct}%` }}
                    />
                  )}
                </div>
              </div>

              <span className="admin-bg-label">{item.bloodGroup}</span>
              <span className="admin-bg-sub">{available} avail</span>
            </button>
          );
        })}
      </div>

      <div className="admin-bg-legend">
        <span>
          <i className="admin-bg-dot total" /> Total Registered
        </span>
        <span>
          <i className="admin-bg-dot available" /> Available Donors
        </span>
      </div>
    </div>
  );
}

function AdminDashboard({ user }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState("overview");
  const [userFilterPreset, setUserFilterPreset] = useState({
    bloodGroup: "",
    availableOnly: false,
  });

  const fetchStats = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/admin/dashboard/stats");

      setStats(response.data.stats);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load admin dashboard statistics."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadInitialStats = async () => {
      try {
        const response = await api.get("/admin/dashboard/stats");
        if (!cancelled) {
          setStats(response.data.stats);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Unable to load admin dashboard statistics."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadInitialStats();

    return () => {
      cancelled = true;
    };
  }, []);

  const openUsersTab = (bloodGroup = "", availableOnly = false) => {
    setUserFilterPreset({ bloodGroup, availableOnly });
    setActiveTab("users");
  };

  if (loading) {
    return (
      <div className="admin-dashboard">
        <div className="admin-dashboard-loading">
          <div className="admin-loading-spinner" />
          <p>Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="admin-dashboard">
        <div className="admin-dashboard-error">
          <span>⚠️</span>
          <h3>Dashboard unavailable</h3>
          <p>{error}</p>
          <button onClick={() => fetchStats()}>Try Again</button>
        </div>
      </div>
    );
  }

  const users = stats?.users || {};
  const donors = stats?.donors || {};
  const requests = stats?.bloodRequests || {};
  const donations = stats?.donations || {};
  const units = stats?.bloodUnits || {};
  const bulletins = stats?.emergencyBulletins || {};
  const bloodGroups = stats?.bloodGroups || [];

  const requestStatuses = [
    {
      label: "Active",
      value: requests.active,
      color: "#ef4444",
    },
    {
      label: "Fulfilled",
      value: requests.fulfilled,
      color: "#22c55e",
    },
    {
      label: "Cancelled",
      value: requests.cancelled,
      color: "#f59e0b",
    },
    {
      label: "Expired",
      value: requests.expired,
      color: "#64748b",
    },
  ];

  const userStatuses = [
    {
      label: "Active users",
      value: users.active,
      color: "#22c55e",
    },
    {
      label: "Blocked users",
      value: users.blocked,
      color: "#ef4444",
    },
  ];

  const requestTotal = Number(requests.total || 0);
  const userTotal = Number(users.total || 0);
  const requestedUnits = Number(units.requested || 0);
  const confirmedUnits = Number(units.confirmed || 0);
  const remainingUnits = Number(units.remaining || 0);

  return (
    <div className="admin-dashboard">
      <section className="admin-dashboard-welcome">
        <div className="admin-welcome-content">
          <span className="admin-welcome-label">LIFELINK ADMINISTRATION</span>

          <h2>
            Welcome back, <span>{user?.name || "Administrator"}</span>
          </h2>

          <p>
            Monitor platform activity, manage users and donations, and keep the
            LifeLink community safe and connected.
          </p>
        </div>

        <div className="admin-welcome-symbol">♥</div>
      </section>

      <div className="admin-dashboard-heading">
        <div>
          <h2>Platform Overview</h2>
          <p>
            Click any card below to inspect and manage users, donations, or
            requests
          </p>
        </div>

        <button
          className="admin-refresh-button"
          onClick={() => fetchStats(true)}
          disabled={refreshing}
        >
          <span className={refreshing ? "admin-refresh-spinning" : ""}>↻</span>
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && <div className="admin-refresh-error">{error}</div>}

      <section className="admin-stats-grid">
        <StatCard
          title="Total Users"
          value={users.total}
          subtitle={`${formatNumber(users.active)} active · ${formatNumber(
            users.blocked
          )} blocked`}
          icon="♙"
          accent="admin-card-red"
          active={activeTab === "users" && !userFilterPreset.availableOnly}
          onClick={() => openUsersTab("", false)}
          actionLabel="Manage"
        />

        <StatCard
          title="Available Donors"
          value={donors.available}
          subtitle={`${formatNumber(donors.total)} registered donors`}
          icon="♥"
          accent="admin-card-green"
          active={activeTab === "users" && userFilterPreset.availableOnly}
          onClick={() => openUsersTab("", true)}
          actionLabel="Filter"
        />

        <StatCard
          title="Blood Requests"
          value={requests.total}
          subtitle={`${formatNumber(requests.active)} currently active`}
          icon="✚"
          accent="admin-card-orange"
          active={activeTab === "blood-requests"}
          onClick={() => setActiveTab("blood-requests")}
          actionLabel="Manage"
        />

        <StatCard
          title="Successful Donations"
          value={donations.total}
          subtitle={`${formatNumber(
            donations.confirmedRecords ?? donations.total
          )} confirmed records`}
          icon="♡"
          accent="admin-card-purple"
          active={activeTab === "donations"}
          onClick={() => setActiveTab("donations")}
          actionLabel="View List"
        />

        <StatCard
          title="Blood Units Confirmed"
          value={units.confirmed}
          subtitle={`${formatNumber(units.remaining)} units still needed`}
          icon="◉"
          accent="admin-card-blue"
          active={false}
          onClick={() => setActiveTab("blood-requests")}
          actionLabel="Inspect"
        />

        <StatCard
          title="Active Emergencies"
          value={bulletins.active}
          subtitle={`${formatNumber(bulletins.total)} total bulletins`}
          icon="⚠"
          accent="admin-card-red"
          active={activeTab === "bulletins"}
          onClick={() => setActiveTab("bulletins")}
          actionLabel="Manage"
        />
      </section>

      <nav className="admin-tabs-bar" aria-label="Admin sections">
        <button
          type="button"
          className={`admin-tab-btn ${
            activeTab === "overview" ? "active" : ""
          }`}
          onClick={() => setActiveTab("overview")}
        >
          Statistics & Charts
        </button>

        <button
          type="button"
          className={`admin-tab-btn ${activeTab === "users" ? "active" : ""}`}
          onClick={() => openUsersTab("", false)}
        >
          All Users ({formatNumber(users.total)})
        </button>

        <button
          type="button"
          className={`admin-tab-btn ${
            activeTab === "donations" ? "active" : ""
          }`}
          onClick={() => setActiveTab("donations")}
        >
          Donation List
        </button>

        <button
          type="button"
          className={`admin-tab-btn ${
            activeTab === "blood-requests" ? "active" : ""
          }`}
          onClick={() => setActiveTab("blood-requests")}
        >
          Blood Requests ({formatNumber(requests.total)})
        </button>

        <button
          type="button"
          className={`admin-tab-btn ${
            activeTab === "bulletins" ? "active" : ""
          }`}
          onClick={() => setActiveTab("bulletins")}
        >
          Emergency Bulletins ({formatNumber(bulletins.total)})
        </button>
      </nav>

      {activeTab === "overview" && (
        <>
          <BloodGroupChart
            bloodGroups={bloodGroups}
            onSelectBloodGroup={(bg) => openUsersTab(bg, false)}
          />

          <section className="admin-charts-grid">
            <div className="admin-chart-card">
              <div className="admin-chart-heading">
                <div>
                  <h3>Blood Request Status</h3>
                  <p>Distribution of all blood requests</p>
                </div>

                <span className="admin-chart-total">
                  {formatNumber(requestTotal)}
                </span>
              </div>

              <div className="admin-request-chart">
                <div
                  className="admin-request-donut"
                  style={{
                    background: buildConicGradient(
                      requestStatuses,
                      requestTotal
                    ),
                  }}
                >
                  <div className="admin-donut-center">
                    <strong>{formatNumber(requestTotal)}</strong>
                    <span>Requests</span>
                  </div>
                </div>

                <div className="admin-chart-legend">
                  {requestStatuses.map((item) => (
                    <div className="admin-legend-item" key={item.label}>
                      <span
                        className="admin-legend-dot"
                        style={{ background: item.color }}
                      />

                      <span>{item.label}</span>
                      <strong>{formatNumber(item.value)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="admin-chart-card">
              <div className="admin-chart-heading">
                <div>
                  <h3>User Activity</h3>
                  <p>Active and blocked account overview</p>
                </div>

                <span className="admin-chart-total">
                  {formatNumber(userTotal)}
                </span>
              </div>

              <div className="admin-user-chart">
                {userStatuses.map((item) => (
                  <StatusBar
                    key={item.label}
                    label={item.label}
                    value={item.value}
                    total={userTotal}
                    color={item.color}
                  />
                ))}

                <div className="admin-user-summary">
                  <div>
                    <span>Active rate</span>
                    <strong>{getPercentage(users.active, userTotal)}%</strong>
                  </div>

                  <div>
                    <span>Blocked rate</span>
                    <strong>{getPercentage(users.blocked, userTotal)}%</strong>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="admin-bottom-grid">
            <div className="admin-chart-card admin-units-card">
              <div className="admin-chart-heading">
                <div>
                  <h3>Blood Units Overview</h3>
                  <p>Requested versus confirmed blood units</p>
                </div>
              </div>

              <div className="admin-units-progress">
                <div className="admin-units-numbers">
                  <div>
                    <span>Requested</span>
                    <strong>{formatNumber(requestedUnits)}</strong>
                  </div>

                  <div>
                    <span>Confirmed</span>
                    <strong className="admin-confirmed-number">
                      {formatNumber(confirmedUnits)}
                    </strong>
                  </div>
                </div>

                <div className="admin-units-track">
                  <div
                    className="admin-units-fill"
                    style={{
                      width: `${getPercentage(
                        confirmedUnits,
                        requestedUnits
                      )}%`,
                    }}
                  />
                </div>

                <div className="admin-units-footer">
                  <span>
                    {getPercentage(confirmedUnits, requestedUnits)}% fulfilled
                  </span>

                  <span>{formatNumber(remainingUnits)} units remaining</span>
                </div>
              </div>
            </div>

            <div className="admin-chart-card admin-platform-card">
              <div className="admin-chart-heading">
                <div>
                  <h3>Platform Health</h3>
                  <p>Current LifeLink activity</p>
                </div>

                <span className="admin-health-indicator">● Live</span>
              </div>

              <div className="admin-health-list">
                <div>
                  <span className="admin-health-icon">♙</span>
                  <span>Total registered users</span>
                  <strong>{formatNumber(users.total)}</strong>
                </div>

                <div>
                  <span className="admin-health-icon">♥</span>
                  <span>Available donors</span>
                  <strong>{formatNumber(donors.available)}</strong>
                </div>

                <div>
                  <span className="admin-health-icon">✚</span>
                  <span>Active blood requests</span>
                  <strong>{formatNumber(requests.active)}</strong>
                </div>

                <div>
                  <span className="admin-health-icon">⚠</span>
                  <span>Active emergency bulletins</span>
                  <strong>{formatNumber(bulletins.active)}</strong>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {activeTab === "users" && (
        <AdminUsersPanel
          key={`${userFilterPreset.bloodGroup}-${userFilterPreset.availableOnly}`}
          initialBloodGroup={userFilterPreset.bloodGroup}
          initialAvailableOnly={userFilterPreset.availableOnly}
          onDataChanged={() => fetchStats(true)}
        />
      )}

      {activeTab === "donations" && (
        <AdminDonationsPanel onDataChanged={() => fetchStats(true)} />
      )}

      {activeTab === "blood-requests" && (
        <AdminBloodRequestsPanel onDataChanged={() => fetchStats(true)} />
      )}

      {activeTab === "bulletins" && (
        <AdminBulletinsPanel onDataChanged={() => fetchStats(true)} />
      )}
    </div>
  );
}

export default AdminDashboard;
