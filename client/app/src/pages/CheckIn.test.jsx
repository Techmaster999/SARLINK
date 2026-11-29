// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import CheckIn from "./CheckIn";

const volunteer = {
  id: 42,
  name: "SAR. Marcus Greene",
  badgeNumber: "SAR-204",
};

afterEach(cleanup);

describe("DT-182: Check-in arrival submission validation", () => {
  it("rejects a check-in without an arrival time", async () => {
    render(<CheckIn currentVolunteer={volunteer} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(
      await screen.findByText("Tell us when you expect to arrive."),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Arrival time" })).toBeTruthy();
  });
});
