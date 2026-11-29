import type { HTMLAttributes } from 'react'
import './DemoLine.css'

/**
 * One quiet, real-looking line in a demo list: a short lead (a day, a name), the main words and a small trailing word. It replaces the
 * grey placeholder bars the demos used to fill their lists with, which read as a page still loading (audit P3, 2026-11-28).
 */
export function DemoLine({ lead, main, end, className, ...rest }: HTMLAttributes<HTMLDivElement> & { lead: string; main: string; end?: string }) {
  return (
    <div {...rest} className={`ss-demoline${className ? ` ${className}` : ''}`}>
      <span className="ss-demoline__lead">{lead}</span>
      <span className="ss-demoline__main">{main}</span>
      {end && <span className="ss-demoline__end">{end}</span>}
    </div>
  )
}
