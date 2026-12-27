import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react'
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
import { notify } from '../lib/notify'
import { clampPanelOffset } from '../lib/viewport'
import { useDashboardStore } from '../store/useDashboardStore'
import type { TaskItem, TaskTag } from '../types'
import { Select } from './ui/Select'

const TAG_TONE_OPTIONS = [
  { value: 'high', label: 'Red' },
  { value: 'due', label: 'Amber' },
  { value: 'low', label: 'Accent' },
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

interface ReorderableTaskRowProps {
  task: TaskItem
  isEditing: boolean
  editTitle: string
  editTag: string
  editTone: TaskTag
  editCardRef: React.RefObject<HTMLDivElement | null>
  onEditTitleChange: (v: string) => void
  onEditTagChange: (v: string) => void
  onEditToneChange: (v: TaskTag) => void
  onSaveEdit: (e: React.FormEvent) => void
  onCancelEdit: () => void
  onStartEdit: (task: TaskItem) => void
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}

function ReorderableTaskRow({
  task,
  isEditing,
  editTitle,
  editTag,
  editTone,
  editCardRef,
  onEditTitleChange,
  onEditTagChange,
  onEditToneChange,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onToggle,
  onDelete,
}: ReorderableTaskRowProps) {
  const rowDragControls = useDragControls()

  return (
    <Reorder.Item
      value={task}
      dragListener={false}
      dragControls={rowDragControls}
      whileDrag={{ scale: 1.02, zIndex: 30 }}
      className="list-none"
    >
      <div
        ref={isEditing ? editCardRef : undefined}
        className="glass-subcard group rounded-xl px-2 py-2"
      >
        {isEditing ? (
          <form
            onSubmit={onSaveEdit}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                onCancelEdit()
              }
            }}
            className="flex flex-col gap-2 px-0.5"
          >
            <input
              type="text"
              value={editTitle}
              onChange={(e) => onEditTitleChange(e.target.value)}
              className="glass-input rounded-lg px-2 py-1 text-xs"
              autoFocus
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={editTag}
                onChange={(e) => onEditTagChange(e.target.value)}
                placeholder="Tag (e.g. high)"
                className="glass-input min-w-0 flex-1 rounded-lg px-2 py-1.5 text-[11px]"
              />
              <Select
                value={editTone}
                onValueChange={(v) => onEditToneChange(v as TaskTag)}
                options={TAG_TONE_OPTIONS}
                size="sm"
                ariaLabel="Tag color"
                className="w-[86px]"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Enter save • Esc cancel
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="cursor-pointer rounded-md p-1 opacity-65 hover:opacity-100"
                  aria-label="Cancel edit"
                >
                  <X size={13} />
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium"
                  style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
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
              onPointerDown={(e) => rowDragControls.start(e)}
              title="Drag to reorder task"
              aria-label="Drag to reorder task"
              className="mt-0.5 shrink-0 cursor-grab touch-none border-0 bg-transparent p-0 opacity-30 transition hover:opacity-80 group-hover:opacity-60 active:cursor-grabbing"
              style={{ color: 'var(--text-primary)' }}
            >
              <DotsSixVertical size={13} />
            </button>

            <button
              type="button"
              onClick={() => onToggle(task.id)}
              aria-label="Mark task complete"
              className="mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition active:scale-90"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'transparent',
                color: '#ffffff',
              }}
            />

            <button
              type="button"
              onClick={() => onStartEdit(task)}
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
                onClick={() => onStartEdit(task)}
                aria-label="Edit task"
                className="cursor-pointer rounded-md p-1 hover:bg-black/5"
              >
                <PencilSimple size={13} />
              </button>
              <button
                type="button"
                onClick={() => onDelete(task.id)}
                aria-label="Delete task"
                className="cursor-pointer rounded-md p-1 hover:bg-black/5"
              >
                <Trash size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    </Reorder.Item>
  )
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

  const panelRef = useRef<HTMLElement>(null)
  const editCardRef = useRef<HTMLDivElement>(null)
  const dragControls = useDragControls()

  const [newTitle, setNewTitle] = useState('')
  const [newTag, setNewTag] = useState('')
  const [newTone, setNewTone] = useState<TaskTag>('high')
  const [showTagPicker, setShowTagPicker] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editTag, setEditTag] = useState('')
  const [editTone, setEditTone] = useState<TaskTag>('due')

  const activeTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks])
  const completedTasks = useMemo(() => tasks.filter((t) => t.completed), [tasks])

  useEffect(() => {
    const onResize = () => {
      const current = useDashboardStore.getState().settings.tasksOffset
      const clamped = clampPanelOffset(panelRef.current, current, current)
      if (clamped.x !== current.x || clamped.y !== current.y) {
        updateSettings({ tasksOffset: clamped })
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [updateSettings])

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

  return (
    <motion.section
      ref={panelRef}
      drag
      dragControls={dragControls}
      dragListener={false}
      dragMomentum={false}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, x: offset.x, y: offset.y }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      onDragEnd={(_event, info) => {
        const desired = {
          x: Math.round(offset.x + info.offset.x),
          y: Math.round(offset.y + info.offset.y),
        }
        const applied = {
          x: offset.x + info.offset.x,
          y: offset.y + info.offset.y,
        }
        updateSettings({
          tasksOffset: clampPanelOffset(panelRef.current, desired, applied),
        })
      }}
      className="glass-panel relative z-20 flex w-full max-w-[312px] flex-col rounded-2xl p-3.5"
      aria-label="Tasks"
    >
      {/* Draggable Header (double-click to reset position) */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return
          dragControls.start(e)
        }}
        onDoubleClick={() => {
          if (offset.x !== 0 || offset.y !== 0) {
            updateSettings({ tasksOffset: { x: 0, y: 0 } })
            notify('Tasks snapped back')
          }
        }}
        className="flex cursor-grab select-none items-center justify-between gap-2 px-0.5 pb-2.5 active:cursor-grabbing"
        title="Drag to move • Double-click to reset position"
      >
        <div className="flex items-center gap-1.5">
          <DotsSixVertical size={14} className="opacity-45" />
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
          className="cursor-pointer rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 active:scale-95"
          style={{ color: 'var(--text-primary)' }}
        >
          <CaretUp
            size={15}
            weight="bold"
            className={`transition-transform duration-200 ${expanded ? '' : 'rotate-180'}`}
          />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="tasks-body"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-2 overflow-hidden"
          >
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
                  <Reorder.Group
                    axis="y"
                    values={activeTasks}
                    onReorder={reorderActiveTasks}
                    className="m-0 flex flex-col gap-2 p-0"
                  >
                    {activeTasks.map((task) => (
                      <ReorderableTaskRow
                        key={task.id}
                        task={task}
                        isEditing={editingId === task.id}
                        editTitle={editTitle}
                        editTag={editTag}
                        editTone={editTone}
                        editCardRef={editCardRef}
                        onEditTitleChange={setEditTitle}
                        onEditTagChange={setEditTag}
                        onEditToneChange={setEditTone}
                        onSaveEdit={saveEdit}
                        onCancelEdit={() => setEditingId(null)}
                        onStartEdit={startEdit}
                        onToggle={toggleTask}
                        onDelete={deleteTask}
                      />
                    ))}
                  </Reorder.Group>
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

                    <AnimatePresence initial={false}>
                      {showCompleted && (
                        <motion.div
                          key="completed-list"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18 }}
                          className="flex flex-col gap-1.5 overflow-hidden"
                        >
                          {completedTasks.map((task) => (
                            <motion.div
                              key={task.id}
                              layout
                              initial={{ opacity: 0, scale: 0.96 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.94 }}
                              transition={{ duration: 0.16 }}
                              className="glass-subcard group flex items-start gap-2 rounded-xl px-2.5 py-2"
                            >
                              <button
                                type="button"
                                onClick={() => toggleTask(task.id)}
                                aria-label="Mark task incomplete"
                                className="mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition active:scale-90"
                                style={{
                                  borderColor: 'var(--accent)',
                                  backgroundColor: 'var(--accent)',
                                  color: '#ffffff',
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
                                className="cursor-pointer rounded-md p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
                              >
                                <Trash size={13} />
                              </button>
                            </motion.div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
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
                    className="w-[82px]"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold active:scale-95"
                    style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                  >
                    Add
                  </button>
                </div>
              )}
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  )
}
