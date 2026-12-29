import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { menuLibrary } from '../src/features/menu-library/catalog.ts'
import { libraryImageFile } from '../src/features/menu-library/libraryFile.ts'
import { assetPath, imageExtension, uploadMenuImage } from '../src/features/admin/adminData.ts'

test('library contains 117 unique optimized assets, grouped and served without tenant authority', async () => {
  assert.equal(menuLibrary.length, 117)
  assert.equal(new Set(menuLibrary.map(x => x.id)).size, 117)
  assert.equal(menuLibrary.some(x => x.id === 'bebidas-cerveza-botella'), false)
  assert.deepEqual([...new Set(menuLibrary.map(x => x.group))].sort(), ['Bebidas', 'Comidas', 'Postres'])
  for (const image of menuLibrary) {
    assert.match(image.url, /^\/menu-library\/[a-z0-9-]+\.webp$/)
    const bytes = await fs.readFile(new URL(`../public${image.url}`, import.meta.url))
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
    assert.ok(bytes.length < 150000)
  }
})

test('library rejects unlisted paths, missing/invalid responses and network failures before upload', async () => {
  let calls = 0
  await assert.rejects(libraryImageFile('https://untrusted.test/x.webp', async () => { calls++; throw Error() }))
  assert.equal(calls, 0)
  for (const response of [new Response('', { status: 404 }), new Response('html', { headers: { 'Content-Type': 'text/html' } }), new Response('', { headers: { 'Content-Type': 'image/webp' } })]) {
    await assert.rejects(libraryImageFile(menuLibrary[0].id, async () => response))
  }
  await assert.rejects(libraryImageFile(menuLibrary[0].id, async () => { throw Error('offline') }))
})

test('a selected library image uses the same new tenant path and non-overwrite upload as a personal photo', async () => {
  const image = menuLibrary[0]
  const file = await libraryImageFile(image.id, async (url, options) => {
    assert.equal(url, image.url); assert.equal(options.redirect, 'error'); assert.ok(options.signal)
    return new Response(await fs.readFile(new URL(`../public${image.url}`, import.meta.url)), { headers: { 'Content-Type': 'image/webp' } })
  })
  assert.equal(imageExtension(file), 'webp')
  const businessId = 'a11a0000-0000-4000-8000-000000000001'
  let seen
  const client = { storage: { from: bucket => ({ upload: async (path, body, options) => { seen = { bucket, path, body, options }; return { data: { path }, error: null } } }) } }
  const result = await uploadMenuImage(client, businessId, 'admin-user', file)
  assert.equal(seen.bucket, 'menu-images'); assert.equal(seen.options.upsert, false)
  assert.equal(seen.options.contentType, 'image/webp'); assert.equal(seen.body, file)
  assert.equal(result.businessId, businessId); assert.equal(result.userId, 'admin-user')
  assert.match(result.path, new RegExp(`^${businessId}/[0-9a-f-]{36}\\.webp$`))
  assert.notEqual(result.path, assetPath(businessId, 'webp'))
})
