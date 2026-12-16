"use client";

import { X } from "lucide-react";

type WorkspaceMenuHeaderProps = {
  label?: string;
  onClose: () => void;
};

export default function WorkspaceMenuHeader({
  label = "KEJETIA WORKSPACE",
  onClose,
}: WorkspaceMenuHeaderProps) {
  return (
    <div className="workspace-menu-heading">
      <span className="section-kicker">{label}</span>
      <button
        type="button"
        className="icon-button workspace-menu-close"
        aria-label="Close workspace menu"
        onClick={onClose}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
