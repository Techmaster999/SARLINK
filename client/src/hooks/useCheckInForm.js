/* use check in form hook for DT-173, DT-174, DT-175, and DT-176 */

import { useForm } from "react-hook-form";

export function validateArrivalTime(arrivalTime) {
  if (arrivalTime === "custom") return "Pick an arrival time.";
  if (!arrivalTime) return "Tell us when you expect to arrive.";
  return true;
}

export function useCheckInForm(volunteer = null) {
  return useForm({
    defaultValues: {
      volunteerName: volunteer?.name ?? "",
      sarBadgeNumber: volunteer?.badgeNumber ?? volunteer?.sarBadgeNumber ?? "",
      arrivalTime: "", // DT-173: default value for arrival time field
      hasHardCheckoutTime: null,
      checkoutTime: "",
      team: "",
      equipment: [],
      equipmentOther: "",
      hasVehicle: null,
      vehicleType: "",
      vehicleDescription: "",
      hasDog: null,
      dogNames: "",
      dogDisciplines: [],
    },
    mode: "onChange",
  });
}
