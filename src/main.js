import { createApp } from 'vue'
import AppSidebar from '/src/components/AppSidebar.vue'
import { catalogCounts } from './utils/catalog-counts.js'
import { navItems } from '/src/data/nav.js'
import '/src/assets/styles/variables.css'
import '/src/assets/styles/reset.css'
import '/src/assets/styles/layout.css'
import '/src/assets/styles/sidebar.css'
import '/src/assets/styles/cards.css'

export const appOptions = {
  mixins: [catalogCounts],
  data() {
    return {
      navItems,
        sidebarOpen: window.innerWidth > 768,
      staticCounts: {
        '武器': 5, '防具': 4, '徽章': 4,
        '地图': 4, '灵晶': 5, '书架': 4,
        '专武': 4, '回生': 3, '副本': 4, '活动': 4
      }
    }
  },
  methods: {
    toggleSidebar() { this.sidebarOpen = !this.sidebarOpen },
    getItemCount(name) { return this.itemCounts[name] ?? this.staticCounts[name] ?? '' }
  }
}

const app = createApp(appOptions)
app.component('app-sidebar', AppSidebar)
if (document.getElementById('app')) {
  app.mount('#app')
}
