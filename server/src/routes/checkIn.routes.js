import { Router } from 'express';
import {
  assignCheckInTeam,
  closeCheckIn,
  createCheckIn,
  getCheckIn,
  saveCheckInResources,
  submitCheckIn,
} from '../controllers/checkInController.js';
import { requireIst } from '../middleware/requireIst.js';
import { validateCheckInTeam } from '../middleware/validateCheckInTeam.js';
import { validateCheckInResources } from '../middleware/validateCheckInResources.js';

const router = Router();

// Retrieve a check-in record by ID (includes volunteerId, incidentId, and associated resources).
router.get('/:checkInId', getCheckIn);

// Create a check-in record with the logged-in volunteer's automatically attached name and SAR badge number
// (and reject with 409 if the volunteer already has an active check-in).
router.post('/', createCheckIn);

// Close an active check-in so the volunteer can check into a new incident.
router.post('/:checkInId/close', closeCheckIn);

// Save the volunteer's selected resources (replaces any saved before). Body: { "resources": ["vehicle", "radio"] }
router.put('/:checkInId/resources', validateCheckInResources, saveCheckInResources);

// Save the selected team on this check-in. Body: { "teamId": 3 }
router.put('/:checkInId/team', requireIst, validateCheckInTeam, assignCheckInTeam);

// Volunteer submits their check-in; it is read-only afterwards.
// TODO (auth ticket): only the volunteer who owns this check-in should be able to call this.
router.post('/:checkInId/submit', submitCheckIn);

export default router;
