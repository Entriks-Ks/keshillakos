import assert from 'node:assert/strict'
import test from 'node:test'
import type { AuthUser } from '../src/middleware/auth'
import { ANONYMOUS_AUTHOR_NAME, canPostAnonymously, toPublicAuthored } from '../src/services/communityPrivacy'

const viewer = (uid: string, extra: Partial<AuthUser> = {}) =>
  ({ uid, role: 'user', roles: ['user'], activeContext: 'user', ...extra }) as AuthUser

const anonymousPost = {
  authorUid: 'author-1',
  authorName: 'Arta Krasniqi',
  authorRole: 'user',
  authorPhoto: 'https://cdn/photo.jpg',
  anonymous: true,
  title: 'Pyetje për divorcin',
}

test('anonymous items hide name, photo and uid from guests and other members', () => {
  for (const who of [undefined, viewer('someone-else')]) {
    const result = toPublicAuthored(anonymousPost, who)
    assert.equal(result.authorUid, '')
    assert.equal(result.authorName, ANONYMOUS_AUTHOR_NAME)
    assert.equal(result.authorPhoto, '')
    assert.equal(result.anonymous, true)
    assert.equal(result.isMine, false)
    assert.equal(result.title, anonymousPost.title)
  }
})

test('the author still sees the item as theirs, without the server leaking their name back', () => {
  const result = toPublicAuthored(anonymousPost, viewer('author-1'))
  assert.equal(result.isMine, true)
  assert.equal(result.authorName, ANONYMOUS_AUTHOR_NAME)
})

test('admins see the real author for moderation', () => {
  const result = toPublicAuthored(anonymousPost, viewer('admin-1', { role: 'admin', roles: ['admin'] }))
  assert.equal(result.authorUid, 'author-1')
  assert.equal(result.authorName, 'Arta Krasniqi')
})

test('public items are unchanged apart from the flags', () => {
  const result = toPublicAuthored({ ...anonymousPost, anonymous: false }, viewer('author-1'))
  assert.equal(result.authorName, 'Arta Krasniqi')
  assert.equal(result.authorUid, 'author-1')
  assert.equal(result.isMine, true)
})

test('only regular members may post anonymously', () => {
  assert.equal(canPostAnonymously(viewer('u')), true)
  assert.equal(canPostAnonymously(viewer('p', { role: 'provider', roles: ['user', 'provider'], activeContext: 'provider' })), false)
  assert.equal(canPostAnonymously(viewer('c', { role: 'company', roles: ['company'], activeContext: 'company' })), false)
})
