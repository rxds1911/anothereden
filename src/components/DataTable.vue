<template>
  <div class="char-list">
    <!-- Sort Bar -->
    <div class="char-list-toolbar" v-if="columns.some(c => c.sortable)">
      <span class="sort-label">排序</span>
      <span v-for="col in columns.filter(c => c.sortable)" :key="col.key"
        class="sort-btn" :class="{ active: sortKey === col.key, asc: sortKey === col.key && sortDir === 'asc', desc: sortKey === col.key && sortDir === 'desc' }"
        @click="toggleSort(col.key)">
        {{ col.label }}
        <span class="sort-arrow" v-if="sortKey === col.key">{{ sortDir === 'asc' ? '↑' : '↓' }}</span>
      </span>
      <span v-if="hasActiveFilters" class="sort-clear-all" @click="$emit('clear-filters')">
        清除筛选
      </span>
    </div>

    <!-- Empty State -->
    <div v-if="sortedData.length === 0" class="char-list-empty">
      <div class="char-list-empty-icon">🔍</div>
      <div class="char-list-empty-text">{{ emptyText }}</div>
      <div class="char-list-empty-hint">试试调整筛选条件或搜索关键词</div>
    </div>

    <!-- Cards (character mode) -->
    <div v-for="(row, i) in visibleRows" :key="row.id || i" v-if="hasPersonality" class="char-card"
        :class="{ 'is-static': !rowClickable(row) }"
        @click="rowClickable(row) && $emit('row-click', row)" :style="{ animationDelay: (Math.min(i, 10) * 0.03) + 's' }">
      <img v-if="row.avatar" class="char-card-avatar" :src="row.avatar" alt="" loading="lazy" />
      <div v-else class="char-card-avatar">{{ (row.name || '?')[0] }}</div>
      <div class="char-card-body">
        <div class="char-card-top">
          <span class="char-card-name">{{ row.name }}</span>
          <span class="char-card-form">{{ row.form || '-' }}</span>
        </div>
        <div class="char-card-tags">
          <span v-for="element in row.elements || [row.element]" :key="element" class="char-card-tag" :class="'tag-' + element">{{ element }}</span>
          <span class="char-card-tag tag-weapon">{{ row.weapon }}</span>
          <span class="ls-icon" :class="'ls-icon--' + row.lightShadow">{{ row.lightShadow }}</span>
        </div>
        <div class="char-card-personality" v-if="row.personality && row.personality.length">
          <span v-for="p in row.personality.slice(0, 4)" :key="p" class="char-card-pers">{{ p }}</span>
          <span v-if="row.personality.length > 4" class="char-card-pers-more">+{{ row.personality.length - 4 }}</span>
        </div>
      </div>
      <div v-if="rowClickable(row)" class="char-card-arrow">›</div>
    </div>
    <!-- Card mode (generic data) -->
    <div v-if="!hasPersonality" class="char-list">
      <div v-for="(row, i) in visibleRows" :key="row.id || i" class="char-card"
        :class="{ 'is-static': !rowClickable(row) }"
        @click="rowClickable(row) && $emit('row-click', row)" :style="{ animationDelay: (i * 0.03) + 's' }">
        <slot name="avatar" :row="row"></slot>
        <div v-if="!$slots.avatar && showAvatar" class="char-card-avatar" :style="{ background: row.isHiddenBoss ? 'linear-gradient(135deg, #c0392b, #e74c3c)' : 'linear-gradient(135deg, #c8a84e, #e8c96e)', fontSize: '1.2rem' }">{{ row.icon || (showId ? '#' + row.id : ((row[avatarKey] || '?')[0])) }}</div>
        <img v-if="row.image" class="generic-card-image" :src="row.image" :alt="row.name" />
        <div class="char-card-body">
          <div class="char-card-top">
            <span class="char-card-name">{{ showId ? '#' + row.id + ' ' + row.name : row.name }}</span>
            <span v-if="badgeKey && row[badgeKey]" class="event-type-badge">{{ row[badgeKey] }}</span>
            <span v-if="row.difficulty" class="difficulty-badge" :class="'difficulty-badge--' + difficultyKey(row.difficulty)">{{ row.difficulty }}</span>
            <template v-if="row.difficulties && row.difficulties.length">
              <span v-for="d in row.difficulties" :key="d" class="difficulty-badge" :class="'difficulty-badge--' + difficultyKey(d)">{{ d }}</span>
            </template>
            <span v-if="row.character && row.name" class="task-category-badge">{{ row.character }}</span>
            <span v-if="row.isHiddenBoss" class="hidden-boss-badge">隐王</span>
            <span v-if="row.taskCategory" class="task-category-badge">{{ row.taskCategory }}</span>
          </div>
          <div class="generic-card-detail" :class="{ 'two-col': twoColumnDetail }">
            <template v-for="col in detailColumns(row)" :key="col.key">
              <div class="generic-card-row" :class="{ 'generic-card-row--full': col.full }" v-if="col.value !== undefined && col.value !== null && col.value !== ''">
                <span class="generic-card-label">{{ col.label }}</span>
                <span class="generic-card-value ls-value" v-if="col.ls">
                  <span v-for="c in splitChars(col.value)" :key="c" class="ls-icon" :class="'ls-icon--' + c">{{ c }}</span>
                </span>
                <span class="generic-card-value tags-value" v-if="col.tag && !col.ls">
                  <span v-for="t in splitValue(col.value)" :key="t" class="tag" :class="'tag-' + t">{{ t }}</span>
                </span>
                <span class="generic-card-value" v-if="!col.ls && !col.tag">{{ col.value }}</span>
              </div>
            </template>
          </div>
        </div>
        <div v-if="rowClickable(row)" class="char-card-arrow">›</div>
      </div>
    </div>
    <PaginationBar v-if="paginated" :current-page="currentPage" :total-pages="totalPages"
      :total-items="sortedData.length" :page-size="pageSize" @update:current-page="changePage" />
  </div>
