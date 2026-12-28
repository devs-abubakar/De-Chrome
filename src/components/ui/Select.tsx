import * as RadixSelect from '@radix-ui/react-select'
import { CaretDown, Check } from '@phosphor-icons/react'

export interface SelectOption {
  value: string
  label: string
  /** Optional live CSS color swatch shown in both the trigger and dropdown menu. */
  swatch?: string
  /** Optional CSS border color for the swatch dot. */
  swatchBorder?: string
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
  const isSmall = size === 'sm'
  const triggerSizing = isSmall
    ? 'rounded-lg px-2 py-1.5 text-[11px]'
    : 'rounded-xl px-3 py-2 text-xs'
  const selectedOption = options.find((o) => o.value === value)

  return (
    <RadixSelect.Root value={value} onValueChange={onValueChange}>
      <RadixSelect.Trigger
        aria-label={ariaLabel}
        className={`glass-input flex cursor-pointer items-center justify-between gap-1.5 font-medium outline-none focus-visible:border-[var(--primary)] data-[state=open]:border-[var(--primary)] data-[state=open]:bg-[var(--surface-card-hover)] data-[placeholder]:text-[var(--text-muted)] ${triggerSizing} ${className}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {selectedOption?.swatch && (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full border"
              style={{
                backgroundColor: selectedOption.swatch,
                borderColor: selectedOption.swatchBorder ?? 'var(--outline)',
              }}
            />
          )}
          <span className="truncate">
            <RadixSelect.Value placeholder={placeholder} />
          </span>
        </span>
        <RadixSelect.Icon className="shrink-0 opacity-65">
          <CaretDown size={11} weight="bold" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>

      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={6}
          align="start"
          style={{
            borderColor: 'color-mix(in srgb, var(--outline) 38%, transparent)',
          }}
          className="glass-solid z-[70] max-h-60 min-w-[max(112px,var(--radix-select-trigger-width))] overflow-hidden rounded-xl border p-1 shadow-xl outline-none"
        >
          <RadixSelect.Viewport className="glass-scroll max-h-56 overflow-y-auto">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                className="group relative flex cursor-pointer select-none items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] outline-none transition-colors data-[highlighted]:data-[state=unchecked]:bg-[var(--hover-overlay)] data-[highlighted]:data-[state=unchecked]:text-[var(--text-primary)] data-[state=checked]:bg-[var(--primary)] data-[state=checked]:font-semibold data-[state=checked]:text-[var(--on-primary)]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {option.swatch && (
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full border group-data-[state=checked]:ring-1 group-data-[state=checked]:ring-[var(--on-primary)]/50"
                      style={{
                        backgroundColor: option.swatch,
                        borderColor: option.swatchBorder ?? 'var(--outline)',
                      }}
                    />
                  )}
                  <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                </span>
                <RadixSelect.ItemIndicator className="shrink-0 text-[var(--on-primary)]">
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
