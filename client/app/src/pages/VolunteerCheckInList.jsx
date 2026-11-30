/* DT-188: checked-in volunteers grouped by team, shown to Incident Commanders.
 * Presentational only — the dashboard fetches the groups (see api/checkIn.js). */
import "./VolunteerCheckInList.css";

export default function VolunteerCheckInList({ groups = [] }) {
  const total = groups.reduce(
    (sum, group) => sum + (Array.isArray(group.volunteers) ? group.volunteers.length : 0),
    0,
  );

  return (
    <section className="sar-checked-in" aria-label="Checked-in Volunteers">
      <header className="sar-checked-in__head">
        <h2 className="sar-checked-in__title">Checked-in Volunteers</h2>
        <span className="sar-checked-in__summary">{total} checked in</span>
      </header>

      {total === 0 ? (
        <p className="sar-checked-in__empty">No checked-in volunteers yet.</p>
      ) : (
        <div className="sar-checked-in__groups">
          {groups.map((group) => (
            <div
              className="sar-checked-in__group"
              key={group.teamId ?? "unassigned"}
              role="group"
              aria-label={group.teamName}
            >
              <h3 className="sar-checked-in__team">{group.teamName}</h3>
              <ul className="sar-checked-in__list">
                {group.volunteers.map((volunteer) => (
                  <li className="sar-checked-in__row" key={volunteer.checkInId}>
                    <span className="sar-checked-in__name">{volunteer.name}</span>
                    {volunteer.badgeNumber ? (
                      <span className="sar-checked-in__badge">{volunteer.badgeNumber}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
