// File content is optional. The identity, display name and document metadata are required.
export const isTemplateRecord = t =>
  !!t && typeof t.id === 'string' && typeof t.name === 'string' && !!t.meta && typeof t.meta === 'object'
