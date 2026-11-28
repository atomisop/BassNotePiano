import type { HTMLAttributes } from 'react'
import './Toggle.css'

/** A switch. The knob slides and the track takes the accent when on. */
export function Toggle({ on, className, ...rest }: HTMLAttributes<HTMLSpanElement> & { on: boolean }) {
  // A switch must have a name for screen readers (axe, audit P7); the demo scenes pass none, so it says its state.
  const label = rest["aria-label"] ?? (on ? "On" : "Off")
  return (
    <span {...rest} aria-label={label} className={`ss-toggle${className ? ` ${className}` : ''}`} data-on={on || undefined} role="switch" aria-checked={on}>
      <span className="ss-toggle__knob" />
    </span>
  )
}
