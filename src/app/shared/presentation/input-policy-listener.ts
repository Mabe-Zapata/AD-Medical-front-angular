import { type InputRule, applyInputRule } from '../../core/domain/input-policy';

const RULES: readonly InputRule[] = ['text', 'letters', 'digits', 'email', 'code', 'password'];

/** The rule a field gets: its own `data-policy`, else one from its type. `data-policy="none"` opts out. */
function ruleFor(element: HTMLInputElement | HTMLTextAreaElement): InputRule | null {
  const declared = element.dataset['policy'];
  if (declared === 'none') return null;
  if (declared && (RULES as readonly string[]).includes(declared)) return declared as InputRule;
  if (element instanceof HTMLTextAreaElement) return 'text';
  switch (element.type) {
    case 'password':
      return 'password';
    case 'email':
      return 'email';
    case 'number':
    case 'date':
    case 'checkbox':
    case 'radio':
    case 'file':
    case 'hidden':
    case 'range':
    case 'color':
      return null;
    default:
      return 'text';
  }
}

/**
 * Applies the input rules to every text field of the app, before the form reads its value.
 *
 * It listens in the capture phase, so the value is already clean when a component's own (input)
 * handler or ngModel reads it. Only text fields are changed: dates, checkboxes and selects keep
 * their native controls. Numeric fields refuse letter keys before they are typed.
 *
 * Returns a function that removes both listeners.
 */
export function installInputPolicy(root: Document): () => void {
  const onInput = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    const rule = ruleFor(target);
    if (rule === null) return;
    const before = target.value;
    const after = applyInputRule(before, rule);
    if (after === before) return;
    const caret = target.selectionStart;
    target.value = after;
    if (caret !== null) {
      const removed = before.length - after.length;
      const position = Math.max(0, Math.min(after.length, caret - removed));
      target.setSelectionRange(position, position);
    }
  };

  const onKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'number') return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
    if (!/[0-9.,-]/.test(event.key)) event.preventDefault();
  };

  root.addEventListener('input', onInput, true);
  root.addEventListener('keydown', onKeydown, true);
  return () => {
    root.removeEventListener('input', onInput, true);
    root.removeEventListener('keydown', onKeydown, true);
  };
}
