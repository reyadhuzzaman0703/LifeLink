import { formatNumber, getPercentage } from "./adminChartUtils";

function AdminStatusBar({ label, value, total, color }) {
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

export default AdminStatusBar;
