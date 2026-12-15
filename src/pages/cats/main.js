import { catalogLoader } from '../../utils/catalog-loader.js'
import { createApp } from 'vue'
import AppSidebar from '../../components/AppSidebar.vue'
import SearchBar from '../../components/SearchBar.vue'
import DataTable from '../../components/DataTable.vue'
import PaginationBar from '../../components/Pagination.vue'
import { loadCats, catSnapshot } from '../../services/catalog-content.js'
import { catGenders, catPersonalities, listPageSize } from '../../data/config.js'
import { filterRows } from '../../utils/filter.js'
import '../../assets/styles/variables.css'
import '../../assets/styles/reset.css'
import '../../assets/styles/layout.css'
import '../../assets/styles/sidebar.css'
import '../../assets/styles/table.css'
import '../../assets/styles/cats.css'

export function createCatsAppOptions({ loader = loadCats } = {}) {
  return {
    components: { AppSidebar, SearchBar, DataTable, PaginationBar },
    mixins: [catalogLoader(loader)],
    data() {
      return {
        entries: catSnapshot,
        searchQuery: '', gender: '', personality: '', catGenders, catPersonalities,
        columns: [
          { label: '性别', key: 'gender' },
          { label: '性格', key: 'personality' },
          { label: '住处', key: 'home' }
        ],
        currentPage: 1, pageSize: listPageSize,
        sidebarOpen: window.innerWidth > 768
      }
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
      filteredData() {
        return filterRows(this.entries, {
          searchFields: ['name', 'home', 'gender', 'personality'],
          query: this.searchQuery.trim(),
          filters: [
            { field: 'gender', values: this.gender ? [this.gender] : [] },
            { field: 'personality', values: this.personality ? [this.personality] : [] }
          ]
        })
      }
    },
    methods: {
      toggleSidebar() { this.sidebarOpen = !this.sidebarOpen },
      clearFilters() { this.searchQuery = this.gender = this.personality = '' },
      avatarStyle(cat) {
        const index = cat.id - 1
        const sheet = cat.avatarSheet ?? (!cat.slug && Number.isInteger(index) ? '/cats/cats-' + Math.floor(index / 35) + '.png' : '')
        if (!sheet) return {}
        const column = cat.avatarColumn ?? index % 5
        const row = cat.avatarRow ?? Math.floor(index % 35 / 5)
        return {
          backgroundImage: 'url("' + sheet + '")',
          backgroundPosition: column * 25 + '% ' + row * 100 / 6 + '%'
        }
      }
    }
  }
}

export const appOptions = createCatsAppOptions()
if (document.getElementById('app')) createApp(appOptions).mount('#app')
