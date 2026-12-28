import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  DotsSixVertical,
  PencilSimple,
  Plus,
  Trash,
  X,
} from '@phosphor-icons/react'
import { usePanelDrag } from '../hooks/usePanelDrag'
import { notify } from '../lib/notify'
import { useDashboardStore } from '../store/useDashboardStore'
import type { PanelOffset, TaskItem, TaskTag } from '../types'
import { Select } from './ui/Select'

const TAG_TONE_OPTIONS = [
  {
    value: 'high',
    label: 'High',
    swatch: 'var(--danger-soft)',
    swatchBorder: 'color-mix(in srgb, var(--danger-text) 45%, transparent)',
  },
  {
    value: 'due',
    label: 'Due',
    swatch: 'var(--warn-soft)',
    swatchBorder: 'color-mix(in srgb, var(--warn-text) 45%, transparent)',
  },
  {
    value: 'low',
    label: 'Low',
    swatch: 'var(--accent-soft)',
    swatchBorder: 'color-mix(in srgb, var(--accent-text) 45%, transparent)',
  },
]

function getTagStyle(tone?: TaskTag) {
  if (tone === 'high') {
    return { backgroundColor: 'var(--danger-soft)', color: 'var(--danger-text)' }
  }
  if (tone === 'due' || tone === 'medium') {
    return { backgroundColor: 'var(--warn-soft)', color: 'var(--warn-text)' }
  }
  return { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }
}

