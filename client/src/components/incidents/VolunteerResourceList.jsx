export default function VolunteerResourceList({ details }) {
  const volunteers = Array.isArray(details)
    ? details
    : Array.isArray(details?.volunteers)
      ? details.volunteers
      : [];

  return (
    <div className="volunteer-resource-list">
      <h2>Volunteer Resources</h2>
      {volunteers.length > 0 ? (
        <ul>
          {volunteers.map((volunteer, index) => {
            const resources = Array.isArray(volunteer?.resources)
              ? volunteer.resources
              : [];
            const name = volunteer?.name || 'Unnamed volunteer';
            const key = volunteer?.id ?? `${name}-${index}`;

            return (
              <li key={key}>
                <strong>{name}</strong>
                {resources.length > 0 ? (
                  <ul>
                    {resources.map((resource, resourceIndex) => (
                      <li key={`${key}-resource-${resourceIndex}`}>
                        {resource}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No resources reported.</p>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>No checked-in volunteers for this incident.</p>
      )}
    </div>
  );
}