import { useId, type ReactNode } from 'react'

/** A soft key that opens a panel under it. The browser's popover handles outside clicks and Esc. */
export function Menu({ label, value, children }: { label: string; value: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <>
      <button className="softkey" popoverTarget={id}>
        <small>{label}</small>
        {value}
      </button>
      <div id={id} popover="auto" className="menu">
        {children}
      </div>
    </>
  )
}

/** A soft key whose panel picks one of a few values, then closes. */
export function PickMenu<T extends string | number>({ label, value, options, unit = '', onPick, children }: { label: string; value: T; options: T[]; unit?: string; onPick: (v: T) => void; children?: ReactNode }) {
  return (
    <Menu label={label} value={value + unit}>
      {options.map(o => (
        <button
          key={o}
          className={o === value ? 'active' : ''}
          onClick={e => {
            e.currentTarget.closest<HTMLElement>('[popover]')!.hidePopover()
            onPick(o)
          }}
        >
          {o + unit}
        </button>
      ))}
      {children}
    </Menu>
  )
}
