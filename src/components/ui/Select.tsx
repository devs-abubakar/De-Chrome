import * as RadixSelect from '@radix-ui/react-select'
import { CaretDown, Check } from '@phosphor-icons/react'

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps {
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  ariaLabel?: string
  size?: 'sm' | 'md'
  className?: string
}

/**
 * Styled dropdown built on @radix-ui/react-select (shadcn/ui Select pattern),
 * adapted to De-chrome's wallpaper-reactive CSS variables.
 */
export function Select({
  value,
  onValueChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  size = 'md',
  className = '',
}: SelectProps) {
  const padding = size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'

  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange}>
      <RadixSelect.Trigger
        aria-label={ariaLabel}
        className={`glass-input flex cursor-pointer items-center justify-between gap-2 rounded-xl font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] data-[placeholder]:text-[var(--text-muted)] ${padding} ${className}`}
      >
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon className="shrink-0 opacity-65">
          <CaretDown size={12} weight="bold" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>

      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={6}
          align="start"
          className="glass-solid z-[70] max-h-60 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl p-1 shadow-xl outline-none"
        >
          <RadixSelect.Viewport className="glass-scroll max-h-56 overflow-y-auto">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                className="relative flex cursor-pointer select-none items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-xs font-medium outline-none transition-colors data-[highlighted]:bg-[var(--accent-soft)] data-[highlighted]:text-[var(--text-primary)] data-[state=checked]:font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator className="shrink-0" style={{ color: 'var(--accent-text)' }}>
                  <Check size={12} weight="bold" />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  )
}
