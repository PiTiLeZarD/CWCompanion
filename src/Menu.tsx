import { useId, type ReactNode } from 'react'

/** A soft key that opens a panel under it. The browser's popover handles outside clicks and Esc. */
export function Menu({ id: given, label, value, onToggle, children }: { id?: string; label: string; value: ReactNode; onToggle?: (open: boolean) => void; children: ReactNode }) {
  const own = useId()
  const id = given ?? own
  return (
    <>
      <button className="softkey" popoverTarget={id}>
        <small>{label}</small>
        {value}
      </button>
      <div id={id} popover="auto" className="menu" onBeforeToggle={e => onToggle?.(e.newState === 'open')}>
        {children}
      </div>
    </>
  )
}

/** A soft key whose panel picks one of a few values, then closes. */
export function PickMenu<T extends string | number>({ id, label, value, options, unit = '', onPick, onToggle, children }: { id?: string; label: string; value: T; options: T[]; unit?: string; onPick: (v: T) => void; onToggle?: (open: boolean) => void; children?: ReactNode }) {
  return (
    <Menu id={id} label={label} value={value + unit} onToggle={onToggle}>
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
