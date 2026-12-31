import { Toaster as Sonner } from 'sonner'
import { useDashboardStore } from '../../store/useDashboardStore'

/**
 * shadcn/ui-style Toaster powered by sonner.
 * Supports stacked multi-toasts, hover expansion, and independent Undo actions,
 * styled with waqfa's wallpaper-adaptive CSS tokens.
 */
export function Toaster() {
  const mode = useDashboardStore((s) => s.themeTokens.mode)

  return (
    <Sonner
      theme={mode}
      position="top-center"
      visibleToasts={4}
      gap={8}
      closeButton={false}
      toastOptions={{
        className: 'waqfa-toast glass-solid',
        duration: 4500,
        classNames: {
          title: 'waqfa-toast-title',
          description: 'waqfa-toast-desc',
          actionButton: 'waqfa-toast-action',
        },
      }}
    />
  )
}
