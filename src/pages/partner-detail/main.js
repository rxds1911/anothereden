import { createApp } from 'vue'
import AppSidebar from '../../components/AppSidebar.vue'
import { partnerStatLabels } from '../../data/config.js'
import { loadPartnerDetail } from '../../services/partner-content.js'
import { catalogLoader } from '../../utils/catalog-loader.js'
import '../../assets/styles/variables.css'
import '../../assets/styles/reset.css'
import '../../assets/styles/layout.css'
import '../../assets/styles/sidebar.css'
import '../../assets/styles/table.css'
import '../../assets/styles/detail.css'

export function createPartnerDetailAppOptions({
  id = new URLSearchParams(window.location.search).get('id'), loader = loadPartnerDetail
} = {}) {
  return {
    components: { AppSidebar },
    mixins: [catalogLoader(options => loader(id, options))],
    data() { return { partnerStatLabels, detail: null, sidebarOpen: window.innerWidth > 768 } },
    methods: { toggleSidebar() { this.sidebarOpen = !this.sidebarOpen } }
  }
}

if (document.getElementById('app')) createApp(createPartnerDetailAppOptions()).mount('#app')
