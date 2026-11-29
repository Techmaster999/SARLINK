const RESOURCE_LABELS = {
  vehicle: "Vehicle",
  four_wheel_drive: "4×4 truck / SUV",
  atv: "ATV / UTV",
  boat: "Boat",
  drone: "Drone",
  k9: "K9",
  radio: "Radio",
  gps: "GPS unit",
  first_aid_kit: "Medical kit",
  medical_training: "Medical training",
  rope_rescue_gear: "Rope / technical gear",
  night_vision: "Night vision",
};

function resourceLabel(resource) {
  const value = String(resource ?? "");
  return RESOURCE_LABELS[value] ?? value.replace(/[_-]+/g, " ");
}

export default function VolunteerResourceList({ resources = [] }) {
  return (
    <div className="sar-volunteer-resources" aria-label="Resources">
      <span className="sar-volunteer-resources__label">Resources</span>
      {Array.isArray(resources) && resources.length > 0 ? (
        <div className="sar-volunteer-resources__items">
          {resources.map((resource) => (
            <span className="sar-volunteer-resources__chip" key={resource}>
              {resourceLabel(resource)}
            </span>
          ))}
        </div>
      ) : (
        <span className="sar-volunteer-resources__empty">No resources reported</span>
      )}
    </div>
  );
}
