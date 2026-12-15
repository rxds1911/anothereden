import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  elementOptions,
  formOptions,
  lightShadowOptions,
  weaponTypes,
  armorTypes,
  grastaTypes,
  storyEras,
  mapAreas,
  mapCategories,
  bookTypes,
  dungeonTypes,
  eventTypes,
  taskCategories,
  genderOptions,
  encounterTypes
} from '../src/data/config.js'
import { tierCharacters, legacyCharacters } from '../src/data/samples/characters.js'
import { sampleBattles } from '../src/data/samples/battle.js'
import { sampleWeapons } from '../src/data/samples/weapons.js'
import { sampleArmor } from '../src/data/samples/armor.js'
import { sampleBadges } from '../src/data/samples/badges.js'
import { sampleCats } from '../src/data/samples/cats.js'
import { sampleEvents } from '../src/data/samples/events.js'
import { sampleBookshelf } from '../src/data/samples/bookshelf.js'
import { getDiaryArea, sampleDiary } from '../src/data/samples/diary.js'
import { sampleMaps } from '../src/data/samples/maps.js'
import { sampleDungeons } from '../src/data/samples/dungeons.js'
import { sampleGrasta } from '../src/data/samples/grasta.js'
import { samplePartners } from '../src/data/samples/partner.js'
import { samplePartnerGlossary } from '../src/data/samples/partner-glossary.js'
import { samplePersonalWeapons } from '../src/data/samples/personal-weapons.js'
import { sampleReincarnation } from '../src/data/samples/reincarnation.js'

const projectRoot = process.cwd()
const characterNames = new Set(tierCharacters.map((c) => c.name))

function expectUniqueIds(list) {
  expect(new Set(list.map((x) => x.id)).size, 'ids are unique').toBe(list.length)
}

function expectRequiredStrings(list, fields) {
  for (const row of list) {
    for (const field of fields) {
      expect(typeof row[field], `${row.id || row.name}.${field}`).toBe('string')
      expect(row[field].trim(), `${row.id || row.name}.${field} is non-blank`).not.toBe('')
    }
  }
}

