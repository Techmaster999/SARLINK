/* DT-178 & DT-193: VolunteerCheckIn model wrapper for check-in records and resource associations */
import {
  findActiveCheckInByVolunteerId,
  findCheckInById,
  insertVolunteerCheckIn,
  markCheckInClosed,
  markCheckInSubmitted,
  replaceCheckInResources,
  saveCheckInTeam,
} from "./checkIn.model.js";

export const VolunteerCheckIn = {
  findById: findCheckInById,
  getCheckInById: findCheckInById,
  findActiveByVolunteerId: findActiveCheckInByVolunteerId,
  create: insertVolunteerCheckIn,
  closeById: markCheckInClosed,
  replaceResources: replaceCheckInResources,
  saveTeam: saveCheckInTeam,
  markSubmitted: markCheckInSubmitted,
};

export {
  findActiveCheckInByVolunteerId,
  findCheckInById,
  insertVolunteerCheckIn,
  markCheckInClosed,
  markCheckInSubmitted,
  replaceCheckInResources,
  saveCheckInTeam,
};

export default VolunteerCheckIn;
