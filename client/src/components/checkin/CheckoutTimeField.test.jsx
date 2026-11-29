// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { afterEach, describe, expect, it, vi } from "vitest";
import CheckoutTimeField from "./CheckoutTimeField";
import { validateCheckoutTime } from "../../hooks/useCheckInForm";

afterEach(cleanup);

function FormHarness({ onSubmit }) {
  const methods = useForm({
    defaultValues: {
      hasHardCheckoutTime: null,
      checkoutTime: "",
    },
  });

  return (
    <FormProvider {...methods}>
      <form aria-label="Checkout" onSubmit={methods.handleSubmit(onSubmit)}>
        <CheckoutTimeField />
        <button type="submit">Submit</button>
      </form>
    </FormProvider>
  );
}

describe("CheckoutTimeField", () => {
  it("accepts a blank optional checkout time", () => {
    expect(validateCheckoutTime("")).toBe(true);
  });

  it("rejects an invalid checkout time", async () => {
    expect(validateCheckoutTime("25:99")).toBe("Enter a valid check-out time.");
  });

  it("rejects a checkout earlier than arrival", () => {
    expect(validateCheckoutTime("13:00", "14:30"))
      .toBe("Check-out time must not be earlier than arrival time.");
  });

  it("accepts a valid checkout time", async () => {
    const onSubmit = vi.fn();
    render(<FormHarness onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    fireEvent.change(screen.getByLabelText(/Check-out time/), {
      target: { value: "18:30" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Checkout" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        { hasHardCheckoutTime: true, checkoutTime: "18:30" },
        expect.anything(),
      );
    });
  });
});
