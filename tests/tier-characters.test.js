import { expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import characterIndex from '../src/data/samples/tier-index.json'
import rows from '../src/data/samples/tier-characters.json'
import translations from '../src/data/samples/tier-terms.json'
import { tierCharacters, sampleCharacters, otherCharacterForms } from '../src/data/samples/characters.js'
import { personalityOptions } from '../src/data/config.js'
import { filterCharacters } from '../src/utils/characters-filter.js'

it('matches every source form to its local images and alternate forms', () => {
  expect(rows).toHaveLength(325)
  expect(characterIndex).toEqual(rows.map(row => row.slug))
  expect(tierCharacters.map(c => c.slug)).toEqual(rows.map(row => row.slug))
  const forms = new Map(tierCharacters.map(c => [c.slug, c.form]))
  expect(forms.size).toBe(325)
  for (const [index, character] of tierCharacters.entries()) {
    const row = rows[index]
    expect(character.sort).toBe(row.order)
    expect(character.form).toBe(row.style)
    expect(character.elements).toEqual(row.elements.map(key =>
      translations.terms.elements[key[0].toUpperCase() + key.slice(1)]))
    expect(character.personality.every(p => personalityOptions.includes(p))).toBe(true)
    expect(character.classTomes.map(t => t.drops.length)).toEqual(row.classTomes.map(t => t.dropsFrom.length))
    expect(character.versions.map(v => v.slug)).toEqual(row.otherVersions.map(v => v.slug))
    for (const version of character.versions) expect(forms.get(version.slug)).toBe(version.form)
    expect(character.avatar).toBe('/characters/' + row.slug + '/portrait.webp')
    expect(character.art.fiveStar).toBe('/characters/' + row.slug + '/rank5.webp')
    for (const path of [character.avatar, character.art.fiveStar]) {
      expect(existsSync(resolve('public', path.slice(1))), path).toBe(true)
    }
  }
})

it('fills the existing detail field with each tome and its own drops', () => {
  const details = new Map(tierCharacters.map(c => [c.slug, c.tomeDrop]))
  expect(details.get('ewan')).toBe('经纪人之书：次元战舰（VH）')
  expect(details.get('ewan-as')).toBe('诅咒探索者的异节（掉落地点未收录）')
  for (const c of tierCharacters) {
    for (const book of c.classTomes) {
      expect(c.tomeDrop).toContain(book.name + '：' + (book.drops.join('、') || '掉落地点未收录'))
    }
    if (c.styleChangeTome) expect(c.tomeDrop).toContain(c.styleChangeTome)
    if (!c.classTomes.length && !c.styleChangeTome) expect(c.tomeDrop).toBe('暂无资料')
  }
})

it('links forms in both directions, including legacy IDs and one-way source links', () => {
  const links = new Map(sampleCharacters.map(c => [c.id, otherCharacterForms(c.id)]))
  expect(links.get('ewan')).toEqual([{ id: 'ewan-as', form: 'AS' }])
  expect(links.get('akane-as')).toContainEqual({ id: 'qian', form: 'NS' })
  expect(links.get('amy')).toContainEqual({ id: 'aimi', form: 'AS' })
  expect(links.get('hozuki')).toContainEqual({ id: 'hozuki-ac-as', form: 'AC AS' })
  for (const [id, forms] of links) {
    const current = tierCharacters.find(c => c.slug === id)?.id || id
    for (const target of forms) {
      expect(target.id).not.toBe(current)
      expect(links.get(target.id).map(v => v.id)).toContain(current)
    }
  }
})

it('finds secondary elements and combined styles', () => {
  for (const element of ['火', '水']) {
    expect(filterCharacters(tierCharacters, { element: [element], query: 'aisha' }).map(c => c.slug)).toContain('aisha')
  }
  expect(filterCharacters(tierCharacters, { form: ['AC AS'] })).toHaveLength(11)
})
