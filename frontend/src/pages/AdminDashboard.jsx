
import { useEffect, useState } from "react";
import api from "../services/api";
import "./AdminDashboard.css";

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function getPercentage(value, total) {
  if (!total) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

function StatCard({ title, value, subtitle, icon, accent }) {
  return (
    <div className={`admin-stat-card ${accent || ""}`}>
      <div className="admin-stat-card-top">
        <span className="admin-stat-icon">{icon}</span>
        <span className="admin-stat-label">{title}</span>
      </div>

      <h3>{formatNumber(value)}</h3>
      <p>{subtitle}</p>
    </div>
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

function AdminDashboard({ user }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = async (isRefresh = false) => {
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
  };

  useEffect(() => {
    fetchStats();
  }, []);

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
          <button onClick={() => fetchStats()}>
            Try Again
          </button>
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

  const requestChartColors = requestStatuses
    .map((item) => `${item.color} ${getPercentage(item.value, requestTotal)}%`)
    .join(", ");

  return (
    <div className="admin-dashboard">
      <section className="admin-dashboard-welcome">
        <div className="admin-welcome-content">
          <span className="admin-welcome-label">
            LIFELINK ADMINISTRATION
          </span>

          <h2>
            Welcome back, <span>{user?.name || "Administrator"}</span>
          </h2>

          <p>
            Monitor platform activity, manage blood donation operations,
            and keep the LifeLink community connected.
          </p>
        </div>

        <div className="admin-welcome-symbol">♥</div>
      </section>

      <div className="admin-dashboard-heading">
        <div>
          <h2>Platform Overview</h2>
          <p>Live statistics from your LifeLink platform</p>
        </div>

        <button
          className="admin-refresh-button"
          onClick={() => fetchStats(true)}
          disabled={refreshing}
        >
          <span className={refreshing ? "admin-refresh-spinning" : ""}>
            ↻
          </span>
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="admin-refresh-error">
          {error}
        </div>
      )}

      <section className="admin-stats-grid">
        <StatCard
          title="Total Users"
          value={users.total}
          subtitle={`${formatNumber(users.active)} active users`}
          icon="♙"
          accent="admin-card-red"
        />

        <StatCard
          title="Available Donors"
          value={donors.available}
          subtitle={`${formatNumber(donors.total)} registered donors`}
          icon="♥"
          accent="admin-card-green"
        />

        <StatCard
          title="Blood Requests"
          value={requests.total}
          subtitle={`${formatNumber(requests.active)} currently active`}
          icon="✚"
          accent="admin-card-orange"
        />

        <StatCard
          title="Successful Donations"
          value={donations.total}
          subtitle="Recorded donor contributions"
          icon="♡"
          accent="admin-card-purple"
        />

        <StatCard
          title="Blood Units Confirmed"
          value={units.confirmed}
          subtitle={`${formatNumber(units.remaining)} units still needed`}
          icon="◉"
          accent="admin-card-blue"
        />

        <StatCard
          title="Active Emergencies"
          value={bulletins.active}
          subtitle={`${formatNumber(bulletins.total)} total bulletins`}
          icon="⚠"
          accent="admin-card-red"
        />
      </section>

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
                background: requestTotal
                  ? `conic-gradient(${requestChartColors})`
                  : "#303030",
              }}
            >
              <div className="admin-donut-center">
                <strong>{formatNumber(requestTotal)}</strong>
                <span>Requests</span>
              </div>
            </div>

            <div className="admin-chart-legend">
              {requestStatuses.map((item) => (
                <div
                  className="admin-legend-item"
                  key={item.label}
                >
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
                <strong>
                  {getPercentage(users.active, userTotal)}%
                </strong>
              </div>

              <div>
                <span>Blocked rate</span>
                <strong>
                  {getPercentage(users.blocked, userTotal)}%
                </strong>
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

              <span>
                {formatNumber(remainingUnits)} units remaining
              </span>
            </div>
          </div>
        </div>

        <div className="admin-chart-card admin-platform-card">
          <div className="admin-chart-heading">
            <div>
              <h3>Platform Health</h3>
              <p>Current LifeLink activity</p>
            </div>

            <span className="admin-health-indicator">
              ● Live
            </span>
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
    </div>
  );
}

export default AdminDashboard;
