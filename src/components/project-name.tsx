import { cn } from '@/lib/cn';
import type { Project } from '@/lib/types';

interface ProjectDisplayNameProps {
  project: Pick<Project, 'name' | 'displayName' | 'fullName'>;
  /** 展示名（H1 或真实仓库名）的类名 */
  titleClassName?: string;
  /** 真实仓库名副标题的类名 */
  subtitleClassName?: string;
}

/**
 * 有 README 大标题时：主行展示大标题，下方以小字号灰色字体显示真实仓库名；
 * 无大标题时：仅按原有方式展示真实仓库名，不显示副标题。
 */
export function ProjectDisplayName({
  project,
  titleClassName,
  subtitleClassName,
}: ProjectDisplayNameProps) {
  const hasTitle = Boolean(project.displayName && project.displayName.trim());
  const heading = hasTitle ? project.displayName : project.name;

  return (
    <div className="min-w-0">
      <h3
        className={cn(
          'truncate font-semibold tracking-[-0.01em] text-text',
          titleClassName ?? 'text-[14px] leading-5',
        )}
        title={hasTitle ? `${heading} · ${project.fullName}` : project.fullName}
      >
        {heading}
      </h3>
      {hasTitle && (
        <p
          className={cn(
            'truncate font-mono text-[11px] leading-4 text-faint',
            subtitleClassName,
          )}
          title={`真实仓库名：${project.fullName}`}
        >
          {project.name}
        </p>
      )}
    </div>
  );
}
