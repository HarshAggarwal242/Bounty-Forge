import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBadge } from "@/components/StatusBadge";

describe("StatusBadge", () => {
  it("renders 'created' as 'Open'", () => {
    render(<StatusBadge status="created" />);
    expect(screen.getByText("Open")).toBeInTheDocument();
  });

  it("renders 'funded' as 'Funded'", () => {
    render(<StatusBadge status="funded" />);
    expect(screen.getByText("Funded")).toBeInTheDocument();
  });

  it("renders 'submitted' as 'Submitted'", () => {
    render(<StatusBadge status="submitted" />);
    expect(screen.getByText("Submitted")).toBeInTheDocument();
  });

  it("renders 'approved' as 'Approved'", () => {
    render(<StatusBadge status="approved" />);
    expect(screen.getByText("Approved")).toBeInTheDocument();
  });

  it("renders 'disputed' as 'Disputed'", () => {
    render(<StatusBadge status="disputed" />);
    expect(screen.getByText("Disputed")).toBeInTheDocument();
  });

  it("renders 'resolved' as 'Resolved'", () => {
    render(<StatusBadge status="resolved" />);
    expect(screen.getByText("Resolved")).toBeInTheDocument();
  });

  it("renders 'cancelled' as 'Cancelled'", () => {
    render(<StatusBadge status="cancelled" />);
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
  });

  it("has correct CSS classes for approved status", () => {
    const { container } = render(<StatusBadge status="approved" />);
    const span = container.querySelector("span");
    expect(span?.className).toContain("bg-emerald-100");
  });

  it("has correct CSS classes for disputed status", () => {
    const { container } = render(<StatusBadge status="disputed" />);
    const span = container.querySelector("span");
    expect(span?.className).toContain("bg-red-100");
  });
});
