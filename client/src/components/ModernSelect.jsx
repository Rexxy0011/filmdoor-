import React, { useEffect, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

const ModernSelect = ({
  value,
  onChange,
  options = [],
  placeholder = "Select...",
  fullWidth = false,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  const selected = options.find((opt) => String(opt.value) === String(value));

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`relative ${fullWidth ? "w-full" : "inline-block"} ${className}`}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center justify-between gap-2.5 px-3 py-2 text-xs rounded-lg bg-[#141418] border transition cursor-pointer outline-none ${
          fullWidth ? "w-full" : "min-w-[132px]"
        } ${
          open
            ? "border-[#F84565] text-white"
            : "border-white/15 hover:border-white/30 text-white"
        }`}
      >
        <span
          className={`truncate ${selected ? "text-white font-medium" : "text-gray-400"}`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDownIcon
          className={`w-3.5 h-3.5 text-gray-400 flex-shrink-0 transition-transform duration-150 ${
            open ? "rotate-180 text-[#F84565]" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 mt-1.5 min-w-full w-max max-w-[260px] rounded-lg bg-[#141418]/95 backdrop-blur-md border border-white/15 shadow-2xl shadow-black/70 py-1 z-50"
        >
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-xs text-left transition cursor-pointer ${
                  isSelected
                    ? "bg-[#F84565]/15 text-white"
                    : "text-gray-300 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="block truncate text-[10px] text-gray-400 mt-0.5">
                      {opt.sublabel}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2 flex-shrink-0">
                  {opt.meta && (
                    <span
                      className={`text-[11px] ${
                        opt.accent === "vip"
                          ? "text-amber-200/90"
                          : "text-gray-400"
                      }`}
                    >
                      {opt.meta}
                    </span>
                  )}
                  {isSelected && (
                    <CheckIcon className="w-3.5 h-3.5 text-[#F84565]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ModernSelect;
