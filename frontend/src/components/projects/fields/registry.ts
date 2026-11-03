import type { CustomField } from '../../../stores/projectStore';

export type FieldType =
  | 'text' | 'long_text' | 'number' | 'currency' | 'dropdown' | 'labels'
  | 'date' | 'person' | 'checkbox' | 'rating' | 'progress' | 'url'
  | 'email' | 'phone' | 'formula' | 'relationship';

export function formatFieldValue(field: CustomField, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';

  const config = field.config as Record<string, unknown>;

  switch (field.field_type as FieldType) {
    case 'text':
    case 'long_text':
    case 'url':
    case 'email':
    case 'phone':
      return String(value);

    case 'number':
      return Number(value).toLocaleString();

    case 'currency': {
      const code = (config.code as string) || 'USD';
      const prec = (config.precision as number) ?? 2;
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: code, minimumFractionDigits: prec }).format(Number(value));
    }

    case 'checkbox':
      return value ? '✓' : '✗';

    case 'rating': {
      const max = (config.max as number) || 5;
      return '★'.repeat(Number(value)) + '☆'.repeat(max - Number(value));
    }

    case 'progress':
      return `${Number(value)}%`;

    case 'date':
      try { return new Date(value as string).toLocaleDateString(); }
      catch { return String(value); }

    case 'dropdown': {
      const opts = (config.options as Array<{ id: string; label: string }>) || [];
      const opt = opts.find(o => o.id === value);
      return opt?.label || String(value);
    }

    case 'labels': {
      const opts = (config.options as Array<{ id: string; label: string }>) || [];
      const ids = Array.isArray(value) ? (value as string[]) : [value as string];
      return ids.map(id => opts.find(o => o.id === id)?.label || id).join(', ');
    }

    case 'person':
      if (Array.isArray(value)) return (value as string[]).join(', ');
      return String(value);

    case 'formula':
      return String(value);

    case 'relationship': {
      if (Array.isArray(value)) return `${(value as string[]).length} linked`;
      return String(value);
    }

    default:
      return String(value);
  }
}

export function getFieldIcon(fieldType: FieldType): string {
  const icons: Record<FieldType, string> = {
    text: 'T',
    long_text: '≡',
    number: '#',
    currency: '$',
    dropdown: '▾',
    labels: '⬡',
    date: '📅',
    person: '👤',
    checkbox: '☑',
    rating: '★',
    progress: '%',
    url: '🔗',
    email: '@',
    phone: '📞',
    formula: 'f(x)',
    relationship: '⟷',
  };
  return icons[fieldType] || '?';
}

export const FIELD_TYPES: Array<{ type: FieldType; label: string; icon: string }> = [
  { type: 'text', label: 'Text', icon: 'T' },
  { type: 'long_text', label: 'Long Text', icon: '≡' },
  { type: 'number', label: 'Number', icon: '#' },
  { type: 'currency', label: 'Currency', icon: '$' },
  { type: 'dropdown', label: 'Dropdown', icon: '▾' },
  { type: 'labels', label: 'Labels', icon: '⬡' },
  { type: 'date', label: 'Date', icon: '📅' },
  { type: 'person', label: 'Person', icon: '👤' },
  { type: 'checkbox', label: 'Checkbox', icon: '☑' },
  { type: 'rating', label: 'Rating', icon: '★' },
  { type: 'progress', label: 'Progress', icon: '%' },
  { type: 'url', label: 'URL', icon: '🔗' },
  { type: 'email', label: 'Email', icon: '@' },
  { type: 'phone', label: 'Phone', icon: '📞' },
  { type: 'formula', label: 'Formula', icon: 'f(x)' },
  { type: 'relationship', label: 'Relationship', icon: '⟷' },
];
