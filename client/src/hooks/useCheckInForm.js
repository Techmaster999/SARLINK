import { useForm } from "react-hook-form";

export function validateArrivalTime(arrivalTime) {
  if (arrivalTime === "custom") return "Pick an arrival time.";
  if (!arrivalTime) return "Tell us when you expect to arrive.";
  return true;
}

export function validateCheckoutTime(checkoutTime, arrivalTime) {
  if (!checkoutTime) return true;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(checkoutTime)) {
    return "Enter a valid check-out time.";
  }
  if (arrivalTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(arrivalTime)
    && checkoutTime < arrivalTime) {
    return "Check-out time must not be earlier than arrival time.";
  }
  return true;
}

export function useCheckInForm() {
  return useForm({
    defaultValues: {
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