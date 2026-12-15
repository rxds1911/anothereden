import { createApp } from 'vue'
import AppSidebar from '../../components/AppSidebar.vue'
import SearchBar from '../../components/SearchBar.vue'
import DataTable from '../../components/DataTable.vue'
import { loadPartners, partnerAvatar } from '../../services/partner-content.js'
import { catalogLoader } from '../../utils/catalog-loader.js'
import { filterRows } from '../../utils/filter.js'
import '../../assets/styles/variables.css'
import '../../assets/styles/reset.css'
import '../../assets/styles/layout.css'
import '../../assets/styles/sidebar.css'
import '../../assets/styles/table.css'

const columns = [
  { label: '名称', key: 'name' },
  { label: '稀有度', key: 'rarity' },
  { label: '入手方法', key: 'source', format: value => value || '暂未收录' }
]

export function createPartnerAppOptions({ loader = loadPartners } = {}) {
  return {
    components: { AppSidebar, SearchBar, DataTable },
    mixins: [catalogLoader(loader)],
    data() {
      return { entries: [], searchQuery: '', columns, sidebarOpen: window.innerWidth > 768 }
    },
    computed: {
      filteredData() {
        return filterRows(this.entries, {
          searchFields: ['name', 'rarity', 'source'],
          query: this.searchQuery.trim()
        })
      }
    },
    methods: {
      partnerAvatar,
      toggleSidebar() { this.sidebarOpen = !this.sidebarOpen },
      goToDetail(row) { window.location.href = '../partner-detail/index.html?id=' + encodeURIComponent(row.id) }
    }
  }
}

if (document.getElementById('app')) createApp(createPartnerAppOptions()).mount('#app')
