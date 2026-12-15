import React, { useState } from 'react';
import { Check, Moon, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { JarvisTask, McpPlugin, McpProvider, McpSyncItem, TaskCategory, TaskSource } from '../types/jarvis';
import { formatDueTime, getNextMoveTasks, getNightBeforeTasks, getOpenTasks } from '../utils/jarvisLogic';
import { McpSyncQueueSection } from './McpSyncQueueSection';

interface TasksViewProps {
  tasks: JarvisTask[];
  isSignedIn: boolean;
  mcpPlugins: McpPlugin[];
  mcpSyncItems: McpSyncItem[];
  syncingMcp: boolean;
  onAddTask: (text: string, category: TaskCategory, dueTime?: string, source?: TaskSource) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onSyncAllPlugins: () => Promise<void>;
  onImportMcpPayload: (provider: McpProvider, payload: string, autoQueue: boolean) => Promise<void>;
  onLoadSampleMcpSync: () => Promise<void>;
  onQueueMcpItem: (itemId: string) => Promise<void>;
  onDeleteMcpItem: (itemId: string) => Promise<void>;
  onOpenMcpSettings: () => void;
  onSignIn: () => void;
  onOpenNightReview: () => void;
}

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  isSignedIn,
  mcpPlugins,
  mcpSyncItems,
  syncingMcp,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onSyncAllPlugins,
  onImportMcpPayload,
  onLoadSampleMcpSync,
  onQueueMcpItem,
  onDeleteMcpItem,
  onOpenMcpSettings,
  onSignIn,
  onOpenNightReview,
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
        ? 'MORNING BRIEFING'
        : task.category === 'next_move'
          ? task.source === 'claude'
            ? 'NEXT MOVE · CLAUDE'
            : task.source === 'chatgpt'
              ? 'NEXT MOVE · CHATGPT'
              : 'NEXT MOVE'
          : 'TODO';

    return (
      <div
        key={task.id}
        className="animate-view-enter flex items-center gap-3 border-b border-[#0f172a]/10 py-3 last:border-b-0"
      >
        <button
          type="button"
          onClick={() => onToggleTask(task.id)}
          aria-label={task.done ? `Mark "${task.text}" incomplete` : `Mark "${task.text}" complete`}
          aria-pressed={task.done}
          className={`grid h-[19px] w-[19px] shrink-0 place-items-center rounded-[6px] border transition-colors duration-150 ${
            task.done
              ? 'border-black bg-black text-white'
              : 'border-[#0f172a]/25 bg-white/80 text-transparent hover:border-[#0f172a]'
          }`}
        >
          {task.done && <Check className="h-3 w-3 stroke-[3]" />}
        </button>

        <span
          className={`min-w-0 flex-1 font-body text-[13.5px] break-words ${
            task.done ? 'text-[hsl(215,25%,32%)]/60 line-through' : 'text-[#0f172a]'
          }`}
        >
          {task.text}
        </span>

        <span className="shrink-0 rounded-full border border-[#0f172a]/12 bg-white/75 px-2.5 py-0.5 font-body text-[10px] font-medium tracking-[0.04em] text-[hsl(215,25%,32%)]">
          {badgeText}
        </span>

        <span className="tabular-nums shrink-0 font-body text-[11px] whitespace-nowrap text-[hsl(215,25%,32%)]">
          {formatDueTime(task.dueTime, task.createdAt)}
        </span>

        <button
          type="button"
          onClick={() => onDeleteTask(task.id)}
          aria-label={`Delete "${task.text}"`}
          className="rounded-full p-1.5 text-[hsl(215,25%,32%)] transition-colors hover:bg-[#0f172a]/8 hover:text-[#0f172a]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  return (
    <section aria-label="Night-before and next moves">
      {/* Editorial Page Intro */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#0f172a]/10 pb-6">
        <div>
          <p className="m-0 font-body text-[12px] font-medium text-[hsl(215,25%,32%)]">
            Make tomorrow easier
          </p>
          <h1 className="font-display mt-2 mb-1.5 text-[42px] leading-[0.98] font-normal tracking-[-0.03em] text-[#0f172a] sm:text-[54px]">
            Night-before <em className="not-italic">&amp; next moves.</em>
          </h1>
          <p className="m-0 font-body text-[15px] leading-[1.6] text-[hsl(215,25%,32%)]">
            A clear mind starts with getting everything out of your head.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenNightReview}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#0f172a]/15 bg-white/80 px-5 font-body text-[13px] font-medium text-[#0f172a] transition-transform duration-200 hover:scale-[1.03] hover:bg-white"
          >
            <Moon className="h-4 w-4" />
            <span>Night-before review</span>
          </button>

          <div className="glass-panel flex shrink-0 items-center gap-3 px-5 py-3">
            <strong
              data-testid="open-task-progress"
              className="font-display tabular-nums text-[34px] leading-none font-normal text-[#0f172a]"
            >
              {openCount}
            </strong>
            <span className="font-body text-[12px] leading-[1.25] font-medium text-[hsl(215,25%,32%)]">
              open
              <br />
              items
            </span>
          </div>
        </div>
      </div>

      {/* 2-Column Editorial Frosted Glass Task Manager */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Column 1: Night-Before To-Dos */}
        <article className="glass-panel flex min-h-[380px] flex-col p-6 sm:p-7">
          <div className="flex items-center gap-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
              <Moon className="h-4 w-4" />
            </div>
            <div>
              <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
                Set yourself up
              </span>
              <h2 className="font-display mt-0.5 mb-0 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
                Night-before to-dos
              </h2>
            </div>
            <span className="tabular-nums ml-auto font-display text-[24px] leading-none text-[#0f172a]">
              {nightBefore.length}
            </span>
          </div>

          <p className="my-4 font-body text-[13.5px] text-[hsl(215,25%,32%)]">
            Small things that make tomorrow feel lighter.
          </p>

          <form onSubmit={handleAddTodo} className="space-y-2.5">
            <div className="flex h-[46px] items-center rounded-full border border-[#0f172a]/15 bg-white/80 p-1.5 pl-4">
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
                className="min-w-0 flex-1 bg-transparent font-body text-[13.5px] text-[#0f172a] placeholder-[#64748b] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add night-before task"
                className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-black text-white transition-transform duration-200 hover:scale-[1.05]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-body text-[12px] text-[hsl(215,25%,32%)]">
              <label htmlFor="todo-category" className="sr-only">
                Task badge category
              </label>
              <select
                id="todo-category"
                value={todoCategory}
                onChange={(e) => setTodoCategory(e.target.value as 'todo' | 'morning_briefing')}
                className="rounded-full border border-[#0f172a]/14 bg-white/75 px-3 py-1.5 font-body text-[12px] font-medium text-[#0f172a]"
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
                className="rounded-full border border-[#0f172a]/14 bg-white/75 px-3 py-1.5 font-body text-[12px] text-[#0f172a]"
              />
            </div>
          </form>

          <div data-testid="todo-list" className="mt-4 flex-1">
            {nightBefore.length === 0 ? (
              <div className="flex min-h-[130px] items-center justify-center gap-3 text-left text-[hsl(215,25%,32%)]">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/75 text-[#0f172a]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block font-body text-[13.5px] font-medium text-[#0f172a]">
                    Nothing on the list yet.
                  </strong>
                  <p className="mt-0.5 mb-0 font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                    Add an item here whenever it comes to mind.
                  </p>
                </div>
              </div>
            ) : (
              nightBefore.map(renderTaskRow)
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#0f172a]/10 pt-3.5 font-body text-[12px] text-[hsl(215,25%,32%)]">
            <span className="font-medium text-[#0f172a]">Todo · Morning briefing</span>
            <span>{isSignedIn ? 'Synced to your account' : 'Saved on this device'}</span>
          </div>
        </article>

        {/* Column 2: AI Next Moves (Claude / ChatGPT Sync Queue) */}
        <article className="glass-panel flex min-h-[380px] flex-col p-6 sm:p-7">
          <div className="flex items-center gap-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/80 text-[#0f172a]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <span className="block font-body text-[11.5px] font-medium text-[hsl(215,25%,32%)]">
                AI workflow queue
              </span>
              <h2 className="font-display mt-0.5 mb-0 text-[26px] leading-tight font-normal tracking-[-0.02em] text-[#0f172a]">
                AI next moves
              </h2>
            </div>
            <span className="tabular-nums ml-auto font-display text-[24px] leading-none text-[#0f172a]">
              {nextMoves.length}
            </span>
          </div>

          <p className="my-4 font-body text-[13.5px] text-[hsl(215,25%,32%)]">
            Ideas and follow-ups from Claude or ChatGPT.
          </p>

          <form onSubmit={handleAddMove} className="space-y-2.5">
            <div className="flex h-[46px] items-center rounded-full border border-[#0f172a]/15 bg-white/80 p-1.5 pl-4">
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
                className="min-w-0 flex-1 bg-transparent font-body text-[13.5px] text-[#0f172a] placeholder-[#64748b] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add AI next move"
                className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-black text-white transition-transform duration-200 hover:scale-[1.05]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-body text-[12px] text-[hsl(215,25%,32%)]">
              <label htmlFor="move-source" className="sr-only">
                AI workflow source
              </label>
              <select
                id="move-source"
                value={moveSource}
                onChange={(e) => setMoveSource(e.target.value as TaskSource)}
                className="rounded-full border border-[#0f172a]/14 bg-white/75 px-3 py-1.5 font-body text-[12px] font-medium text-[#0f172a]"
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
                className="rounded-full border border-[#0f172a]/14 bg-white/75 px-3 py-1.5 font-body text-[12px] text-[#0f172a]"
              />
            </div>
          </form>

          <div data-testid="move-list" className="mt-4 flex-1">
            {nextMoves.length === 0 ? (
              <div className="flex min-h-[130px] items-center justify-center gap-3 text-left text-[hsl(215,25%,32%)]">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#0f172a]/12 bg-white/75 text-[#0f172a]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block font-body text-[13.5px] font-medium text-[#0f172a]">
                    Nothing queued yet.
                  </strong>
                  <p className="mt-0.5 mb-0 font-body text-[12.5px] text-[hsl(215,25%,32%)]">
                    Capture next steps from Claude or ChatGPT here.
                  </p>
                </div>
              </div>
            ) : (
              nextMoves.map(renderTaskRow)
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#0f172a]/10 pt-3.5 font-body text-[12px] text-[hsl(215,25%,32%)]">
            <span className="font-medium text-[#0f172a]">Next move</span>
            <span>{isSignedIn ? 'Cloud + MCP connected' : 'MCP queue ready'}</span>
          </div>
        </article>
      </div>

      {/* Claude & ChatGPT MCP Sync Queue */}
      <McpSyncQueueSection
        syncItems={mcpSyncItems}
        plugins={mcpPlugins}
        isSignedIn={isSignedIn}
        syncingAll={syncingMcp}
        onSyncAllPlugins={onSyncAllPlugins}
        onImportPayload={onImportMcpPayload}
        onLoadSampleSync={onLoadSampleMcpSync}
        onQueueItem={onQueueMcpItem}
        onDeleteItem={onDeleteMcpItem}
        onOpenMcpSettings={onOpenMcpSettings}
        onSignIn={onSignIn}
      />
    </section>
  );
};
