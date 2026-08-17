import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function ReportsPage() {
  const [cities, setCities] = useState([]);
  const [groups, setGroups] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [fulfillment, setFulfillment] = useState(null);
  const [stock, setStock] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([
      api.analytics.cities(),
      api.analytics.donorsByGroup(),
      api.analytics.forecast(),
      api.analytics.fulfillment(),
      api.analytics.daysOfStock(),
    ])
      .then(([c, g, f, ful, days]) => {
        setCities(c);
        setGroups(g);
        setForecast(f);
        setFulfillment(ful);
        setStock(days);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="card error-text">{error}</div>;

  const maxCity = Math.max(...cities.map((c) => c.donors), 1);
  const maxGroup = Math.max(...groups.map((g) => g.count), 1);
  const maxDays = Math.max(...stock.map((s) => (s.unlimited ? 0 : s.daysOfStock) || 0), 1);

  return (
    <>
      <h2>Reports & analytics</h2>
      <p className="subtitle">Supply-demand insights and donor distribution</p>

      {forecast && (
        <div className="kpi-grid">
          <div className="kpi">
            <div className="label">Supply trend</div>
            <div className={'value ' + (forecast.trend === 'deficit' ? 'warn' : '')}>{forecast.trend}</div>
          </div>
          <div className="kpi">
            <div className="label">Supply/demand ratio</div>
            <div className="value">{forecast.supplyDemandRatio ?? '—'}</div>
          </div>
          <div className="kpi">
            <div className="label">Total in stock</div>
            <div className="value">{forecast.totalUnits}</div>
          </div>
          {fulfillment && (
            <div className="kpi">
              <div className="label">Fulfillment rate</div>
              <div className="value">{fulfillment.fulfillmentRate}%</div>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h3>Days of stock</h3>
        <p className="muted">Average daily outbound over the last 30 days. Groups with no recent issues use a 0.1 unit/day fallback.</p>
        <table>
          <thead>
            <tr>
              <th>Group</th>
              <th>On hand</th>
              <th>Outbound (30d)</th>
              <th>Avg daily</th>
              <th>Days of stock</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {stock.map((row) => {
              const days = row.unlimited ? Infinity : row.daysOfStock;
              const warn = !row.unlimited && days < 14;
              return (
                <tr key={row.bloodGroup}>
                  <td><strong>{row.bloodGroup}</strong></td>
                  <td>{row.onHand}</td>
                  <td>{row.outboundLast30Days}</td>
                  <td>{row.avgDailyDemand}{row.usedFallback ? ' *' : ''}</td>
                  <td>
                    <span className={'badge ' + (warn ? 'warn' : 'ok')}>
                      {row.unlimited ? '∞' : `${row.daysOfStock} d`}
                    </span>
                  </td>
                  <td>
                    <div className="bar-track" style={{ minWidth: 80 }}>
                      <div
                        className={'bar-fill ' + (warn ? 'low' : 'healthy')}
                        style={{ width: `${row.unlimited ? 100 : Math.min(100, (days / maxDays) * 100)}%` }}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Donors by city</h3>
          <div className="bar-chart">
            {cities.map((c) => (
              <div key={c.city} className="bar-row">
                <span className="bar-label">{c.city}</span>
                <div className="bar-track">
                  <div className="bar-fill healthy" style={{ width: `${(c.donors / maxCity) * 100}%` }} />
                </div>
                <span className="bar-value">{c.donors}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3>Donors by blood group</h3>
          <div className="bar-chart">
            {groups.map((g) => (
              <div key={g.bloodGroup} className="bar-row">
                <span className="bar-label">{g.bloodGroup}</span>
                <div className="bar-track">
                  <div className="bar-fill healthy" style={{ width: `${(g.count / maxGroup) * 100}%` }} />
                </div>
                <span className="bar-value">{g.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {forecast?.lowGroups?.length > 0 && (
        <div className="card alert-card">
          <h3>Groups needing attention</h3>
          <div className="compat-chips">
            {forecast.lowGroups.map((g) => (
              <span key={g} className="compat-chip">{g}</span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
