import { statusLabel } from '../config/statuses';

// Colour-coded pill for lifecycle and payment statuses. Colours live in App.css
// under `.status-<value>` so every page shows the same status the same way.
function StatusBadge({ status, className = '' }) {
  if (!status) return null;
  return <span className={`status-badge status-${status} ${className}`.trim()}>{statusLabel(status)}</span>;
}

export default StatusBadge;
