/* DT-175: Automatically attach the volunteer's name and SAR badge number */
// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CheckIn from "../../../app/src/pages/CheckIn";
import {
  attachVolunteerIdentityToCheckIn,
  getCurrentVolunteerIdentity,
} from "../../services/authService";

describe("DT-175: Volunteer Identity Attachment", () => {
  const authenticatedVolunteer = {
    volunteerId: 42,
    name: "SAR. Marcus Greene",
    badgeNumber: "SAR-204",
  };

  it("extracts the current volunteer's name and SAR badge number via getCurrentVolunteerIdentity()", async () => {
    const identity = await getCurrentVolunteerIdentity({
      session: { user: authenticatedVolunteer },
    });

    expect(identity).toEqual({
      volunteerId: 42,
      name: "SAR. Marcus Greene",
      volunteerName: "SAR. Marcus Greene",
      badgeNumber: "SAR-204",
      sarBadgeNumber: "SAR-204",
    });
  });

  it("automatically includes the volunteer's name and SAR badge number in the check-in submission", async () => {
    const onSubmitCheckIn = vi.fn();
    render(
      <CheckIn
        currentVolunteer={authenticatedVolunteer}
        onSubmitCheckIn={onSubmitCheckIn}
      />
    );

    expect(screen.getByTestId("volunteer-identity-name").textContent).toBe(
      "SAR. Marcus Greene"
    );
    expect(screen.getByTestId("volunteer-identity-badge").textContent).toBe(
      "SAR-204"
    );

    // Step 1: Select arrival time preset (DT-176) and hard check-out choice (DT-174)
    fireEvent.click(screen.getByRole("button", { name: "15 min" }));
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    // Step 1 -> Step 2
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(screen.getByLabelText("K9")).toBeTruthy();
    });

    // Select team on Step 2
    fireEvent.click(screen.getByLabelText("K9"));
    // Step 2 -> Step 3
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Review my details" })
      ).toBeTruthy();
    });

    // Submit on Step 3
    fireEvent.click(screen.getByRole("button", { name: "Review my details" }));

    await waitFor(() => {
      expect(onSubmitCheckIn).toHaveBeenCalledTimes(1);
    });

    const submitted = onSubmitCheckIn.mock.calls[0][0];
    expect(submitted.name).toBe("SAR. Marcus Greene");
    expect(submitted.volunteerName).toBe("SAR. Marcus Greene");
    expect(submitted.badgeNumber).toBe("SAR-204");
    expect(submitted.sarBadgeNumber).toBe("SAR-204");
    expect(submitted.volunteerId).toBe(42);
    expect(submitted.team).toBe("k9");
    expect(submitted.hasHardCheckoutTime).toBe(false);
  });

  it("prevents a volunteer from submitting a check-in for another volunteer", () => {
    expect(() =>
      attachVolunteerIdentityToCheckIn(
        { name: "Another Volunteer", badgeNumber: "SAR-999" },
        authenticatedVolunteer
      )
    ).toThrow("Volunteers cannot submit a check-in for another volunteer.");
  });

  it("prevents an unauthenticated user from submitting a check-in", () => {
    const onSubmitCheckIn = vi.fn();
    render(
      <CheckIn currentVolunteer={null} onSubmitCheckIn={onSubmitCheckIn} />
    );

    expect(screen.getByRole("alert").textContent).toMatch(/not signed in/i);
    expect(() =>
      attachVolunteerIdentityToCheckIn({ team: "k9" }, null)
    ).toThrow(/must be signed in/i);
  });
});
