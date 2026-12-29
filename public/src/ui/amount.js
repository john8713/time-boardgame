// One native range control is the source of truth for both preview and confirmation.
export function bindAmount(dialog, action, balance, onChange) {
  const slider=dialog.querySelector('input[type=range]')
  const output=dialog.querySelector('.step output')
  const summary=dialog.querySelector('.range')
  const [minus,plus]=dialog.querySelectorAll('.step button')
  const read=()=>Number(slider.value)
  let previous=read()
  function change(delta=0) {
    if(delta)slider.value=String(Math.max(action.min,Math.min(action.max,read()+delta)))
    const n=read()
    output.value=String(n)
    minus.disabled=n<=action.min
    plus.disabled=n>=action.max
    summary.textContent=action.type==='bid'
      ? `투자 ${n}개　·　영향력 +${n*action.mult}　·　잔액 ${balance-n}개`
      : `${action.min} ~ ${action.max}`
    if(n!==previous)onChange(n)
    previous=n
  }
  slider.oninput=()=>change()
  change()
  return {read,change}
}
