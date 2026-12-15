import { describe, expect, it } from 'vitest'
import {
  elementOptions,
  formOptions,
  lightShadowOptions,
  genderOptions,
  personalityOptions,
  personalityGroups,
  encounterTypes,
  taskCategories,
  weaponTypes,
  armorTypes,
  grastaTypes,
  storyEras,
  mapAreas,
  mapCategories,
  nameDisplayModes,
  defaultNameDisplayMode,
  bookTypes,
  dungeonTypes,
  eventTypes,
  vowOptions,
  listPageSize
} from '../src/data/config.js'

const optionSets = {
  elementOptions,
  formOptions,
  lightShadowOptions,
  genderOptions,
  personalityOptions,
  encounterTypes,
  taskCategories,
  weaponTypes,
  armorTypes,
  grastaTypes,
  storyEras,
  mapAreas,
  mapCategories,
  bookTypes,
  dungeonTypes,
  eventTypes,
  vowOptions
}

describe('config option lists', () => {
  it('every list is a non-empty array of unique non-blank strings', () => {
    for (const [name, list] of Object.entries(optionSets)) {
      expect(Array.isArray(list), `${name} is an array`).toBe(true)
      expect(list.length, `${name} is not empty`).toBeGreaterThan(0)
      expect(new Set(list).size, `${name} has no duplicates`).toBe(list.length)
      expect(list.every((v) => typeof v === 'string' && v.trim() !== ''), `${name} has no blank entries`).toBe(true)
    }
  })

  it('keeps the expected core values', () => {
    expect(elementOptions).toEqual(['火', '水', '风', '地', '无', '阴', '雷', '晶'])
    expect(formOptions).toEqual(['NS', 'AS', 'ES', 'AC', 'AC AS'])
    expect(lightShadowOptions).toEqual(['天', '冥'])
    expect(genderOptions).toEqual(['男性', '女性', '不明'])
    expect(personalityOptions).toHaveLength(96)
    expect(personalityOptions[0]).toBe('东方')
    expect(personalityOptions).toContain('主角')
    expect(personalityOptions).not.toContain('剑')
    expect(personalityOptions).not.toContain('火')
    expect(encounterTypes).toEqual(['剧情', '梦见'])
    expect(weaponTypes).toEqual(['杖', '剑', '刀', '斧', '枪', '弓', '拳', '锤'])
    expect(armorTypes).toEqual(['手环', '项链', '戒指'])
    expect(grastaTypes).toEqual(['攻击', '生命', '支援', '特殊'])
    expect(storyEras).toEqual(['现代', '未来', '古代', '次元夹缝', '虚时层'])
    expect(mapCategories).toEqual(['城镇·村庄', '野外·迷宫', '异时层'])
  })

  it('offers the three glossary name display modes', () => {
    expect(nameDisplayModes.map((m) => m.key)).toEqual(['internationalName', 'cnName', 'jpName'])
    expect(nameDisplayModes.map((m) => m.label)).toEqual(['国际服译名', '国服译名', '日文名'])
    expect(nameDisplayModes.some((m) => m.key === defaultNameDisplayMode)).toBe(true)
  })

  it('exposes every configured area for maps/diary data', () => {
    expect(mapAreas).toEqual([
      '席尔贝利亚大陆', '米古尼娜大陆', '嘉路雷亚大陆', '幻象界', '冥峡界',
      '蚀时领域', '石华人世界', '猫人世界', '机人世界'
    ])
  })

  it('keeps category lists relevant to their sections', () => {
    // 邂逅 is unique to events; every other event type is also a dungeon type
    expect(eventTypes.filter((t) => t !== '邂逅').every((t) => dungeonTypes.includes(t))).toBe(true)
    expect(eventTypes).toContain('邂逅')
    expect(vowOptions.length).toBeGreaterThanOrEqual(4)
    expect(bookTypes).toContain('主线剧情第1部')
    expect(taskCategories).toContain('主线第1部')
    expect(listPageSize).toBe(12)
  })

  it('places 宿命 right after FFIX in the activities group', () => {
    const activities = personalityGroups.find((group) => group.key === 'activities')

    expect(activities.options).toContain('FFIX')
    expect(activities.options).toContain('宿命')
    const ffIndex = activities.options.indexOf('FFIX')
    expect(activities.options[ffIndex + 1]).toBe('宿命')
  })

  it('groups all 96 personalities without duplicates', () => {
    expect(personalityGroups).toHaveLength(8)
    for (const group of personalityGroups) {
      expect(group.key).not.toBe('')
      expect(group.label).not.toBe('')
      expect(group.options.length).toBeGreaterThan(0)
    }

    const flattened = personalityGroups.flatMap((group) => group.options)
    expect(flattened).toEqual(personalityOptions)
    expect(flattened).toHaveLength(96)
    expect(new Set(flattened).size).toBe(96)
  })
})
