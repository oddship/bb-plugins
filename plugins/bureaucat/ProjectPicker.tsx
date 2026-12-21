type Props = {
  projects: { project_key: string; name: string }[];
  project: string;
  disabled: boolean;
  onChange: (key: string) => void;
  onMore?: () => void;
  assigned?: boolean;
  className: string;
};
export function ProjectPicker({
  projects,
  project,
  disabled,
  onChange,
  onMore,
  assigned,
  className,
}: Props) {
  return (
    <select
      aria-label="Project"
      className={className}
      value={project}
      disabled={disabled}
      onChange={(e) =>
        e.target.value === ":more" ? onMore?.() : onChange(e.target.value)
      }
    >
      <option value="">
        {assigned ? "Assigned to me" : "Select a project"}
      </option>
      {projects.map((p) => (
        <option key={p.project_key} value={p.project_key}>
          {p.project_key} · {p.name}
        </option>
      ))}
      {onMore && <option value=":more">Load more projects…</option>}
    </select>
  );
}
