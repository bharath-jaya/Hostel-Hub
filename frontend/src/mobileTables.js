// Copies each column heading onto its cells, so phone cards can show labels
export default function labelTableCells() {
  const apply = () => {
    document.querySelectorAll('table').forEach((table) => {
      const headings = [...table.querySelectorAll('thead th')].map((th) =>
        th.textContent.trim()
      )
      if (!headings.length) return
      table.setAttribute('data-cards', '')
      table.querySelectorAll('tbody tr').forEach((row) => {
        ;[...row.cells].forEach((cell, i) => {
          const label = cell.colSpan > 1 ? '' : headings[i] || ''
          if (cell.getAttribute('data-label') !== label) {
            cell.setAttribute('data-label', label)
          }
        })
      })
    })
  }

  new MutationObserver(apply).observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
  })
  apply()
}
