import axios from 'axios';

const API_BASE_URL = '/api/checkin';

export async function getVolunteerResourcesForIncident(incidentId) {
  if (incidentId == null || String(incidentId).trim() === '') {
    throw new Error('An incident ID is required to retrieve volunteer resources.');
  }

  const response = await axios.get(
    `${API_BASE_URL}/${encodeURIComponent(String(incidentId))}`,
  );
  return response.data;
}

export const getCheckInData = getVolunteerResourcesForIncident;