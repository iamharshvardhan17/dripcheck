/** A choice that can be on or off. */
export default function Chip({ on, className = '', children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`h-10 px-4 rounded-full text-sm font-medium whitespace-nowrap flex-shrink-0 active:scale-[0.97] ${
        on ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** A row of chips that scrolls sideways to the edges of the screen or panel. */
export function ChipRow({ label, children, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`flex gap-2 overflow-x-auto no-scrollbar ${className}`}>
      {children}
    </div>
  );
}

export function Switch({ on, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="relative w-14 h-11 -mr-1 flex items-center justify-center disabled:opacity-40"
    >
      <span className={`w-12 h-7 rounded-full transition-colors ${on ? 'bg-brand-600' : 'bg-gray-300'}`} />
      <span className={`absolute left-1 top-1/2 -translate-y-1/2 ml-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}
