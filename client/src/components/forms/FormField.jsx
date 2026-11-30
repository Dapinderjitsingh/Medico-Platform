import { cn } from '../../utils/cn.js';
import { useId, isValidElement, cloneElement } from 'react';

export default function FormField({ label, error, children, className, id }) {
  // Auto-generate an id so the <label> can be properly associated via htmlFor,
  // then inject it into the single child input if it doesn't already have one —
  // prefer an explicit id prop, then the child's own id, then useId().
  const generatedId = useId();
  const childId = isValidElement(children) ? children.props.id : undefined;
  const fieldId = id || childId || generatedId;
  const child = isValidElement(children) && !childId ? cloneElement(children, { id: fieldId }) : children;

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label && (
        <label htmlFor={fieldId} className="text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      {child}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
