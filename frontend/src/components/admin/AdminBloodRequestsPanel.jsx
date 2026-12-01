import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import StatusBar from "./AdminStatusBar";
import {
  buildConicGradient,
  formatNumber,
  getPercentage,
} from "./adminChartUtils";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function formatDateTime(dateString) {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleString();
}

function AdminBloodRequestsPanel({ onDataChanged }) {
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({
    totalRequests: 0,
    currentPage: 1,
    totalPages: 1,
  });
  const [search, setSearch] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [urgency, setUrgency] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [confirmDeleteRequest, setConfirmDeleteRequest] = useState(null);

  const buildParams = useCallback(() => {
    const params = { page, limit: 10 };
    if (search.trim()) params.search = search.trim();
    if (bloodGroup) params.bloodGroup = bloodGroup;
    if (urgency) params.urgency = urgency;
    if (statusFilter) params.status = statusFilter;
    return params;
  }, [page, search, bloodGroup, urgency, statusFilter]);

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/admin/blood-requests", {
        params: buildParams(),
      });
      setRequests(response.data.requests || []);
      setSummary(response.data.summary || null);
      setPagination(
        response.data.pagination || {
          totalRequests: 0,
          currentPage: 1,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load blood requests."
      );
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    let cancelled = false;

    const loadRequests = async () => {
      try {
        const response = await api.get("/admin/blood-requests", {
          params: buildParams(),
        });
        if (!cancelled) {
          setRequests(response.data.requests || []);
          setSummary(response.data.summary || null);
          setPagination(
            response.data.pagination || {
              totalRequests: 0,
              currentPage: 1,
              totalPages: 1,
            }
          );
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load blood requests."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadRequests();

    return () => {
      cancelled = true;
    };
  }, [buildParams]);

  const handleDeleteRequest = async () => {
    if (!confirmDeleteRequest) return;
    try {
      setActionLoadingId(confirmDeleteRequest._id);
      setError("");
      await api.delete(`/admin/blood-requests/${confirmDeleteRequest._id}`);
      setConfirmDeleteRequest(null);
      await fetchRequests();
      onDataChanged?.();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to delete blood request."
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const requestStatuses = summary
    ? [
        { label: "Active", value: summary.active, color: "#ef4444" },
        { label: "Fulfilled", value: summary.fulfilled, color: "#22c55e" },
        { label: "Cancelled", value: summary.cancelled, color: "#f59e0b" },
        { label: "Expired", value: summary.expired, color: "#64748b" },
      ]
    : [];
  const totalSummaryRequests = requestStatuses.reduce(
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
                <h3>Blood Request Status</h3>
                <p>Distribution across all blood requests</p>
              </div>
              <span className="admin-chart-total">
                {formatNumber(totalSummaryRequests)}
              </span>
            </div>

            <div className="admin-request-chart">
              <div
                className="admin-request-donut"
                style={{
                  background: buildConicGradient(
                    requestStatuses,
                    totalSummaryRequests
                  ),
                }}
              >
                <div className="admin-donut-center">
                  <strong>{formatNumber(totalSummaryRequests)}</strong>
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
                <h3>Urgency & Units</h3>
                <p>
                  {formatNumber(summary.confirmedUnits)} of{" "}
                  {formatNumber(summary.requestedUnits)} units confirmed (
                  {getPercentage(
                    summary.confirmedUnits,
                    summary.requestedUnits
                  )}
                  %)
                </p>
              </div>
            </div>

            <div className="admin-user-chart">
              <StatusBar
                label="Emergency"
                value={summary.emergency}
                total={totalSummaryRequests}
                color="#ef4444"
              />
              <StatusBar
                label="Urgent"
                value={summary.urgent}
                total={totalSummaryRequests}
                color="#f59e0b"
              />
              <StatusBar
                label="Normal"
                value={summary.normal}
                total={totalSummaryRequests}
                color="#3b82f6"
              />
            </div>
          </div>
        </section>
      )}

      <div className="admin-panel-toolbar">
        <div className="admin-panel-title">
          <h3>Blood Requests</h3>
          <p>{pagination.totalRequests} blood requests found</p>
        </div>

        <div className="admin-panel-filters">
          <input
            type="text"
            className="admin-filter-input"
            placeholder="Search hospital, location, or requester..."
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
            value={urgency}
            onChange={(e) => {
              setUrgency(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Urgencies</option>
            <option value="normal">Normal</option>
            <option value="urgent">Urgent</option>
            <option value="emergency">Emergency</option>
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
            <option value="active">Active</option>
            <option value="fulfilled">Fulfilled</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      </div>

      {error && <div className="admin-refresh-error">{error}</div>}

      <div className="admin-table-card">
        {loading ? (
          <div className="admin-table-state">Loading blood requests...</div>
        ) : requests.length === 0 ? (
          <div className="admin-table-state">
            No blood requests match your filters.
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Blood</th>
                  <th>Requester</th>
                  <th>Hospital & Location</th>
                  <th>Units</th>
                  <th>Urgency</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <span className="admin-blood-pill">
                        {item.bloodGroup}
                      </span>
                    </td>
                    <td>
                      <div className="admin-cell-stack">
                        <strong>{item.requester?.name || "Deleted User"}</strong>
                        <span>
                          {item.requester?.phone || item.requester?.email || "—"}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="admin-cell-stack">
                        <strong>{item.hospital}</strong>
                        <span>{item.location}</span>
                      </div>
                    </td>
                    <td>
                      <strong>
                        {item.confirmedUnits || 0} / {item.units}
                      </strong>
                    </td>
                    <td>
                      <span className={`admin-status-pill ${item.urgency}`}>
                        {item.urgency}
                      </span>
                    </td>
                    <td>
                      <span className={`admin-status-pill ${item.status}`}>
                        {item.status}
                      </span>
                    </td>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td>
                      <div className="admin-action-group">
                        <button
                          type="button"
                          className="admin-action-btn danger"
                          disabled={actionLoadingId === item._id}
                          onClick={() => setConfirmDeleteRequest(item)}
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

      {confirmDeleteRequest && (
        <div
          className="admin-modal-overlay"
          onClick={() => setConfirmDeleteRequest(null)}
        >
          <div
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Delete Blood Request</h3>
            <p>
              Are you sure you want to delete the{" "}
              <strong>{confirmDeleteRequest.bloodGroup}</strong> blood request at{" "}
              <strong>{confirmDeleteRequest.hospital}</strong>?
            </p>
            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-modal-cancel"
                onClick={() => setConfirmDeleteRequest(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-modal-confirm"
                disabled={actionLoadingId === confirmDeleteRequest._id}
                onClick={handleDeleteRequest}
              >
                {actionLoadingId === confirmDeleteRequest._id
                  ? "Deleting..."
                  : "Delete Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminBloodRequestsPanel;