export function TasksPanel() {
  const tasks = useDashboardStore((s) => s.tasks)
  const expanded = useDashboardStore((s) => s.settings.tasksPinned)
  const showCompleted = useDashboardStore((s) => s.settings.showCompletedTasks)
  const offset = useDashboardStore((s) => s.settings.tasksOffset)
  const updateSettings = useDashboardStore((s) => s.updateSettings)
  const addTask = useDashboardStore((s) => s.addTask)
  const toggleTask = useDashboardStore((s) => s.toggleTask)
  const updateTask = useDashboardStore((s) => s.updateTask)
  const deleteTask = useDashboardStore((s) => s.deleteTask)
  const clearCompletedTasks = useDashboardStore((s) => s.clearCompletedTasks)
  const reorderActiveTasks = useDashboardStore((s) => s.reorderActiveTasks)

  const editCardRef = useRef<HTMLDivElement>(null)
  const draggingIdRef = useRef<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [armedDragId, setArmedDragId] = useState<string | null>(null)

  const [newTitle, setNewTitle] = useState('')
  const [newTag, setNewTag] = useState('')
  const [newTone, setNewTone] = useState<TaskTag>('high')
  const [showTagPicker, setShowTagPicker] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editTag, setEditTag] = useState('')
  const [editTone, setEditTone] = useState<TaskTag>('due')

  const getLatestOffset = useCallback(
    () => useDashboardStore.getState().settings.tasksOffset,
    [],
  )
  const commitOffset = useCallback(
    (next: PanelOffset) => updateSettings({ tasksOffset: next }),
    [updateSettings],
  )
  const { panelRef, handleHeaderPointerDown } = usePanelDrag({
    offset,
    onCommit: commitOffset,
    getLatestOffset,
  })

  const activeTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks])
  const completedTasks = useMemo(() => tasks.filter((t) => t.completed), [tasks])

  useEffect(() => {
    if (!editingId) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (editCardRef.current?.contains(target)) return
      if (target.closest('[data-radix-popper-content-wrapper]')) return
      setEditingId(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [editingId])

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newTitle.trim()
    if (!clean) return
    addTask(clean, newTag || undefined, newTag ? newTone : undefined)
    setNewTitle('')
    setNewTag('')
    setShowTagPicker(false)
  }

  const startEdit = (task: TaskItem) => {
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditTag(task.tag ?? '')
    setEditTone(task.tagTone ?? 'due')
  }

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingId) return
    updateTask(editingId, {
      title: editTitle,
      tag: editTag,
      tagTone: editTone,
    })
    setEditingId(null)
  }

  const handleDropTask = (targetId: string) => {
    const sourceId = draggingIdRef.current
    draggingIdRef.current = null
    setDragOverId(null)
    setArmedDragId(null)
    if (!sourceId || sourceId === targetId) return
    const next = [...activeTasks]
    const fromIdx = next.findIndex((t) => t.id === sourceId)
    const toIdx = next.findIndex((t) => t.id === targetId)
    if (fromIdx === -1 || toIdx === -1) return
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    reorderActiveTasks(next)
  }

  return (
    <section
      ref={panelRef}
      className="glass-panel relative z-20 flex w-full flex-col rounded-2xl p-3.5 md:max-w-[300px]"
      aria-label="Tasks"
    >
      {/* Draggable Header (double-click to reset position) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onDoubleClick={() => {
          if (offset.x !== 0 || offset.y !== 0) {
            updateSettings({ tasksOffset: { x: 0, y: 0 } })
            notify('Tasks snapped back')
          }
        }}
        className={`group/header flex cursor-grab select-none items-center justify-between gap-2 px-0.5 active:cursor-grabbing ${expanded ? 'pb-2.5' : 'pb-0'}`}
        title="Drag to move • Double-click to reset position"
      >
        <div className="flex items-center gap-1.5">
          <DotsSixVertical
            size={15}
            weight="bold"
            className="opacity-55 transition group-hover/header:opacity-90"
            style={{ color: 'var(--text-primary)' }}
          />
          <CheckCircle size={17} weight="regular" style={{ color: 'var(--text-primary)' }} />
          <span className="text-[13px] font-semibold tracking-[-0.01em]">Tasks</span>
          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            • {activeTasks.length} Active
          </span>
        </div>

        <button
          type="button"
          onClick={() => updateSettings({ tasksPinned: !expanded })}
          title={expanded ? 'Collapse tasks' : 'Expand tasks'}
          aria-label={expanded ? 'Collapse tasks' : 'Expand tasks'}
          aria-expanded={expanded}
          className="cursor-pointer rounded-lg p-1 opacity-70 transition hover:bg-[var(--hover-overlay)] hover:opacity-100 active:scale-95"
          style={{ color: 'var(--text-primary)' }}
        >
          <CaretUp
            size={15}
            weight="bold"
            className={`transition-transform duration-200 ${expanded ? '' : 'rotate-180'}`}
          />
        </button>
      </div>

      <div className="collapse-grid" data-open={expanded}>
        <div className="collapse-inner flex flex-col gap-2">
          {activeTasks.length === 0 && completedTasks.length === 0 ? (
            <div
              className="glass-subcard rounded-xl px-3 py-5 text-center text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              All clear. Add a focus task below.
            </div>
          ) : (
            <div className="glass-scroll flex max-h-[268px] flex-col gap-2 overflow-y-auto pr-0.5">
              {activeTasks.length > 0 && (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {activeTasks.map((task) => {
                    const isEditing = editingId === task.id
                    return (
                      <li
                        key={task.id}
                        draggable={!isEditing && armedDragId === task.id}
                        onDragStart={(e) => {
                          draggingIdRef.current = task.id
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', task.id)
                        }}
                        onDragOver={(e) => {
                          if (!draggingIdRef.current || draggingIdRef.current === task.id) return
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                          if (dragOverId !== task.id) setDragOverId(task.id)
                        }}
                        onDragLeave={() => {
                          if (dragOverId === task.id) setDragOverId(null)
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          handleDropTask(task.id)
                        }}
                        onDragEnd={() => {
                          draggingIdRef.current = null
                          setDragOverId(null)
                          setArmedDragId(null)
                        }}
                        className={dragOverId === task.id ? 'opacity-60' : ''}
                      >
                        <div
                          ref={isEditing ? editCardRef : undefined}
                          className="glass-subcard group rounded-xl px-2 py-2"
                        >
                          {isEditing ? (
                            <form
                              onSubmit={saveEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.preventDefault()
                                  setEditingId(null)
                                }
                              }}
                              className="flex flex-col gap-2 px-0.5"
                            >
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="glass-input rounded-lg px-2 py-1 text-xs"
                                autoFocus
                              />
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editTag}
                                  onChange={(e) => setEditTag(e.target.value)}
                                  placeholder="Tag (e.g. high)"
                                  className="glass-input min-w-0 flex-1 rounded-lg px-2 py-1.5 text-[11px]"
                                />
                                <Select
                                  value={editTone}
                                  onValueChange={(v) => setEditTone(v as TaskTag)}
                                  options={TAG_TONE_OPTIONS}
                                  size="sm"
                                  ariaLabel="Tag color"
                                  className="w-[84px]"
                                />
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  Enter save • Esc cancel
                                </span>
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingId(null)}
                                    className="cursor-pointer rounded-md p-1 opacity-65 hover:opacity-100"
                                    aria-label="Cancel edit"
                                  >
                                    <X size={13} />
                                  </button>
                                  <button
                                    type="submit"
                                    className="cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium"
                                    style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            </form>
                          ) : (
                            <div className="flex items-start gap-1.5">
                              <button
                                type="button"
                                onPointerDown={() => setArmedDragId(task.id)}
                                onPointerUp={() => setArmedDragId(null)}
                                title="Drag to reorder task"
                                aria-label="Drag to reorder task"
                                className="mt-0.5 shrink-0 cursor-grab border-0 bg-transparent p-0 opacity-45 transition hover:!opacity-95 group-hover:opacity-80 active:cursor-grabbing"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                <DotsSixVertical size={14} weight="bold" />
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleTask(task.id)}
                                aria-label="Mark task complete"
                                className="mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border-[1.5px] transition hover:border-[var(--primary)] hover:bg-[var(--hover-overlay)] active:scale-90"
                                style={{
                                  borderColor: 'var(--outline)',
                                  backgroundColor: 'transparent',
                                  color: 'var(--on-primary)',
                                }}
                              />

                              <button
                                type="button"
                                onClick={() => startEdit(task)}
                                title="Click to edit task"
                                className="min-w-0 flex-1 cursor-text border-0 bg-transparent p-0 pl-0.5 text-left focus:outline-none"
                              >
                                <p className="break-words text-[12.5px] leading-snug transition-opacity hover:opacity-80">
                                  {task.title}
                                </p>
                                {task.tag && (
                                  <span
                                    className="mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium"
                                    style={getTagStyle(task.tagTone)}
                                  >
                                    {task.tag}
                                  </span>
                                )}
                              </button>

                              <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition group-hover:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => startEdit(task)}
                                  aria-label="Edit task"
                                  className="cursor-pointer rounded-md p-1 hover:bg-[var(--hover-overlay)]"
                                >
                                  <PencilSimple size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteTask(task.id)}
                                  aria-label="Delete task"
                                  className="cursor-pointer rounded-md p-1 hover:bg-[var(--hover-overlay)]"
                                >
                                  <Trash size={13} />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}

              {completedTasks.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <div className="flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => updateSettings({ showCompletedTasks: !showCompleted })}
                      className="flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-medium opacity-70 transition hover:opacity-100"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <CaretDown
                        size={12}
                        weight="bold"
                        className={`transition-transform duration-200 ${
                          showCompleted ? '' : '-rotate-90'
                        }`}
                      />
                      Done ({completedTasks.length})
                    </button>

                    <button
                      type="button"
                      onClick={clearCompletedTasks}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-medium opacity-65 transition hover:opacity-100"
                      style={{ color: 'var(--danger-text)' }}
                    >
                      Clear done
                    </button>
                  </div>

                  <div className="collapse-grid" data-open={showCompleted}>
                    <div className="collapse-inner flex flex-col gap-1.5">
                      {completedTasks.map((task) => (
                        <div
                          key={task.id}
                          className="glass-subcard group flex items-start gap-2 rounded-xl px-2.5 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => toggleTask(task.id)}
                            aria-label="Mark task incomplete"
                            className="mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition active:scale-90"
                            style={{
                              borderColor: 'var(--primary)',
                              backgroundColor: 'var(--primary)',
                              color: 'var(--on-primary)',
                            }}
                          >
                            <Check size={10} weight="bold" />
                          </button>
                          <p className="min-w-0 flex-1 break-words text-[12.5px] leading-snug line-through opacity-50">
                            {task.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => deleteTask(task.id)}
                            aria-label="Delete task"
                            className="cursor-pointer rounded-md p-1 opacity-60 hover:bg-[var(--hover-overlay)] hover:opacity-100"
                          >
                            <Trash size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleAdd} className="mt-0.5 flex flex-col gap-1.5">
            <div className="glass-input flex items-center gap-1.5 rounded-xl px-2.5 py-2">
              <Plus size={14} style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onFocus={() => setShowTagPicker(true)}
                placeholder="Add new task..."
                className="w-full border-0 bg-transparent text-xs focus:outline-none"
              />
            </div>

            {showTagPicker && newTitle.trim().length > 0 && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Tag (optional)"
                  className="glass-input min-w-0 flex-1 rounded-lg px-2 py-1.5 text-[11px]"
                />
                <Select
                  value={newTone}
                  onValueChange={(v) => setNewTone(v as TaskTag)}
                  options={TAG_TONE_OPTIONS}
                  size="sm"
                  ariaLabel="New task tag color"
                  className="w-[84px]"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold active:scale-95"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)' }}
                >
                  Add
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  )
}
