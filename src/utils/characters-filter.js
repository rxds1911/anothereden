// 角色列表的筛选与搜索（基于通用 filterRows 的角色版封装）
import { filterRows, hasActiveFilters } from './filter.js'

export function filterCharacters(list, filters = {}) {
  const {
    weapon = [],
    element = [],
    form = [],
    personality = [],
    lightShadow = [],
    gender = [],
    encounterType = [],
    query = ''
  } = filters
  return filterRows(list, {
    query,
    // nameVariants 为术语表里的全部名称（日文名 / 国际服译名 / 国服译名 / 别称），任何译名都能搜到
    searchFields: ['name', 'nameVariants', 'title', 'element', 'personality', 'sourceName', 'slug', 'englishName', 'roles', 'form'],
    filters: [
      { field: 'weapon', values: weapon },
      { field: 'element', values: element, arrayMatch: true },
      { field: 'form', values: form },
      { field: 'personality', values: personality, arrayMatch: true },
      { field: 'lightShadow', values: lightShadow },
      { field: 'gender', values: gender },
      { field: 'encounterType', values: encounterType }
    ]
  })
}

export function hasActiveCharacterFilters(filters = {}) {
  const {
    weapon = [],
    element = [],
    form = [],
    personality = [],
    lightShadow = [],
    gender = [],
    encounterType = [],
    query = ''
  } = filters
  return hasActiveFilters({
    query,
    filters: [
      { field: 'weapon', values: weapon },
      { field: 'element', values: element },
      { field: 'form', values: form },
      { field: 'personality', values: personality },
      { field: 'lightShadow', values: lightShadow },
      { field: 'gender', values: gender },
      { field: 'encounterType', values: encounterType }
    ]
  })
}
