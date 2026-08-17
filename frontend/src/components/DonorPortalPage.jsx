import { useEffect, useState } from 'react';
import { api } from '../api.js';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function DonorPortalPage({ onToast }) {
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', bloodGroup: 'O+', city: '' });
  const [campaigns, setCampaigns] = useState([]);
  const [slotsByCampaign, setSlotsByCampaign] = useState({});
  const [booking, setBooking] = useState({ campaignId: '', slot: '', name: '', email: '' });
  const [lastBooking, setLastBooking] = useState(null);

  useEffect(() => {
    api.campaigns.list({ status: 'active' })
      .then(async (list) => {
        setCampaigns(list);
        const entries = await Promise.all(
          list.map(async (c) => [c.id, await api.campaigns.appointments(c.id)]),
        );
        const map = {};
        entries.forEach(([id, payload]) => { map[id] = payload.slots || []; });
        setSlotsByCampaign(map);
        if (list[0]) {
          setBooking((b) => ({
            ...b,
            campaignId: String(list[0].id),
            slot: (map[list[0].id] && map[list[0].id][0] ? map[list[0].id][0].at : ''),
          }));
        }
      })
      .catch(() => {});
  }, [submitted]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.donors.create(form);
      setSubmitted(true);
      onToast?.('Registration successful — thank you for donating!', 'success');
    } catch (err) {
      onToast?.(err.message, 'error');
    }
  };

  const book = async (e) => {
    e.preventDefault();
    try {
      const appointment = await api.campaigns.bookAppointment(booking.campaignId, {
        name: booking.name,
        email: booking.email,
        slot: booking.slot,
      });
      onToast?.('Appointment booked', 'success');
      setLastBooking({ ...appointment, campaignId: booking.campaignId });
      setBooking((b) => ({ ...b, name: '', email: '' }));
    } catch (err) {
      onToast?.(err.message, 'error');
    }
  };

  const slots = slotsByCampaign[Number(booking.campaignId)] || [];

  return (
    <div className="portal-hero">
      {!submitted ? (
        <>
          <div className="portal-intro">
            <h2>Become a donor</h2>
            <p>Register to help save lives. One donation can help up to three people.</p>
          </div>
          <div className="card portal-card">
            <form onSubmit={submit}>
              <div className="portal-form">
                <label>Full name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
                <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
                <label>Phone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required /></label>
                <label>Blood group
                  <select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
                    {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
                  </select>
                </label>
                <label>City<input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required /></label>
              </div>
              <button className="primary portal-submit" type="submit">Register as donor</button>
            </form>
          </div>
        </>
      ) : (
        <div className="card portal-card">
          <h2>Thank you, {form.name}!</h2>
          <p>You're registered as a <strong>{form.bloodGroup}</strong> donor in <strong>{form.city}</strong>.</p>
          <p className="muted">Our team will contact you at {form.phone} when your blood type is needed.</p>
          <button className="primary" onClick={() => { setSubmitted(false); setForm({ name: '', email: '', phone: '', bloodGroup: 'O+', city: '' }); }}>
            Register another donor
          </button>
        </div>
      )}

      <div className="card portal-card">
        <h3>Book a blood-drive slot</h3>
        {campaigns.length === 0 ? (
          <p className="muted">No active blood drives right now. Check back soon.</p>
        ) : (
          <form onSubmit={book}>
            <div className="portal-form">
              <label>Drive
                <select
                  value={booking.campaignId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const nextSlots = slotsByCampaign[Number(id)] || [];
                    setBooking({ ...booking, campaignId: id, slot: nextSlots[0] ? nextSlots[0].at : '' });
                  }}
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} — {c.city}</option>
                  ))}
                </select>
              </label>
              <label>Evening slot
                <select value={booking.slot} onChange={(e) => setBooking({ ...booking, slot: e.target.value })} required>
                  {slots.map((s) => (
                    <option key={s.at} value={s.at}>
                      {new Date(s.at).toLocaleString()} ({s.booked} booked)
                    </option>
                  ))}
                </select>
              </label>
              <label>Your name<input value={booking.name} onChange={(e) => setBooking({ ...booking, name: e.target.value })} required /></label>
              <label>Email<input type="email" value={booking.email} onChange={(e) => setBooking({ ...booking, email: e.target.value })} required /></label>
            </div>
            <button className="primary portal-submit" type="submit">Book appointment</button>
          </form>
        )}
        {lastBooking && (
          <p style={{ marginTop: 16, marginBottom: 0 }}>
            Booked for {new Date(lastBooking.slot).toLocaleString()}.{' '}
            <a
              className="export-link"
              href={api.campaigns.appointmentIcsUrl(lastBooking.campaignId, lastBooking.id)}
            >
              Add to calendar
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