</template>

<script>
import PaginationBar from './Pagination.vue'
import { listPageSize } from '../data/config.js'

export default {
  components: { PaginationBar },
  data() { return { currentPage: 1, pageSize: listPageSize } },
  watch: {
    sortedData() { this.currentPage = 1 }
  },
  name: "DataTable",
  props: {
    columns: Array,
    paginated: Boolean,
    rowClickable: { type: Function, default: () => true },
    data: { type: Array, default: () => [] },
    sortKey: String,
    sortDir: String,
    hasActiveFilters: { type: Boolean, default: false },
    emptyText: { type: String, default: "没有找到符合条件的战斗" },
    showId: { type: Boolean, default: true },
    showAvatar: { type: Boolean, default: true },
    avatarKey: { type: String, default: "name" },
    badgeKey: { type: String, default: "" },
    twoColumnDetail: { type: Boolean, default: false }
  },
  emits: ["update:sortKey", "update:sortDir", "row-click", "clear-filters"],
  computed: {
    totalPages() {
      return Math.ceil(this.sortedData.length / this.pageSize)
    },
    visibleRows() {
      if (!this.paginated) return this.sortedData
      const start = (this.currentPage - 1) * this.pageSize
      return this.sortedData.slice(start, start + this.pageSize)
    },
    hasPersonality() {
      return this.data.length > 0 && Array.isArray(this.data[0].personality)
    },
    sortedData() {
      if (!this.sortKey) return this.data
      const arr = [...this.data]
      arr.sort((a, b) => {
        const va = (a[this.sortKey] || "").toString()
        const vb = (b[this.sortKey] || "").toString()
        return this.sortDir === "asc" ? va.localeCompare(vb, "zh-CN") : vb.localeCompare(va, "zh-CN")
      })
      return arr
    }
  },
  methods: {
    changePage(page) {
      this.currentPage = page
      this.$nextTick(() => this.$el.scrollIntoView?.({ block: 'start' }))
    },
    splitChars(value) {
      return Array.from(String(value))
    },
    difficultyKey(value) {
      return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-')
    },
    splitValue(value) {
      return String(value).split(/[、,，/]/).map(s => s.trim()).filter(Boolean)
    },
    detailColumns(row) {
      const cols = this.columns
        .filter(c => c.key !== "name" && c.key !== "id")
        .map(c => ({ key: c.key, label: c.label, value: c.format ? c.format(row[c.key], row) : row[c.key], tag: c.tag, ls: c.ls }))
        .filter(d => d.value !== undefined && d.value !== null && d.value !== '')
      if (this.twoColumnDetail && cols.length % 2 === 1) {
        cols[cols.length - 1].full = true
      }
      return cols
    },
    toggleSort(key) {
      if (this.sortKey === key) {
        const next = this.sortDir === "asc" ? "desc" : this.sortDir === "desc" ? "" : "asc"
        this.$emit("update:sortDir", next)
        if (!next) this.$emit("update:sortKey", "")
      } else {
        this.$emit("update:sortKey", key)
        this.$emit("update:sortDir", "asc")
      }
    }
  }
}
</script>


