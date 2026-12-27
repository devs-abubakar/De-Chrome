import * as RadixSwitch from '@radix-ui/react-switch'

interface SwitchProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  ariaLabel?: string
  id?: string
}

/**
 * Toggle switch built on @radix-ui/react-switch (shadcn/ui Switch pattern).
 */
export function Switch({ checked, onCheckedChange, ariaLabel, id }: SwitchProps) {
  return (
    <RadixSwitch.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={ariaLabel}
      className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none"
      style={{
        backgroundColor: checked ? 'var(--primary)' : 'var(--surface-input)',
        borderColor: checked ? 'transparent' : 'var(--outline-variant)',
      }}
    >
      <RadixSwitch.Thumb
        className="pointer-events-none block h-3.5 w-3.5 rounded-full shadow-sm transition-transform duration-200 will-change-transform"
        style={{
          backgroundColor: checked ? 'var(--on-primary)' : 'var(--outline)',
          transform: checked ? 'translateX(17px)' : 'translateX(2px)',
        }}
      />
    </RadixSwitch.Root>
  )
}
