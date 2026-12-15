import { createApp } from "vue"
import AppSidebar from "../../components/AppSidebar.vue"
import GuideSection from "../../components/GuideSection.vue"
import "../../assets/styles/variables.css"
import "../../assets/styles/reset.css"
import "../../assets/styles/layout.css"
import "../../assets/styles/sidebar.css"
import "../../assets/styles/detail.css"


import { catalogLoader } from '../../utils/catalog-loader.js'
import { battleAvatar, loadBattleDetail } from '../../services/battle-content.js'

export function createBattleDetailAppOptions({ loader = loadBattleDetail, id = new URLSearchParams(window.location.search).get('id') } = {}) {
  return {
    components: { AppSidebar, GuideSection },
    mixins: [catalogLoader(options => loader(id, options))],
    computed: { battle() { return this.detail } },
    data() { return { detail: null, sidebarOpen: window.innerWidth > 768 } },
    methods: { battleAvatar, toggleSidebar() { this.sidebarOpen = !this.sidebarOpen } }
  }
}

if (document.getElementById('app')) createApp(createBattleDetailAppOptions()).mount('#app')
