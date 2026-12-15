export function catalogLoader(loader) {
  return {
    data() {
      return { loading: true, loadState: 'loading', controller: null }
    },
    async mounted() {
      const controller = new AbortController()
      this.controller = controller
      try {
        const { source, ...data } = await loader({ signal: controller.signal })
        if (!controller.signal.aborted) {
          for (const field of ['entries', 'character', 'otherForms', 'detail']) {
            if (field in data) this[field] = data[field]
          }
          this.loadState = source
        }
      } catch (error) {
        if (!controller.signal.aborted) this.loadState = 'fallback'
      } finally {
        if (!controller.signal.aborted) this.loading = false
      }
    },
    beforeUnmount() { this.controller?.abort() }
  }
}
