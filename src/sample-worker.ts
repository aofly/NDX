import { samples } from './finance.ts'

// Only send the requested distribution back. Large daily portfolios can span
// millions of overlapping transactions and should never block chart input.
self.onmessage = ({ data: { sets, plan, years } }) => {
  self.postMessage(samples(sets, plan, years))
}
