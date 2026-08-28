import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { BountyCard } from "@/components/BountyCard";
import type { Bounty } from "@/types";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

const BASE_BOUNTY: Bounty = {
  id: 42,
  client: "GABCDEF1234567890ABCDEFGHIJ01234567890ABCDEFGHIJK",
  freelancer: null,
  title: "Build a landing page",
  description: "Create a responsive landing page with Tailwind CSS.",
  rewardAmount: "5000000000",
  token: "GABC...",
  status: "created",
  submissionUri: null,
  deadline: Math.floor(Date.now() / 1000) + 86400,
  createdAt: Math.floor(Date.now() / 1000) - 3600,
};

describe("BountyCard", () => {
  it("renders the bounty title", () => {
    render(<BountyCard bounty={BASE_BOUNTY} />);
    expect(screen.getByText("Build a landing page")).toBeInTheDocument();
  });

  it("renders the status badge", () => {
    render(<BountyCard bounty={BASE_BOUNTY} />);
    expect(screen.getByText("Open")).toBeInTheDocument();
  });

  it("renders the reward amount", () => {
    render(<BountyCard bounty={BASE_BOUNTY} />);
    expect(screen.getByText(/XLM/)).toBeInTheDocument();
  });

  it("renders description text", () => {
    render(<BountyCard bounty={BASE_BOUNTY} />);
    expect(
      screen.getByText("Create a responsive landing page with Tailwind CSS."),
    ).toBeInTheDocument();
  });

  it("links to the bounty detail page", () => {
    render(<BountyCard bounty={BASE_BOUNTY} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/board/42");
  });

  it("renders different status badges", () => {
    const statuses: Array<{ status: Bounty["status"]; label: string }> = [
      { status: "funded", label: "Funded" },
      { status: "submitted", label: "Submitted" },
      { status: "approved", label: "Approved" },
      { status: "disputed", label: "Disputed" },
      { status: "resolved", label: "Resolved" },
      { status: "cancelled", label: "Cancelled" },
    ];

    for (const { status, label } of statuses) {
      const { unmount } = render(
        <BountyCard bounty={{ ...BASE_BOUNTY, status }} />,
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      unmount();
    }
  });

  it("truncates the client address", () => {
    const { container } = render(<BountyCard bounty={BASE_BOUNTY} />);
    const text = container.textContent ?? "";
    // Full 49-char address should NOT appear — it should be truncated
    expect(text).not.toContain(BASE_BOUNTY.client);
    // But the start of the address should be visible
    expect(text).toContain("GABC");
  });
});
