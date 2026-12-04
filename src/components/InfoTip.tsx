import { useState } from "react";
import { InformationCircleIcon } from "@heroicons/react/20/solid";

/**
 * A small ⓘ with a tooltip: how a Home figure is worked out. Same look as the Insights console's dashboard tiles, and it
 * also opens on keyboard focus (Escape closes it), which the hover-only Insights one doesn't. It sits right beside the title
 * it explains. `align` says which way the tooltip opens from the icon: "left" (the default) starts at the icon and runs right,
 * "right" ends at the icon and runs left, for an icon near the right edge of the page.
 */
export function InfoTip({ text, label, align = "left" }: { text: string; label: string; align?: "left" | "right" }) {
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
          className={`absolute ${align === "right" ? "right-0" : "left-0"} top-full z-30 mt-1 w-56 rounded-lg border border-gray-200 bg-gray-800 px-3 py-2 text-xs font-normal leading-snug text-white shadow-lg`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
