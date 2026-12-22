// Legacy automatically generated references are never shown as document numbers.
const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
export const editableDocumentNumber = (value?: string | null) => value && !uuid.test(value) ? value.trim() : ''
export const documentNumber = (value?: string | null) => editableDocumentNumber(value) || 'Sin número'
export function requireDocumentNumber(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 50 || uuid.test(value)) throw new Error('Introduce un número de documento de entre 1 y 50 caracteres.')
  return value.trim()
}
