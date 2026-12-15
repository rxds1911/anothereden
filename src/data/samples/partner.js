import { partnerDetails } from './partner-details.js'

export const samplePartners = partnerDetails.map(({ id, slug, name, rarity, source }) => ({
  id, slug, name, rarity, source
}))
