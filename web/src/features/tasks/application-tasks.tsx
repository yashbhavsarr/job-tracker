import { dateKey } from "../applications/fields";
import { useTaskDialogs } from "./dialogs";
import { compareDue, dueLabel, type Position, type Task } from "./model";

export function ApplicationTasks({ position, tasks, refresh }: {
  position: Position; tasks: Task[]; refresh: () => void;
}) {
  const actions = useTaskDialogs([position], refresh);
  const completed = tasks.filter(task => task.completedAt).length;
  return (
    <section className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Tasks · {completed} of {tasks.length} completed</h3>
        <button className="secondary text-sm" onClick={() => actions.open({
          action: "add", date: dateKey(new Date()), applicationId: position.id,
        })}>Add task</button>
      </div>
      {actions.dialogs}
      <ul className="divide-y divide-line text-sm wrap-anywhere">
        {[...tasks].sort(compareDue).map(task => (
          <li key={task.id} className="flex flex-wrap justify-between gap-2 py-2">
            <button className="text-brand underline" disabled={actions.busy} onClick={() => actions.view(task)}>{task.title}</button>
            <span className="text-muted">{dueLabel(task)} · {task.completedAt ? "Completed" : "Pending"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