function expectFileExists(urlPath) {
  const file = resolve(projectRoot, 'public', urlPath.replace(/^\//, ''))
  expect(existsSync(file), `file exists: ${urlPath}`).toBe(true)
}

describe('sample data lists', () => {
  it('every sample list is a non-empty array', () => {
    const lists = [
      tierCharacters, sampleBattles, sampleWeapons, sampleArmor, sampleBadges,
      sampleCats, sampleEvents, sampleBookshelf, sampleDiary, sampleMaps,
      sampleDungeons, sampleGrasta, samplePartners, samplePersonalWeapons,
      sampleReincarnation
    ]
    for (const list of lists) {
      expect(Array.isArray(list)).toBe(true)
      expect(list.length).toBeGreaterThan(0)
    }
  })

  it('characters have unique ids and consistent enum fields', () => {
    expectUniqueIds(tierCharacters)
    expectRequiredStrings(tierCharacters, ['name', 'element', 'weapon', 'slug', 'form', 'lightShadow'])
    for (const c of tierCharacters) {
      for (const element of c.elements) expect(elementOptions).toContain(element)
      expect(weaponTypes).toContain(c.weapon)
      expect(formOptions).toContain(c.form)
      expect(lightShadowOptions).toContain(c.lightShadow)
      if (c.gender !== null) expect(genderOptions).toContain(c.gender)
      expect(encounterTypes).toContain(c.encounterType)
      expect(Array.isArray(c.personality)).toBe(true)
      if (c.slug !== 'uquaji') expect(c.personality.length).toBeGreaterThan(0)
      expect(c.personality.every((p) => typeof p === 'string' && p.trim() !== '')).toBe(true)
    }
  })

  it('characters use their official in-game personality lists', () => {
    const expected = {
      alde: [
        '主角', '天之指引', '采集', '新梦想过激团', '新时空超限流派', '龙',
        '巴路奥其', '普贤一刀流', '协奏联技', '阿卡迪亚', '魔剑'
      ],
      qian: ['东方', '普贤一刀流', '巳之国'],
      amy: ['铁匠铺', '料理', '灵媒体质', '复仇者'],
      riica: ['喜欢猫咪', '采矿', 'KMS公司', '机械'],
      sevyn: ['眼镜', 'IDA学园', '精灵对话', '失落实验室']
    }

    for (const [id, personalities] of Object.entries(expected)) {
      const character = tierCharacters.find((item) => item.id === id)
      expect(character, `${id} exists`).toBeTruthy()
      expect(character.personality, `${id} personality`).toEqual(personalities)
    }
  })

  it('characters define well-formed skills and star guide abilities', () => {
    for (const c of [...tierCharacters, ...legacyCharacters]) {
      expect(Array.isArray(c.skills)).toBe(true)
      for (const skill of c.skills) {
        expectRequiredStrings([skill], ['name', 'type', 'desc', 'skillType', 'level'])
        expect(typeof skill.cost).toBe('number')
      }
      if (c.starGuideAbilities?.awaken?.length) {
        expect(c.starGuideAbilities).toBeTruthy()
        expect(Array.isArray(c.starGuideAbilities.tenmei)).toBe(true)
        expect(c.starGuideAbilities.tenmei.length).toBeGreaterThan(0)
        expect(Array.isArray(c.starGuideAbilities.starSkills)).toBe(true)
        expect(Array.isArray(c.starGuideAbilities.awaken)).toBe(true)
        // 觉醒能力固定三个分类，每个分类一条：条件 + 初期效果 + 强化效果
        expect(c.starGuideAbilities.awaken.map((a) => a.category))
          .toEqual(['天冥能力', '星导爆裂强化', '获得能力'])
        for (const ability of c.starGuideAbilities.awaken) {
          expect(typeof ability.condition).toBe('string')
          expectRequiredStrings([ability], ['initialEffect', 'enhancedEffect'])
        }
      } else if (c.starGuideAbilities) {
        // Not-yet-released characters may still carry tenmei rows
        expect(Array.isArray(c.starGuideAbilities.tenmei)).toBe(true)
        expect(c.starGuideAbilities.tenmei.length).toBeGreaterThan(0)
      }
    }
  })

  it('retains detailed awakening guides for existing entries', () => {
    const guides = [...tierCharacters, ...legacyCharacters].filter(c => c.starGuideAbilities?.awaken?.length)
    expect(guides.map(c => c.id).sort()).toEqual(['alde', 'lika', 'saiwen'])
  })

  it('characters with artwork point at existing image files', () => {
    const withArt = tierCharacters.filter((c) => c.art)
    expect(withArt.length).toBeGreaterThan(0)
    for (const c of withArt) {
      expect(Object.keys(c.art).length).toBeGreaterThan(0)
      expect(Object.keys(c.art).length).toBeLessThanOrEqual(2)
      for (const urlPath of Object.values(c.art)) {
        expect(typeof urlPath).toBe('string')
        expectFileExists(urlPath)
      }
    }
  })

  it('weapons have unique ids, valid types and numeric stats', () => {
    expectUniqueIds(sampleWeapons)
    expectRequiredStrings(sampleWeapons, ['name', 'type', 'effect', 'source', 'condition'])
    for (const w of sampleWeapons) {
      expect(weaponTypes).toContain(w.type)
      expect(typeof w.equipLevel).toBe('number')
      expect(typeof w.atk).toBe('number')
      expect(typeof w.matk).toBe('number')
      if (w.character) {
        expect(characterNames, `${w.name} character exists`).toContain(w.character)
        expect(w.condition).toBe(w.character)
      }
    }
  })

  it('armor has unique ids, valid types and numeric stats', () => {
    expectUniqueIds(sampleArmor)
    expectRequiredStrings(sampleArmor, ['name', 'type', 'effect', 'source', 'condition'])
    for (const a of sampleArmor) {
      expect(armorTypes).toContain(a.type)
      expect(typeof a.equipLevel).toBe('number')
      expect(typeof a.def).toBe('number')
      expect(typeof a.mdef).toBe('number')
      if (a.character) expect(characterNames).toContain(a.character)
    }
  })

  it('badges have unique names and non-empty fields', () => {
    expect(new Set(sampleBadges.map((b) => b.name)).size).toBe(sampleBadges.length)
    expectRequiredStrings(sampleBadges, ['name', 'effect', 'source'])
  })

  it('battles have unique ids and valid task categories', () => {
    expectUniqueIds(sampleBattles)
    expectRequiredStrings(sampleBattles, ['slug', 'name', 'taskCategory'])
    for (const b of sampleBattles) {
      expect(taskCategories).toContain(b.taskCategory)
      expect(typeof b.isHiddenBoss).toBe('boolean')
      expect(b.isHiddenBoss).toBe(Boolean(b.reward && b.reward !== '无'))
      expect(b.sourceFiles.length).toBeGreaterThan(0)
    }
  })

  it('cats have unique ids and non-empty fields', () => {
    expectUniqueIds(sampleCats)
    expect(sampleCats).toHaveLength(203)
    expectRequiredStrings(sampleCats, ['name', 'home', 'gender', 'personality', 'sourceFile'])
    expect(new Set(sampleCats.map(cat => cat.sourceFile)).size).toBe(203)
    for (const [index, cat] of sampleCats.entries()) {
      expect(cat.id).toBe(index + 1)
      expectFileExists('/cats/cats-' + Math.floor(index / 35) + '.png')
    }
  })

  it('events have unique ids, valid types and existing screenshots', () => {
    expectUniqueIds(sampleEvents)
    expectRequiredStrings(sampleEvents, ['name', 'type', 'image', 'url'])
    for (const e of sampleEvents) {
      expect(eventTypes).toContain(e.type)
      expectFileExists(e.image)
    }
  })

  it('bookshelf entries have unique ids and valid types', () => {
    expectUniqueIds(sampleBookshelf)
    expectRequiredStrings(sampleBookshelf, ['name', 'type', 'bonus'])
    for (const b of sampleBookshelf) expect(bookTypes).toContain(b.type)
  })

  it('diary entries have unique ids and valid era/location values', () => {
    expectUniqueIds(sampleDiary)
    expect(sampleDiary).toHaveLength(74)
    expectRequiredStrings(sampleDiary, ['name', 'era', 'location', 'area'])
    for (const d of sampleDiary) {
      expect(storyEras).toContain(d.era)
      expect(mapAreas).toContain(d.area)
      expect(typeof d.sort).toBe('number')
      expect(d.sourceRow).toBeGreaterThanOrEqual(2)
    }
    expect(sampleDiary.filter((d) => d.area === '米古尼娜大陆')).toHaveLength(40)
    expect(sampleDiary.filter((d) => d.area === '冥峡界')).toHaveLength(3)
    expect(sampleDiary.filter((d) => d.area === '嘉路雷亚大陆')).toHaveLength(31)
    expect(getDiaryArea(2)).toBe('米古尼娜大陆')
    expect(getDiaryArea(42)).toBe('冥峡界')
    expect(getDiaryArea(1)).toBe('')
    expect(getDiaryArea(76)).toBe('')
  })

  it('maps have unique ids and valid era/area/category values', () => {
    expectUniqueIds(sampleMaps)
    expectRequiredStrings(sampleMaps, ['name', 'era', 'area', 'category'])
    for (const m of sampleMaps) {
      expect(storyEras).toContain(m.era)
      expect(mapAreas).toContain(m.area)
      expect(mapCategories).toContain(m.category)
    }
  })

  it('dungeons have unique ids, valid types, difficulties and rewards', () => {
    expectUniqueIds(sampleDungeons)
    expectRequiredStrings(sampleDungeons, ['name', 'type', 'recLevel', 'reward', 'memoryBook'])
    for (const d of sampleDungeons) {
      expect(dungeonTypes).toContain(d.type)
      expect(['天', '冥', '天冥']).toContain(d.reward)
      expect(Array.isArray(d.difficulties)).toBe(true)
      expect(d.difficulties.length).toBeGreaterThan(0)
      expect(d.difficulties.every((x) => typeof x === 'string')).toBe(true)
    }
  })

  it('grasta has unique ids and valid types', () => {
    expectUniqueIds(sampleGrasta)
    expectRequiredStrings(sampleGrasta, ['name', 'type', 'ability', 'condition', 'effect', 'source'])
    for (const g of sampleGrasta) expect(grastaTypes).toContain(g.type)
  })

  it('partners have unique ids and rarities in 3-5 star range', () => {
    expectUniqueIds(samplePartners)
    expectRequiredStrings(samplePartners, ['name', 'rarity', 'slug'])
    expect(samplePartners).toHaveLength(24)
    expect(samplePartners.every(p => p.source === null)).toBe(true)
    for (const p of samplePartners) expect(p.rarity).toMatch(/^[3-5]星$/)
  })

  it('partner glossary entries are complete and keep alternate forms as separate rows', () => {
    expectUniqueIds(samplePartnerGlossary)
    expect(samplePartnerGlossary).toHaveLength(26)
    expectRequiredStrings(samplePartnerGlossary, ['jpName', 'cnName'])

    const lilisForms = samplePartnerGlossary.filter((entry) => entry.jpName === 'ライリス')
    expect(lilisForms.map((entry) => entry.cnName)).toEqual([
      '莱利斯(攻击型)',
      '莱利斯(防御型)',
      '莱利斯(回复型)'
    ])
  })

  it('personal weapons reference known characters and valid tabs', () => {
    expectUniqueIds(samplePersonalWeapons)
    expectRequiredStrings(samplePersonalWeapons, ['name', 'character', 'tab', 'effect'])
    for (const w of samplePersonalWeapons) {
      expect(['结果', '显现']).toContain(w.tab)
      expect(characterNames).toContain(w.character)
    }
  })

  it('reincarnation trials have unique ids, valid difficulties and existing images', () => {
    expectUniqueIds(sampleReincarnation)
    expectRequiredStrings(sampleReincarnation, ['name', 'difficulty', 'image'])
    for (const r of sampleReincarnation) {
      expect(['Normal', 'Extreme']).toContain(r.difficulty)
      expectFileExists(r.image)
    }
  })
})
