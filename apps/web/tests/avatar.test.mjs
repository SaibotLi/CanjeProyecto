import test from 'node:test'
import assert from 'node:assert/strict'
import { avatarPath, avatarMaxBytes, prepareAvatar, uploadAvatar, removeAvatar } from '../src/features/auth/avatarData.ts'

test('avatar rejects unsupported formats and oversized input before decoding', async () => {
  await assert.rejects(prepareAvatar(new File(['<svg/>'], 'avatar.svg', { type: 'image/svg+xml' })), /JPG, PNG o WebP/)
  await assert.rejects(prepareAvatar(new File([new Uint8Array(avatarMaxBytes + 1)], 'avatar.png', { type: 'image/png' })), /2 MB/)
  await assert.rejects(prepareAvatar(new File([], 'empty.png', { type: 'image/png' })), /2 MB/)
})
test('avatar writes only its own fixed object, with bounded replacement and exact deletion', async () => {
  const calls = []
  const client = { storage: { from(bucket) { assert.equal(bucket, 'user-avatars'); return {
    async upload(...args) { calls.push(['upload', ...args]); return { error: null } },
    async remove(...args) { calls.push(['remove', ...args]); return { error: null } },
  } } } }
  const blob = new Blob(['webp'], { type: 'image/webp' })
  await uploadAvatar(client, 'user-a', blob)
  await removeAvatar(client, 'user-a')
  assert.equal(avatarPath('user-a'), 'user-a/avatar.webp')
  assert.deepEqual(calls, [['upload', 'user-a/avatar.webp', blob, { upsert: true, contentType: 'image/webp', cacheControl: '0' }], ['remove', ['user-a/avatar.webp']]])
})
test('failed storage writes surface errors instead of reporting success', async () => {
  const client = { storage: { from() { return { upload: async () => ({ error: {} }), remove: async () => ({ error: {} }) } } } }
  await assert.rejects(uploadAvatar(client, 'user-a', new Blob()), /guardar tu foto/)
  await assert.rejects(removeAvatar(client, 'user-a'), /eliminar tu foto/)
})
