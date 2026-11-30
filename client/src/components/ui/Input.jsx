import { cn } from '../../utils/cn.js';
import { forwardRef, useId } from 'react';

const Input = forwardRef(({ label, error, className, id, name, ...props }, ref) => {
  // Auto-generate an id so the <label> can be properly associated via htmlFor —
  // prefer an explicit id, then the form field's name (react-hook-form's
  // register() always supplies one), then React's useId() as a last resort.
  const generatedId = useId();
  const inputId = id || name || generatedId;

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        name={name}
        className={cn(
          'w-full rounded-lg border border-border px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-colors',
          error && 'border-danger focus:ring-danger',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
});
Input.displayName = 'Input';
export default Input;
