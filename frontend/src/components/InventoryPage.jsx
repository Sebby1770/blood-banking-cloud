import { useEffect, useState } from 'react';
import { api } from '../api.js';

function lotStatus(lot) {
  if (lot.expired) return { label: 'expired', cls: 'low' };
  if (lot.expiringSoon) return { label: 'expiring soon', cls: 'warn' };
  if (!lot.collectedAt) return { label: 'manual', cls: 'ok' };
  return { label: 'good', cls: 'ok' };
}

export default function InventoryPage() {
  const [rows, setRows] = useState([]);
  const [lots, setLots] = useState([]);
  const [error, setError] = useState(null);
  const [sweeping, setSweeping] = useState(false);

  const load = () =>
    Promise.all([api.inventory.list(), api.inventory.lots()])
      .then(([inv, lotRows]) => {
        setRows(inv);
        setLots(lotRows);
      })
      .catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);

  const adjust = async (bloodGroup, delta) => {
    try {
      await api.inventory.adjust(bloodGroup, delta);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const sweep = async () => {
    try {
      setSweeping(true);
      setError(null);
      await api.inventory.sweep();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSweeping(false);
    }
  };

  const total = rows.reduce((sum, r) => sum + r.units, 0);
  const expiring = rows.reduce((sum, r) => sum + (r.expiringSoon || 0), 0);
  const expired = rows.reduce((sum, r) => sum + (r.expired || 0), 0);

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Inventory</h2>
          <p className="subtitle">
            {total} usable units · {expiring} expiring within 7 days · {expired} expired (excluded from stock)
          </p>
        </div>
        <button className="primary" onClick={sweep} disabled={sweeping}>
          {sweeping ? 'Writing off…' : 'Write off expired'}
        </button>
      </div>
      {error && <div className="card error-text">{error}</div>}
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Blood group</th>
              <th>Units</th>
              <th>Expiring ≤7d</th>
              <th>Expired</th>
              <th>Status</th>
              <th>Threshold</th>
              <th>Adjust</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.bloodGroup}</strong></td>
                <td>{r.units}</td>
                <td>{r.expiringSoon || 0}</td>
                <td>{r.expired || 0}</td>
                <td>
                  <span className={'badge ' + (r.status === 'low' ? 'low' : r.status === 'moderate' ? 'warn' : 'ok')}>
                    {r.status}
                  </span>
                </td>
                <td className="muted">{r.threshold}</td>
                <td>
                  <button className="primary sm" onClick={() => adjust(r.bloodGroup, +1)}>+1</button>
                  <button className="primary sm" onClick={() => adjust(r.bloodGroup, -1)}>−1</button>
                  <button className="ghost sm" onClick={() => adjust(r.bloodGroup, +5)}>+5</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>
          +adjust creates or grows an undated manual lot. −adjust deducts FIFO from the earliest-expiring good lots.
        </p>
      </div>

      <div className="card">
        <h3>Lots (FIFO)</h3>
        <table>
          <thead>
            <tr>
              <th>Group</th>
              <th>Units</th>
              <th>Collected</th>
              <th>Expires</th>
              <th>Source</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {lots.length === 0 && (
              <tr><td colSpan="6" className="muted">No lots recorded.</td></tr>
            )}
            {lots.map((lot) => {
              const status = lotStatus(lot);
              return (
                <tr key={lot.id} className={lot.expired ? 'muted' : ''}>
                  <td><strong>{lot.bloodGroup}</strong></td>
                  <td>{lot.units}</td>
                  <td>{lot.collectedAt ? new Date(lot.collectedAt).toLocaleDateString() : '—'}</td>
                  <td>{lot.expiresAt ? new Date(lot.expiresAt).toLocaleDateString() : '—'}</td>
                  <td>{lot.source}</td>
                  <td><span className={'badge ' + status.cls}>{status.label}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
