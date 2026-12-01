import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import StatusBar from "./AdminStatusBar";
import { formatNumber, getPercentage } from "./adminChartUtils";

function formatDateTime(dateString) {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleString();
}

function AdminBulletinsPanel({ onDataChanged }) {
  const [bulletins, setBulletins] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({
    totalBulletins: 0,
    currentPage: 1,
    totalPages: 1,
  });
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null);

  const buildParams = useCallback(() => {
    const params = { page, limit: 10 };
    if (statusFilter) params.status = statusFilter;
    return params;
  }, [page, statusFilter]);

  const fetchBulletins = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/admin/bulletins", {
        params: buildParams(),
      });
      setBulletins(response.data.bulletins || []);
      setSummary(response.data.summary || null);
      setPagination(
        response.data.pagination || {
          totalBulletins: 0,
          currentPage: 1,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load emergency bulletins."
      );
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    let cancelled = false;

    const loadBulletins = async () => {
      try {
        const response = await api.get("/admin/bulletins", {
          params: buildParams(),
        });
        if (!cancelled) {
          setBulletins(response.data.bulletins || []);
          setSummary(response.data.summary || null);
          setPagination(
            response.data.pagination || {
              totalBulletins: 0,
              currentPage: 1,
              totalPages: 1,
            }
          );
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load emergency bulletins."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadBulletins();

    return () => {
      cancelled = true;
    };
  }, [buildParams]);

  const handleCloseBulletin = async (bulletinId) => {
    try {
      setActionLoadingId(bulletinId);
      setError("");
      await api.patch(`/emergency-bulletins/${bulletinId}/close`);
      await fetchBulletins();
      onDataChanged?.();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to close emergency bulletin."
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteBulletin = async () => {
    if (!confirmDeleteItem) return;
    try {
      setActionLoadingId(confirmDeleteItem._id);
      setError("");
      await api.delete(`/admin/bulletins/${confirmDeleteItem._id}`);
      setConfirmDeleteItem(null);
      await fetchBulletins();
      onDataChanged?.();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to delete emergency bulletin."
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const totalBulletinsSummary = summary?.total || 0;

  return (
    <div className="admin-panel-section">
      {summary && (
        <section className="admin-charts-grid">
          <div className="admin-chart-card">
            <div className="admin-chart-heading">
              <div>
                <h3>Bulletin Status Overview</h3>
                <p>Active versus closed emergency bulletins</p>
              </div>
              <span className="admin-chart-total">
                {formatNumber(totalBulletinsSummary)}
              </span>
            </div>

            <div className="admin-user-chart">
              <StatusBar
                label="Active Bulletins"
                value={summary.active}
                total={totalBulletinsSummary}
                color="#ef4444"
              />
              <StatusBar
                label="Closed Bulletins"
                value={summary.closed}
                total={totalBulletinsSummary}
                color="#22c55e"
              />
            </div>
          </div>

          <div className="admin-chart-card">
            <div className="admin-chart-heading">
              <div>
                <h3>Emergency Impact</h3>
                <p>Summary of reported emergency bulletins</p>
              </div>
            </div>

            <div className="admin-user-summary">
              <div>
                <span>Active rate</span>
                <strong>
                  {getPercentage(summary.active, totalBulletinsSummary)}%
                </strong>
              </div>
              <div>
                <span>Total injured reported</span>
                <strong>{formatNumber(summary.totalInjured)}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="admin-panel-toolbar">
        <div className="admin-panel-title">
          <h3>Emergency Bulletins</h3>
          <p>{pagination.totalBulletins} bulletins found</p>
        </div>

        <div className="admin-panel-filters">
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
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      {error && <div className="admin-refresh-error">{error}</div>}

      <div className="admin-table-card">
        {loading ? (
          <div className="admin-table-state">Loading emergency bulletins...</div>
        ) : bulletins.length === 0 ? (
          <div className="admin-table-state">No emergency bulletins found.</div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Injured</th>
                  <th>Hospitals</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bulletins.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <div className="admin-cell-stack">
                        <strong>{item.title}</strong>
                        <span>
                          {item.description?.slice(0, 80)}
                          {item.description?.length > 80 ? "..." : ""}
                        </span>
                      </div>
                    </td>
                    <td>{item.injuredCount ?? "—"}</td>
                    <td>{item.hospitals?.length || 0} hospitals</td>
                    <td>
                      <span
                        className={`admin-status-pill ${
                          item.status === "active" ? "emergency" : "expired"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td>
                      <div className="admin-action-group">
                        {item.status === "active" && (
                          <button
                            type="button"
                            className="admin-action-btn warn"
                            disabled={actionLoadingId === item._id}
                            onClick={() => handleCloseBulletin(item._id)}
                          >
                            Close
                          </button>
                        )}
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

      {confirmDeleteItem && (
        <div
          className="admin-modal-overlay"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Delete Emergency Bulletin</h3>
            <p>
              Are you sure you want to delete{" "}
              <strong>{confirmDeleteItem.title}</strong>?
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
                onClick={handleDeleteBulletin}
              >
                {actionLoadingId === confirmDeleteItem._id
                  ? "Deleting..."
                  : "Delete Bulletin"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminBulletinsPanel;
