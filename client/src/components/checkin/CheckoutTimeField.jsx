import { useFormContext } from "react-hook-form";
import { validateCheckoutTime } from "../../hooks/useCheckInForm";

export default function CheckoutTimeField() {
  const { clearErrors, formState: { errors }, setValue, watch, register } = useFormContext();
  const hasHardCheckoutTime = watch("hasHardCheckoutTime", null);
  const checkoutTime = watch("checkoutTime", "");
  const arrivalTime = watch("arrivalTime", "");

  const handleCheckoutTimeChange = (checkoutTime) => {
    setValue("checkoutTime", checkoutTime, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const handleHardCheckoutChange = (hasHardTime) => {
    clearErrors("hasHardCheckoutTime");
    setValue("hasHardCheckoutTime", hasHardTime, {
      shouldDirty: true,
      shouldValidate: true,
    });
    if (!hasHardTime) {
      handleCheckoutTimeChange(null);
    }
  };

  return (
    <fieldset
      className="checkin-checkout-field"
      aria-describedby={errors.hasHardCheckoutTime ? "checkout-answer-error" : undefined}
      aria-invalid={Boolean(errors.hasHardCheckoutTime)}
    >
      <legend className="checkin-question">
        Do you have a hard check-out time?
      </legend>
      <p className="checkin-checkout-note">
        A time you must leave by, no matter how the search is going.
      </p>
      <div className="checkin-presets">
        {[{ value: true, label: "Yes" }, { value: false, label: "No" }].map(
          ({ value, label }) => (
            <button
              key={label}
              className={`checkin-chip ${hasHardCheckoutTime === value ? "is-selected" : ""}`}
              type="button"
              aria-pressed={hasHardCheckoutTime === value}
              onClick={() => handleHardCheckoutChange(value)}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {errors.hasHardCheckoutTime && (
        <p id="checkout-answer-error" className="checkin-checkout-error" role="alert">
          {errors.hasHardCheckoutTime.message}
        </p>
      )}
      {hasHardCheckoutTime && (
        <div className="checkin-time-field">
          <label htmlFor="checkoutTime">
            Check-out time (24-hour, e.g. 1800)
          </label>
          <input
            id="checkoutTime"
            className="checkin-checkout-input"
            type="time"
            step={300}
            value={checkoutTime ?? ""}
            aria-label="Check-out time"
            {...register("checkoutTime", {
              validate: (value) => validateCheckoutTime(value, arrivalTime),
            })}
            onChange={(event) => handleCheckoutTimeChange(event.target.value)}
          />
        </div>
      )}
    </fieldset>
  );
}
