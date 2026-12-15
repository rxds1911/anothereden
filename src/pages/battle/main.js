import { createApp } from "vue"
import AppSidebar from "../../components/AppSidebar.vue"
import SearchBar from "../../components/SearchBar.vue"
import DataTable from "../../components/DataTable.vue"
import PaginationBar from '../../components/Pagination.vue'
import { hiddenBossFilterLabel, listPageSize, taskCategories } from '../../data/config.js'
import { filterRows } from '../../utils/filter.js'
import "../../assets/styles/variables.css"
import "../../assets/styles/reset.css"
import "../../assets/styles/layout.css"
import "../../assets/styles/sidebar.css"
import "../../assets/styles/table.css"


const columns = [{ label: '编号', key: 'id', sortable: false }, { label: '名称', key: 'name', sortable: false }, { label: '开始条件', key: 'startCondition', sortable: false }, { label: '追加情报', key: 'note', sortable: false, format: value => value || '无' }, { label: '出现地域', key: 'location', sortable: false }, { label: '报酬', key: 'reward', sortable: false, format: value => value ?? '暂未收录' }]

import { catalogLoader } from '../../utils/catalog-loader.js'
import { battleAvatar, loadBattles } from '../../services/battle-content.js'

export function createBattleAppOptions({ loader = loadBattles } = {}) {
  return {
    components: { AppSidebar, SearchBar, DataTable, PaginationBar },
    mixins: [catalogLoader(loader)],
    data() {
      return { currentPage: 1, pageSize: listPageSize, entries: [], searchQuery: "", onlyHiddenBosses: false, filterCategory: "", columns, hiddenBossFilterLabel, taskCategories, sidebarOpen: window.innerWidth > 768 }
    },
    watch: {
      filteredData() { this.currentPage = 1 }
    },
    computed: {
      totalPages() {
        return Math.max(1, Math.ceil(this.filteredData.length / this.pageSize))
      },
      paginatedData() {
        const start = (this.currentPage - 1) * this.pageSize
        return this.filteredData.slice(start, start + this.pageSize)
      },
      sortedEntries() {
        return [...this.entries].sort((a, b) => b.id - a.id)
      },
      filteredData() {
        return filterRows(this.sortedEntries, {
          filters: [
            { field: 'taskCategory', values: this.filterCategory ? [this.filterCategory] : [] },
            { field: 'isHiddenBoss', values: this.onlyHiddenBosses ? [true] : [] }
          ],
          searchFields: ['id', 'name', 'startCondition', 'location', 'reward', 'note', 'taskCategory'],
          query: this.searchQuery
        })
      }
    },
    methods: {
      battleAvatar,
      changePage(page) {
        this.currentPage = page
        this.$nextTick(() => this.$refs.list?.$el?.scrollIntoView?.({ block: 'start' }))
      },
      toggleSidebar() { this.sidebarOpen = !this.sidebarOpen },
      goToDetail(row) { window.location.href = "../battle-detail/index.html?id=" + encodeURIComponent(row.slug) }
    }
  }
}

if (document.getElementById('app')) createApp(createBattleAppOptions()).mount('#app')
