import { useState } from "react";
import { InformationCircleIcon } from "@heroicons/react/20/solid";

/**
 * A small ⓘ with a tooltip: how a Home figure is worked out. Same look as the Insights console's dashboard tiles, and it
 * also opens on keyboard focus (Escape closes it), which the hover-only Insights one doesn't. Anchored to the right so the
 * tooltip opens inward and doesn't run past the card edge.
 */
export function InfoTip({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        className="rounded-full text-gray-300 hover:text-gray-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
      >
        <InformationCircleIcon aria-hidden="true" className="h-4 w-4" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute right-0 top-full z-30 mt-1 w-60 rounded-lg border border-gray-200 bg-gray-800 px-3 py-2 text-xs font-normal leading-snug text-white shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
}
