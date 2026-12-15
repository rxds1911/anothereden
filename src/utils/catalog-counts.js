import { loadCounts } from '../services/published-content.js'
import characterIndex from '../data/samples/tier-index.json'
import { sampleBattles } from '../data/samples/battle.js'
import { sampleCats } from '../data/samples/cats.js'
import { samplePartners } from '../data/samples/partner.js'
import { sampleDiary } from '../data/samples/diary.js'

export const catalogCounts = {
  data() {
    return {
      countController: null, countFailures: [],
      itemCounts: { '角色': characterIndex.length, '猫': sampleCats.length, '日记': sampleDiary.length, '搭档': samplePartners.length, '战斗': sampleBattles.length }
    }
  },
  async mounted() {
    const controller = new AbortController()
    this.countController = controller
    const { counts, failures } = await loadCounts({ signal: controller.signal })
    if (!controller.signal.aborted) {
      Object.assign(this.itemCounts, counts)
      this.countFailures = failures
    }
  },
  beforeUnmount() { this.countController?.abort() }
}
