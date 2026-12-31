// Styled replacement for window.confirm. Resolves true or false.
export default function confirmDialog(message, label) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog')
    d.className = 'hh-dialog'
    d.innerHTML = '<form method="dialog"><h2>Please confirm</h2><p></p><div><button value="no" autofocus>Cancel</button><button value="yes"></button></div></form>'
    d.querySelector('p').textContent = message
    d.querySelector('[value=yes]').textContent = label
    d.addEventListener('close', () => { d.remove(); resolve(d.returnValue === 'yes') })
    document.body.append(d)
    d.showModal()
  })
}
