import { describe, expect, it, vi } from 'vitest'

import sk from '@/locales/sk'
import { forbiddenOperationError, httpError, validationError } from '@/test/support/fakeDam'

/*
 * The text a failed upload leaves on its row and shows in its alert.
 * The one forbidden operation case below has its own text.
 */

vi.mock('@/shared/apiClients/damClient', () => ({ damClient: vi.fn() }))

const load = async () => {
  vi.resetModules()
  const { i18n } = await import('@/plugins/i18n')
  // The fresh modules hold a fresh i18n, without the messages the test setup loaded.
  i18n.global.setLocaleMessage('sk', sk)
  i18n.global.mergeLocaleMessage('sk', {
    error: { apiForbiddenOperation: { licence_manual_upload_disabled: 'This licence takes no manual uploads.' } },
  } as never)

  return (await import('@/domains/coreDam/shared/services/upload/uploadService')).resolveUploadErrorMessage
}

describe('the message of a failed upload', () => {
  it('is the text of the operation the server refused, where there is one', async () => {
    const message = await load()

    expect(message(forbiddenOperationError('licence_manual_upload_disabled'))).toBe(
      'This licence takes no manual uploads.'
    )
  })

  it('is a general text for a refused operation that has none', async () => {
    const message = await load()

    // The library's text.
    expect(message(forbiddenOperationError('something_new'))).toBe(
      'Nastala neznáma chyba. V prípade potreby kontaktujte administrátora.'
    )
  })

  it('names each field the server found wrong, one to a line', async () => {
    const message = await load()

    expect(message(validationError({ size: ['error_field_invalid'] }))).toBe(sk.system.uploadErrors.size)
    expect(
      message(
        validationError({
          size: ['error_field_invalid'],
          offset: ['error_field_invalid'],
          mimeType: ['error_field_invalid'],
          checksum: ['error_field_empty', 'error_field_invalid'],
        })
      )
    ).toBe(
      [
        sk.system.uploadErrors.size,
        sk.system.uploadErrors.offset,
        sk.system.uploadErrors.mimeType,
        // A field the upload has no text for is named as the server names it, with what was wrong.
        sk.system.uploadErrors.systemError + ': checksum - error_field_empty,error_field_invalid',
      ].join('\n')
    )
  })

  it('is the unknown-error text for a validation answer that names no field', async () => {
    const message = await load()

    expect(message(validationError({}))).toBe(sk.system.uploadErrors.unknownError)
  })

  it.each([
    ['a server error', httpError(500, { error: 'internal' })],
    ['a 422 of another kind', httpError(422, { error: 'something_else' })],
    ['a request that never got an answer', new Error('Network Error')],
    ['a rejection with no reason', undefined],
    ['a rejection with a bare text', 'Unable to upload chunk, max tries exceeded'],
  ])('is the unknown-error text for anything else: %s', async (_name, error) => {
    const message = await load()

    expect(message(error)).toBe(sk.system.uploadErrors.unknownError)
  })
})
