import React, { useState } from 'react';
import { CalendarDays, CheckSquare, Columns3, Plus, Trash2 } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { Task, TaskStatus } from '../../types/studio';
import { createId, formatDateFr } from '../../lib/formats';
import { EditorialModal } from '../ui/Primitives';

const COLUMNS: TaskStatus[] = ['À faire', 'En cours', 'Validation', 'Terminé'];

export const ProjectManagerView: React.FC = () => {
  const { db, addProject, addTask, updateTask, deleteTask, showToast } = useStudioStore();
  const [viewMode, setViewMode] = useState<'kanban' | 'calendar'>('kanban');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskProject, setNewTaskProject] = useState(db.projects[0]?.id || '');
  const [newTaskPriority, setNewTaskPriority] = useState<Task['priority']>('Moyenne');
  const [newTaskDue, setNewTaskDue] = useState('2027-01-12');
  const [newTaskDesc, setNewTaskDesc] = useState('');

  const [newProjName, setNewProjName] = useState('');
  const [newProjClient, setNewProjClient] = useState('');
  const [newProjDue, setNewProjDue] = useState('2027-02-01');

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTask({
      id: createId('task'),
      projectId: newTaskProject || db.projects[0]?.id || '',
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim(),
      status: 'À faire',
      priority: newTaskPriority,
      dueDate: newTaskDue,
      subtasks: [],
      attachments: [],
    });
    setNewTaskTitle('');
    setNewTaskDesc('');
    setTaskModalOpen(false);
    showToast('Tâche ajoutée au projet.', 'success');
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    addProject({
      id: createId('proj'),
      name: newProjName.trim(),
      client: newProjClient.trim() || 'Interne',
      description: 'Projet créatif suivi localement.',
      deadline: newProjDue,
      status: 'En cours',
      tags: ['Création'],
      createdAt: new Date().toISOString(),
    });
    setNewProjName('');
    setNewProjClient('');
    setProjectModalOpen(false);
    showToast('Projet créé.', 'success');
  };

  const toggleSubtask = (task: Task, subtaskId: string) => {
    updateTask(task.id, {
      subtasks: task.subtasks.map((st) =>
        st.id === subtaskId ? { ...st, done: !st.done } : st
      ),
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E5E5] dark:border-neutral-800 pb-4">
        <div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold">Projets & Tâches</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Pilotage créatif avec progression par projet, sous-tâches, Kanban et échéances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-[#D4D4D4] dark:border-neutral-700 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-[#171717] text-white dark:bg-white dark:text-[#171717]'
                  : 'bg-white dark:bg-[#171717]'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-[#171717] text-white dark:bg-white dark:text-[#171717]'
                  : 'bg-white dark:bg-[#171717]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Échéances
            </button>
          </div>
          <button
            type="button"
            onClick={() => setProjectModalOpen(true)}
            className="px-3.5 py-2 text-xs font-medium border border-[#171717] dark:border-neutral-400 cursor-pointer"
          >
            Nouveau projet
          </button>
          <button
            type="button"
            onClick={() => setTaskModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#4F0000] hover:bg-[#3A0000] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Nouvelle tâche
          </button>
        </div>
      </div>

      {/* Progression des projets */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {db.projects.map((proj) => {
          const projTasks = db.tasks.filter((t) => t.projectId === proj.id);
          const doneCount = projTasks.filter((t) => t.status === 'Terminé').length;
          const pct = projTasks.length ? Math.round((doneCount / projTasks.length) * 100) : 0;
          return (
            <div
              key={proj.id}
              className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                <span>{proj.client}</span>
                <span className="tabular-nums">{formatDateFr(proj.deadline)}</span>
              </div>
              <div className="font-editorial text-xl font-semibold leading-snug">{proj.name}</div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-500 tabular-nums">
                  <span>{proj.status}</span>
                  <span>
                    {doneCount}/{projTasks.length} tâches · {pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#F5F5F5] dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full bg-[#4F0000] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Kanban */}
      {viewMode === 'kanban' ? (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = db.tasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="bg-[#FAFAFA] dark:bg-[#151515] border border-[#E5E5E5] dark:border-neutral-800 p-3 space-y-3 min-h-[260px]"
              >
                <div className="flex items-center justify-between px-1 pb-2 border-b border-[#E5E5E5] dark:border-neutral-800">
                  <span className="text-xs font-semibold">{col}</span>
                  <span className="text-xs font-mono text-neutral-500 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.map((task) => {
                  const proj = db.projects.find((p) => p.id === task.projectId);
                  return (
                    <div
                      key={task.id}
                      className="bg-white dark:bg-[#1C1C1C] border border-[#E5E5E5] dark:border-neutral-800 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold leading-snug">{task.title}</span>
                        <button
                          type="button"
                          onClick={() => deleteTask(task.id)}
                          className="text-neutral-400 hover:text-[#4F0000] cursor-pointer shrink-0"
                          aria-label="Supprimer tâche"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-[11px] text-neutral-500 tabular-nums">
                        {proj?.name || 'Projet'} · {task.priority} · {formatDateFr(task.dueDate)}
                      </div>
                      {task.subtasks.length > 0 && (
                        <ul className="space-y-1 pt-1 border-t border-[#E5E5E5] dark:border-neutral-800">
                          {task.subtasks.map((st) => (
                            <li key={st.id}>
                              <button
                                type="button"
                                onClick={() => toggleSubtask(task, st.id)}
                                className="flex items-center gap-1.5 text-[11px] text-left cursor-pointer"
                              >
                                <CheckSquare
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    st.done ? 'text-[#4F0000]' : 'text-neutral-400'
                                  }`}
                                />
                                <span className={st.done ? 'line-through text-neutral-400' : ''}>
                                  {st.title}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <select
                        value={task.status}
                        onChange={(e) =>
                          updateTask(task.id, { status: e.target.value as TaskStatus })
                        }
                        className="w-full px-2 py-1 text-[11px] border border-[#E5E5E5] dark:border-neutral-700 bg-[#FAFAFA] dark:bg-neutral-900"
                      >
                        {COLUMNS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </section>
      ) : (
        <section className="bg-white dark:bg-[#171717] border border-[#E5E5E5] dark:border-neutral-800 divide-y divide-[#E5E5E5] dark:divide-neutral-800">
          {[...db.tasks]
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
            .map((task) => (
              <div key={task.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-sm">{task.title}</div>
                  <div className="text-neutral-500 mt-0.5">
                    {task.status} · Priorité {task.priority}
                  </div>
                </div>
                <span className="font-mono text-[#4F0000] dark:text-[#e5b3b3] tabular-nums">
                  {formatDateFr(task.dueDate)}
                </span>
              </div>
            ))}
        </section>
      )}

      {/* Modales */}
      <EditorialModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Nouvelle tâche"
      >
        <form onSubmit={handleAddTask} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Intitulé</label>
            <input
              type="text"
              required
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Projet</label>
              <select
                value={newTaskProject}
                onChange={(e) => setNewTaskProject(e.target.value)}
                className="w-full px-2.5 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              >
                {db.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Priorité</label>
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as Task['priority'])}
                className="w-full px-2.5 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              >
                <option value="Haute">Haute</option>
                <option value="Moyenne">Moyenne</option>
                <option value="Basse">Basse</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Échéance</label>
              <input
                type="date"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                className="w-full px-2.5 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={3}
              value={newTaskDesc}
              onChange={(e) => setNewTaskDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setTaskModalOpen(false)}
              className="px-4 py-2 text-xs border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium bg-[#4F0000] text-white cursor-pointer"
            >
              Créer
            </button>
          </div>
        </form>
      </EditorialModal>

      <EditorialModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title="Nouveau projet"
      >
        <form onSubmit={handleAddProject} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nom du projet</label>
            <input
              type="text"
              required
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Client / Canal</label>
              <input
                type="text"
                value={newProjClient}
                onChange={(e) => setNewProjClient(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Échéance</label>
              <input
                type="date"
                value={newProjDue}
                onChange={(e) => setNewProjDue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D4D4D4] dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E5E5] dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setProjectModalOpen(false)}
              className="px-4 py-2 text-xs border border-[#E5E5E5] dark:border-neutral-700 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium bg-[#4F0000] text-white cursor-pointer"
            >
              Créer
            </button>
          </div>
        </form>
      </EditorialModal>
    </div>
  );
};
