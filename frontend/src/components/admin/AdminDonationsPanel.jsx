import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import StatusBar from "./AdminStatusBar";
import { buildConicGradient, formatNumber } from "./adminChartUtils";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function formatDateTime(dateString) {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleString();
}

function AdminDonationsPanel({ onDataChanged }) {
  const [donations, setDonations] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({
    totalDonations: 0,
    currentPage: 1,
    totalPages: 1,
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null);

  const buildParams = useCallback(() => {
    const params = { page, limit: 10 };
    if (search.trim()) params.search = search.trim();
    if (statusFilter) params.status = statusFilter;
    if (bloodGroup) params.bloodGroup = bloodGroup;
    return params;
  }, [page, search, statusFilter, bloodGroup]);

  const fetchDonations = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/admin/donations", {
        params: buildParams(),
      });
      setDonations(response.data.donations || []);
      setSummary(response.data.summary || null);
      setPagination(
        response.data.pagination || {
          totalDonations: 0,
          currentPage: 1,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load donation list.");
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    let cancelled = false;

    const loadDonations = async () => {
      try {
        const response = await api.get("/admin/donations", {
          params: buildParams(),
        });
        if (!cancelled) {
          setDonations(response.data.donations || []);
          setSummary(response.data.summary || null);
          setPagination(
            response.data.pagination || {
              totalDonations: 0,
              currentPage: 1,
              totalPages: 1,
            }
          );
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load donation list."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadDonations();

    return () => {
      cancelled = true;
    };
  }, [buildParams]);

  const handleDeleteDonation = async () => {
    if (!confirmDeleteItem) return;
    try {
      setActionLoadingId(confirmDeleteItem._id);
      setError("");
      await api.delete(`/admin/donations/${confirmDeleteItem._id}`);
      setConfirmDeleteItem(null);
      await fetchDonations();
      onDataChanged?.();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to delete donation record."
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const donationStatuses = summary
    ? [
        { label: "Confirmed", value: summary.confirmed, color: "#22c55e" },
        { label: "Pending", value: summary.pending, color: "#f59e0b" },
        { label: "Declined", value: summary.declined, color: "#ef4444" },
        { label: "Expired", value: summary.expired, color: "#64748b" },
      ]
    : [];
  const totalSummaryDonations = donationStatuses.reduce(
    (sum, item) => sum + Number(item.value || 0),
    0
  );

  return (
    <div className="admin-panel-section">
      {summary && (
        <section className="admin-charts-grid">
          <div className="admin-chart-card">
            <div className="admin-chart-heading">
              <div>
                <h3>Donation Status</h3>
                <p>Breakdown of all donation confirmations</p>
              </div>
              <span className="admin-chart-total">
                {formatNumber(totalSummaryDonations)}
              </span>
            </div>

            <div className="admin-request-chart">
              <div
                className="admin-request-donut"
                style={{
                  background: buildConicGradient(
                    donationStatuses,
                    totalSummaryDonations
                  ),
                }}
              >
                <div className="admin-donut-center">
                  <strong>{formatNumber(totalSummaryDonations)}</strong>
                  <span>Donations</span>
                </div>
              </div>

              <div className="admin-chart-legend">
                {donationStatuses.map((item) => (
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
                <h3>Donation Outcomes</h3>
                <p>Confirmed versus pending and closed records</p>
              </div>
            </div>

            <div className="admin-user-chart">
              {donationStatuses.map((item) => (
                <StatusBar
                  key={item.label}
                  label={item.label}
                  value={item.value}
                  total={totalSummaryDonations}
                  color={item.color}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="admin-panel-toolbar">
        <div className="admin-panel-title">
          <h3>Donation List</h3>
          <p>{pagination.totalDonations} donation records found</p>
        </div>

        <div className="admin-panel-filters">
          <input
            type="text"
            className="admin-filter-input"
            placeholder="Search donor, requester, or hospital..."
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
          >
            <option value="">All Status</option>
            <option value="confirmed">Confirmed</option>
            <option value="pending">Pending</option>
            <option value="declined">Declined</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      </div>

      {error && <div className="admin-refresh-error">{error}</div>}

      <div className="admin-table-card">
        {loading ? (
          <div className="admin-table-state">Loading donations...</div>
        ) : donations.length === 0 ? (
          <div className="admin-table-state">
            No donation records match your filters.
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Requester</th>
                  <th>Blood Group</th>
                  <th>Hospital & Location</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((item) => {
                  const group =
                    item.bloodRequest?.bloodGroup ||
                    item.donor?.bloodGroup ||
                    "N/A";

                  return (
                    <tr key={item._id}>
                      <td>
                        <div className="admin-user-cell">
                          <div className="admin-user-avatar-sm">
                            {item.donor?.name?.charAt(0)?.toUpperCase() || "D"}
                          </div>
                          <div>
                            <strong>{item.donor?.name || "Deleted User"}</strong>
                            <span>{item.donor?.email || item.donor?.phone || "—"}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="admin-cell-stack">
                          <strong>{item.requester?.name || "Deleted User"}</strong>
                          <span>{item.requester?.email || "—"}</span>
                        </div>
                      </td>
                      <td>
                        <span className="admin-blood-pill">{group}</span>
                      </td>
                      <td>
                        <div className="admin-cell-stack">
                          <strong>{item.bloodRequest?.hospital || "—"}</strong>
                          <span>{item.bloodRequest?.location || "—"}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`admin-status-pill ${item.status}`}>
                          {item.status}
                        </span>
                      </td>
                      <td>
                        {formatDateTime(item.confirmedAt || item.createdAt)}
                      </td>
                      <td>
                        <div className="admin-action-group">
                          <button
                            type="button"
                            className="admin-action-btn danger"
                            disabled={actionLoadingId === item._id}
                            onClick={() => setConfirmDeleteItem(item)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {confirmDeleteItem && (
        <div
          className="admin-modal-overlay"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Delete Donation Record</h3>
            <p>
              Are you sure you want to delete this donation record between{" "}
              <strong>{confirmDeleteItem.donor?.name || "Donor"}</strong> and{" "}
              <strong>{confirmDeleteItem.requester?.name || "Requester"}</strong>?
            </p>
            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-modal-cancel"
                onClick={() => setConfirmDeleteItem(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-modal-confirm"
                disabled={actionLoadingId === confirmDeleteItem._id}
                onClick={handleDeleteDonation}
              >
                {actionLoadingId === confirmDeleteItem._id
                  ? "Deleting..."
                  : "Delete Record"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDonationsPanel;
