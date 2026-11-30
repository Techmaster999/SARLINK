// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import VolunteerResourceList from "./VolunteerResourceList";

afterEach(cleanup);

describe("VolunteerResourceList", () => {
  it("shows each reported resource as a chip", () => {
    render(<VolunteerResourceList resources={["radio", "four_wheel_drive"]} />);

    expect(screen.getByText("Resources")).toBeTruthy();
    expect(screen.getByText("Radio")).toBeTruthy();
    expect(screen.getByText("4×4 truck / SUV")).toBeTruthy();
  });

  it("shows an empty state when no resources were reported", () => {
    render(<VolunteerResourceList resources={[]} />);

    expect(screen.getByText("No resources reported")).toBeTruthy();
  });

});
