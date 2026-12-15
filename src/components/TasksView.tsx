import React, { useState } from 'react';
import { ArrowUpRight, Check, Moon, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { JarvisTask, TaskCategory, TaskSource } from '../types/jarvis';
import { formatDueTime, getNextMoveTasks, getNightBeforeTasks, getOpenTasks } from '../utils/jarvisLogic';

interface TasksViewProps {
  tasks: JarvisTask[];
  onAddTask: (text: string, category: TaskCategory, dueTime?: string, source?: TaskSource) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}) => {
  const [todoText, setTodoText] = useState('');
  const [todoDue, setTodoDue] = useState('');
  const [todoCategory, setTodoCategory] = useState<'todo' | 'morning_briefing'>('todo');

  const [moveText, setMoveText] = useState('');
  const [moveDue, setMoveDue] = useState('');
  const [moveSource, setMoveSource] = useState<TaskSource>('claude');

  const nightBefore = getNightBeforeTasks(tasks);
  const nextMoves = getNextMoveTasks(tasks);
  const openCount = getOpenTasks(tasks).length;

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!todoText.trim()) return;
    onAddTask(todoText, todoCategory, todoDue || undefined, 'manual');
    setTodoText('');
    setTodoDue('');
  };

  const handleAddMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveText.trim()) return;
    onAddTask(moveText, 'next_move', moveDue || undefined, moveSource);
    setMoveText('');
    setMoveDue('');
  };

  const renderTaskRow = (task: JarvisTask) => {
    const badgeText =
      task.category === 'morning_briefing'
        ? 'MORNING_BRIEFING'
        : task.category === 'next_move'
          ? task.source === 'claude'
            ? 'NEXT_MOVE · CLAUDE'
            : task.source === 'chatgpt'
              ? 'NEXT_MOVE · CHATGPT'
              : 'NEXT_MOVE'
          : 'TODO';

    const badgeStyle =
      task.category === 'next_move'
        ? 'bg-[#e9f5ef] text-[#4f8f79]'
        : task.category === 'morning_briefing'
          ? 'bg-[#e5f3f7] text-[#448ca1]'
          : 'bg-[#f2effa] text-[#8976b0]';

    return (
      <div
        key={task.id}
        className="animate-view-enter flex items-center gap-2.5 border-b border-[#708c9f]/12 py-2.5 last:border-b-0"
      >
        <button
          type="button"
          onClick={() => onToggleTask(task.id)}
          aria-label={task.done ? `Mark "${task.text}" incomplete` : `Mark "${task.text}" complete`}
          aria-pressed={task.done}
          className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors duration-75 ${
            task.done
              ? 'border-[#46b8ad] bg-[#46b8ad] text-white'
              : 'border-[#bfd0d7] bg-white/75 text-transparent hover:border-[#46b8ad]'
          }`}
        >
          {task.done && <Check className="h-3 w-3 stroke-[3]" />}
        </button>

        <span
          className={`min-w-0 flex-1 text-[12px] break-words ${
            task.done ? 'text-[#9aa7b3] line-through' : 'text-[#485d70]'
          }`}
        >
          {task.text}
        </span>

        <span
          className={`shrink-0 rounded-[6px] px-1.5 py-0.5 text-[8.5px] font-bold tracking-[0.4px] ${badgeStyle}`}
        >
          {badgeText}
        </span>

        <span className="tabular-nums shrink-0 text-[10px] whitespace-nowrap text-[#96a4b0]">
          {formatDueTime(task.dueTime, task.createdAt)}
        </span>

        <button
          type="button"
          onClick={() => onDeleteTask(task.id)}
          aria-label={`Delete "${task.text}"`}
          className="rounded-md p-1 text-[#9aa7b3] transition-colors hover:bg-[#fdeeef] hover:text-[#d5636f]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  return (
    <section aria-label="Night-before and next moves" className="animate-view-enter">
      {/* Page Intro */}
      <div className="mt-4 mb-6 flex items-center justify-between gap-4 px-0.5">
        <div>
          <div className="flex items-center gap-[9px] text-[10px] font-bold tracking-[1.45px] text-[#7d91a3]">
            <span className="h-px w-[22px] bg-[#63bdb6]" aria-hidden="true" />
            MAKE TOMORROW EASIER
          </div>
          <h1 className="font-heading mt-[11px] mb-[7px] text-[clamp(29px,3.5vw,41px)] leading-[1.2] font-semibold tracking-[-1.6px] text-[#25384c]">
            Night-before <span className="text-[#56aaa7]">& next moves.</span>
          </h1>
          <p className="m-0 text-[13.5px] text-[#7f8ea0]">
            A clear mind starts with getting it out of your head.
          </p>
        </div>

        <div className="glass-panel flex shrink-0 items-center gap-2.5 px-4 py-2.5">
          <strong
            data-testid="open-task-progress"
            className="font-heading tabular-nums text-[24px] leading-none font-bold text-[#53aaa6]"
          >
            {openCount}
          </strong>
          <span className="text-[10.5px] leading-[1.25] text-[#8494a3]">
            open
            <br />
            items
          </span>
        </div>
      </div>

      {/* 2-Column Task Manager */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Column 1: Night-Before To-Dos */}
        <article className="glass-panel flex min-h-[360px] flex-col p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[12px] bg-[#eee9fb] text-[#8e74b8]">
              <Moon className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                SET YOURSELF UP
              </span>
              <h2 className="font-heading mt-0.5 text-[16px] font-semibold tracking-[-0.3px] text-[#3e5367]">
                Night-before to-dos
              </h2>
            </div>
            <span className="tabular-nums ml-auto text-[12px] font-semibold text-[#7890a0]">
              {nightBefore.length}
            </span>
          </div>

          <p className="my-3.5 text-[12px] text-[#8797a5]">
            Small things that make tomorrow feel lighter.
          </p>

          <form onSubmit={handleAddTodo} className="space-y-2">
            <div className="flex h-[42px] items-center rounded-[11px] border border-[#d4e1e9]/90 bg-white/60 p-1">
              <label htmlFor="todo-input" className="sr-only">
                Add a night-before task
              </label>
              <input
                id="todo-input"
                type="text"
                value={todoText}
                onChange={(e) => setTodoText(e.target.value)}
                placeholder="Add a task for tomorrow…"
                maxLength={140}
                required
                className="min-w-0 flex-1 bg-transparent px-2.5 text-[12px] text-[#3a5064] placeholder-[#9ca9b5] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add night-before task"
                className="grid h-[32px] w-[32px] shrink-0 place-items-center rounded-[8px] bg-[#e3f4f0] text-[#3b9e94] transition-colors hover:bg-[#cdece5]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#7c8e9e]">
              <label htmlFor="todo-category" className="sr-only">
                Task badge category
              </label>
              <select
                id="todo-category"
                value={todoCategory}
                onChange={(e) => setTodoCategory(e.target.value as 'todo' | 'morning_briefing')}
                className="rounded-lg border border-[#d4e1e9]/80 bg-white/60 px-2 py-1 text-[11px] font-medium text-[#54697c]"
              >
                <option value="todo">Category: todo</option>
                <option value="morning_briefing">Category: morning_briefing</option>
              </select>

              <label htmlFor="todo-due" className="sr-only">
                Optional due time
              </label>
              <input
                id="todo-due"
                type="time"
                value={todoDue}
                onChange={(e) => setTodoDue(e.target.value)}
                aria-label="To-do due time"
                className="rounded-lg border border-[#d4e1e9]/80 bg-white/60 px-2 py-1 text-[11px] text-[#54697c]"
              />
            </div>
          </form>

          <div data-testid="todo-list" className="mt-3 flex-1">
            {nightBefore.length === 0 ? (
              <div className="flex min-h-[130px] items-center justify-center gap-3 text-left text-[#91a0ad]">
                <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] bg-[#e4eff3]/75 text-[#88a4a4]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block text-[12px] font-semibold text-[#6b7e91]">
                    Nothing on the list yet.
                  </strong>
                  <p className="mt-0.5 text-[11px] text-[#96a4b0]">
                    Add an item here whenever it comes to mind.
                  </p>
                </div>
              </div>
            ) : (
              nightBefore.map(renderTaskRow)
            )}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#708c9f]/12 pt-3 text-[10.5px] text-[#95a3af]">
            <span className="rounded-[6px] bg-[#f0ecf7] px-2 py-1 text-[8.5px] font-bold tracking-[0.7px] text-[#8976b0]">
              TODO · MORNING_BRIEFING
            </span>
            <span>Saved on this device</span>
          </div>
        </article>

        {/* Column 2: AI Next Moves (Claude / ChatGPT Sync Queue) */}
        <article className="glass-panel flex min-h-[360px] flex-col p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[12px] bg-[#def3ec] text-[#48a18a]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-[9.5px] font-bold tracking-[1.45px] text-[#91a0b1]">
                AI WORKFLOW QUEUE
              </span>
              <h2 className="font-heading mt-0.5 text-[16px] font-semibold tracking-[-0.3px] text-[#3e5367]">
                AI next moves
              </h2>
            </div>
            <span className="tabular-nums ml-auto text-[12px] font-semibold text-[#7890a0]">
              {nextMoves.length}
            </span>
          </div>

          <p className="my-3.5 text-[12px] text-[#8797a5]">
            Ideas and follow-ups from Claude or ChatGPT.
          </p>

          <form onSubmit={handleAddMove} className="space-y-2">
            <div className="flex h-[42px] items-center rounded-[11px] border border-[#d4e1e9]/90 bg-white/60 p-1">
              <label htmlFor="move-input" className="sr-only">
                Add an AI next move
              </label>
              <input
                id="move-input"
                type="text"
                value={moveText}
                onChange={(e) => setMoveText(e.target.value)}
                placeholder="Add a next move…"
                maxLength={140}
                required
                className="min-w-0 flex-1 bg-transparent px-2.5 text-[12px] text-[#3a5064] placeholder-[#9ca9b5] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add AI next move"
                className="grid h-[32px] w-[32px] shrink-0 place-items-center rounded-[8px] bg-[#e3f4f0] text-[#3b9e94] transition-colors hover:bg-[#cdece5]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#7c8e9e]">
              <label htmlFor="move-source" className="sr-only">
                AI workflow source
              </label>
              <select
                id="move-source"
                value={moveSource}
                onChange={(e) => setMoveSource(e.target.value as TaskSource)}
                className="rounded-lg border border-[#d4e1e9]/80 bg-white/60 px-2 py-1 text-[11px] font-medium text-[#54697c]"
              >
                <option value="claude">Source: Claude</option>
                <option value="chatgpt">Source: ChatGPT</option>
                <option value="manual">Source: Manual</option>
              </select>

              <label htmlFor="move-due" className="sr-only">
                Optional due time
              </label>
              <input
                id="move-due"
                type="time"
                value={moveDue}
                onChange={(e) => setMoveDue(e.target.value)}
                aria-label="Next move due time"
                className="rounded-lg border border-[#d4e1e9]/80 bg-white/60 px-2 py-1 text-[11px] text-[#54697c]"
              />
            </div>
          </form>

          <div data-testid="move-list" className="mt-3 flex-1">
            {nextMoves.length === 0 ? (
              <div className="flex min-h-[130px] items-center justify-center gap-3 text-left text-[#91a0ad]">
                <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] bg-[#e4eff3]/75 text-[#88a4a4]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block text-[12px] font-semibold text-[#6b7e91]">
                    Nothing queued yet.
                  </strong>
                  <p className="mt-0.5 text-[11px] text-[#96a4b0]">
                    Capture next steps from Claude or ChatGPT here.
                  </p>
                </div>
              </div>
            ) : (
              nextMoves.map(renderTaskRow)
            )}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#708c9f]/12 pt-3 text-[10.5px] text-[#95a3af]">
            <span className="rounded-[6px] bg-[#e6f3ed] px-2 py-1 text-[8.5px] font-bold tracking-[0.7px] text-[#4f8f79]">
              NEXT_MOVE
            </span>
            <span>Sync-ready task structure</span>
          </div>
        </article>
      </div>

      {/* Sync Ready Banner */}
      <div className="glass-panel mt-4 flex flex-wrap items-center gap-3 px-4 py-3.5">
        <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-[#e3f2ed] text-[#4fa086]">
          <ArrowUpRight className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <strong className="block text-[12px] font-semibold text-[#556b7f]">
            Ready for a database connection
          </strong>
          <small className="mt-0.5 block text-[11px] text-[#8d9ba8]">
            Your task data is organized locally and structured cleanly for Firebase Firestore sync when you&apos;re ready.
          </small>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f4ef] px-2.5 py-1 text-[9px] font-bold tracking-[0.6px] whitespace-nowrap text-[#5e8f81]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5cbc9b]" aria-hidden="true" />
          LOCAL FIRST
        </span>
      </div>
    </section>
  );
};
