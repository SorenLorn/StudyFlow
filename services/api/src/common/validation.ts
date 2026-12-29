import type { ValidationError } from 'class-validator';

function collectErrors(
  errors: ValidationError[],
  parentPath: string,
  fields: Record<string, string[]>
): void {
  for (const error of errors) {
    const path = parentPath ? `${parentPath}.${error.property}` : error.property;
    const messages = error.constraints ? Object.values(error.constraints) : [];
    if (messages.length > 0) {
      fields[path] = [...(fields[path] ?? []), ...messages];
    }
    if (error.children && error.children.length > 0) {
      collectErrors(error.children, path, fields);
    }
  }
}

/** Flattens class-validator errors into a `{ field: [messages] }` map. */
export function flattenValidationErrors(errors: ValidationError[]): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  collectErrors(errors, '', fields);
  return fields;
}
