/* DT-194 Incident Details Page
Display each volunteer's available resources */

import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import VolunteerResourceList from '../../../src/components/incidents/VolunteerResourceList';
import { getVolunteerResourcesForIncident } from '../../../src/services/checkInService';

export default function IncidentDetailsPage() {
  const { incidentId } = useParams();
  const [volunteerResources, setVolunteerResources] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;

    const fetchVolunteerResources = async () => {
      setLoading(true);
      setError(null);

      try {
        const resources = await getVolunteerResourcesForIncident(incidentId);
        if (active) setVolunteerResources(resources);
      } catch (err) {
        if (active) {
          setError(err.message || 'Failed to fetch volunteer resources.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchVolunteerResources();

    return () => {
      active = false;
    };
  }, [incidentId]);

  if (loading) {
    return <div role="status">Loading volunteer resources...</div>;
  }

  if (error) {
    return <div role="alert">Error: {error}</div>;
  }

  return (
    <div>
      <h1>Volunteer Resources for Incident {incidentId}</h1>
      <VolunteerResourceList details={volunteerResources} />
    </div>
  );
}