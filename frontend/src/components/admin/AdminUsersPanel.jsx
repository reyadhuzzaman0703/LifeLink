import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import StatusBar from "./AdminStatusBar";
import { formatNumber } from "./adminChartUtils";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function formatDate(dateString) {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleDateString();
}

function AdminUsersPanel({
  initialBloodGroup = "",
  initialAvailableOnly = false,
  onDataChanged,
}) {
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({
    totalUsers: 0,
    currentPage: 1,
    totalPages: 1,
  });
  const [search, setSearch] = useState("");
  const [bloodGroup, setBloodGroup] = useState(initialBloodGroup);
  const [statusFilter, setStatusFilter] = useState("");
  const [availableOnly, setAvailableOnly] = useState(initialAvailableOnly);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(null);
  const [confirmMakeAdminUser, setConfirmMakeAdminUser] = useState(null);

  const buildParams = useCallback(() => {
    const params = { page, limit: 10 };
    if (search.trim()) params.search = search.trim();
    if (bloodGroup) params.bloodGroup = bloodGroup;
    if (statusFilter) params.isActive = statusFilter;
    if (availableOnly) {
      params.isAvailable = "true";
      params.isActive = "true";
    }
    return params;
  }, [page, search, bloodGroup, statusFilter, availableOnly]);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/admin/users", {
        params: buildParams(),
      });
      setUsers(response.data.users || []);
      setSummary(response.data.summary || null);
      setPagination(
        response.data.pagination || {
          totalUsers: 0,
          currentPage: 1,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    let cancelled = false;

    const loadUsers = async () => {
      try {
        const response = await api.get("/admin/users", {
          params: buildParams(),
        });
        if (!cancelled) {
          setUsers(response.data.users || []);
          setSummary(response.data.summary || null);
          setPagination(
            response.data.pagination || {
              totalUsers: 0,
              currentPage: 1,
              totalPages: 1,
            }
          );
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || "Failed to load users.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadUsers();

    return () => {
      cancelled = true;
    };
  }, [buildParams]);

  const handleToggleBlock = async (userItem) => {
    try {
      setActionLoadingId(userItem._id);
      setError("");
      await api.patch(`/admin/users/${userItem._id}/status`, {
        isActive: !userItem.isActive,
      });
      await fetchUsers();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update user status.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    try {
      setActionLoadingId(confirmDeleteUser._id);
      setError("");
      await api.delete(`/admin/users/${confirmDeleteUser._id}`);
      setConfirmDeleteUser(null);
      await fetchUsers();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete user.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleMakeAdmin = async () => {
    if (!confirmMakeAdminUser) return;
    try {
      setActionLoadingId(confirmMakeAdminUser._id);
      setError("");
      await api.patch(`/admin/users/${confirmMakeAdminUser._id}/role`, {
        role: "admin",
      });
      setConfirmMakeAdminUser(null);
      await fetchUsers();
      onDataChanged?.();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to promote user to admin."
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const totalUsersSummary = summary?.total || 0;
  const bgList = summary?.bloodGroups || [];
  const maxBgCount = Math.max(1, ...bgList.map((b) => Number(b.total || 0)));

  return (
    <div className="admin-panel-section">
      {summary && (
        <section className="admin-charts-grid">
          <div className="admin-chart-card">
            <div className="admin-chart-heading">
              <div>
                <h3>User Status & Availability</h3>
                <p>Account status and donor readiness</p>
              </div>
              <span className="admin-chart-total">
                {formatNumber(totalUsersSummary)}
              </span>
            </div>

            <div className="admin-user-chart">
              <StatusBar
                label="Active Users"
                value={summary.active}
                total={totalUsersSummary}
                color="#22c55e"
              />
              <StatusBar
                label="Blocked Users"
                value={summary.blocked}
                total={totalUsersSummary}
                color="#ef4444"
              />
              <StatusBar
                label="Available Donors"
                value={summary.availableDonors}
                total={totalUsersSummary}
                color="#3b82f6"
              />
            </div>
          </div>

          <div className="admin-chart-card">
            <div className="admin-chart-heading">
              <div>
                <h3>Users by Blood Group</h3>
                <p>Click a blood group to filter the user list</p>
              </div>
              {bloodGroup && (
                <button
                  type="button"
                  className="admin-action-btn warn"
                  onClick={() => {
                    setBloodGroup("");
                    setPage(1);
                  }}
                >
                  Clear ({bloodGroup})
                </button>
              )}
            </div>

            <div className="admin-bloodgroup-chart admin-bloodgroup-compact">
              {bgList.map((item) => {
                const count = Number(item.total || 0);
                const heightPct =
                  count > 0
                    ? Math.max(10, Math.round((count / maxBgCount) * 100))
                    : 4;
                const isSelected = bloodGroup === item.bloodGroup;

                return (
                  <button
                    type="button"
                    key={item.bloodGroup}
                    className={`admin-bg-bar-col ${
                      isSelected ? "is-selected" : ""
                    }`}
                    onClick={() => {
                      setBloodGroup(isSelected ? "" : item.bloodGroup);
                      setPage(1);
                    }}
                    title={`${item.bloodGroup}: ${count} users (${item.available} available)`}
                  >
                    <span className="admin-bg-count">{formatNumber(count)}</span>
                    <div className="admin-bg-track admin-bg-track-sm">
                      <div
                        className="admin-bg-fill"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="admin-bg-label">{item.bloodGroup}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <div className="admin-panel-toolbar">
        <div className="admin-panel-title">
          <h3>Registered Users</h3>
          <p>
            {pagination.totalUsers} total{" "}
            {availableOnly ? "available donors" : "users"} found
          </p>
        </div>

        <div className="admin-panel-filters">
          <input
            type="text"
            className="admin-filter-input"
            placeholder="Search name, email, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <select
            className="admin-filter-select"
            value={bloodGroup}
            onChange={(e) => {
              setBloodGroup(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>

          <select
            className="admin-filter-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            disabled={availableOnly}
          >
            <option value="">All Status</option>
            <option value="true">Active</option>
            <option value="false">Blocked</option>
          </select>

          <label className="admin-filter-checkbox">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.checked);
                setPage(1);
              }}
            />
            <span>Available Donors</span>
          </label>
        </div>
      </div>

      {error && <div className="admin-refresh-error">{error}</div>}

      <div className="admin-table-card">
        {loading ? (
          <div className="admin-table-state">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="admin-table-state">
            No users match your current filters.
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Phone</th>
                  <th>Blood Group</th>
                  <th>Location</th>
                  <th>Donations</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <div className="admin-user-cell">
                        <div className="admin-user-avatar-sm">
                          {item.name?.charAt(0)?.toUpperCase() || "U"}
                        </div>
                        <div>
                          <strong>{item.name}</strong>
                          <span>{item.email}</span>
                        </div>
                      </div>
                    </td>
                    <td>{item.phone || "—"}</td>
                    <td>
                      <span className="admin-blood-pill">
                        {item.bloodGroup || "N/A"}
                      </span>
                    </td>
                    <td>{item.location || "—"}</td>
                    <td>
                      <div className="admin-donation-cell">
                        <strong>{item.donationCount || 0}</strong>
                        <span
                          className={`admin-mini-tag ${
                            item.isAvailable ? "available" : "unavailable"
                          }`}
                        >
                          {item.isAvailable ? "Available" : "Unavailable"}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`admin-status-pill ${
                          item.isActive ? "active" : "blocked"
                        }`}
                      >
                        {item.isActive ? "Active" : "Blocked"}
                      </span>
                    </td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>
                      <div className="admin-action-group">
                        <button
                          type="button"
                          className={`admin-action-btn ${
                            item.isActive ? "warn" : "success"
                          }`}
                          disabled={actionLoadingId === item._id}
                          onClick={() => handleToggleBlock(item)}
                        >
                          {actionLoadingId === item._id
                            ? "..."
                            : item.isActive
                              ? "Block"
                              : "Unblock"}
                        </button>

                        <button
                          type="button"
                          className="admin-action-btn success"
                          disabled={actionLoadingId === item._id}
                          onClick={() => setConfirmMakeAdminUser(item)}
                        >
                          Make Admin
                        </button>

                        <button
                          type="button"
                          className="admin-action-btn danger"
                          disabled={actionLoadingId === item._id}
                          onClick={() => setConfirmDeleteUser(item)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="admin-pagination">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span>
              Page {pagination.currentPage} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.totalPages || loading}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
            >
              Next
            </button>
          </div>
        )}
      </div>

      {confirmDeleteUser && (
        <div
          className="admin-modal-overlay"
          onClick={() => setConfirmDeleteUser(null)}
        >
          <div
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Delete User</h3>
            <p>
              Are you sure you want to permanently delete{" "}
              <strong>{confirmDeleteUser.name}</strong> ({confirmDeleteUser.email}
              )? This action cannot be undone.
            </p>
            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-modal-cancel"
                onClick={() => setConfirmDeleteUser(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-modal-confirm"
                disabled={actionLoadingId === confirmDeleteUser._id}
                onClick={handleDeleteUser}
              >
                {actionLoadingId === confirmDeleteUser._id
                  ? "Deleting..."
                  : "Delete User"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmMakeAdminUser && (
        <div
          className="admin-modal-overlay"
          onClick={() => setConfirmMakeAdminUser(null)}
        >
          <div
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Promote to Admin</h3>
            <p>
              Are you sure you want to make{" "}
              <strong>{confirmMakeAdminUser.name}</strong> (
              {confirmMakeAdminUser.email}) an <strong>Admin</strong>? They
              will gain full administrative access.
            </p>
            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-modal-cancel"
                onClick={() => setConfirmMakeAdminUser(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-modal-confirm"
                disabled={actionLoadingId === confirmMakeAdminUser._id}
                onClick={handleMakeAdmin}
              >
                {actionLoadingId === confirmMakeAdminUser._id
                  ? "Promoting..."
                  : "Make Admin"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminUsersPanel;
