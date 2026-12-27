import { toast } from 'sonner'

export function truncateLabel(text: string, maxLength = 28): string {
  const clean = text.trim()
  if (clean.length <= maxLength) return clean
  return `${clean.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`
}

export function notify(message: string, description?: string): void {
  toast(message, {
    description: description ? truncateLabel(description, 44) : undefined,
    duration: 2800,
  })
}

export function notifyUndo(params: {
  title: string
  itemName?: string
  onUndo: () => void
  undoLabel?: string
}): void {
  const { title, itemName, onUndo, undoLabel = 'Undo' } = params
  toast(title, {
    description: itemName ? truncateLabel(itemName, 34) : undefined,
    duration: 4500,
    action: {
      label: undoLabel,
      onClick: onUndo,
    },
  })
}
