const KEY_PREFIX = 'weekly-planner-'

// Helpers for week handling (HTML week input uses format YYYY-Www)
function todayWeekValue(){
  const d = new Date()
  const iso = getISOWeek(d)
  return `${iso.year}-W${String(iso.week).padStart(2,'0')}`
}

function getWeekValue(){
  const el = document.getElementById('weekPicker')
  return (el && el.value) ? el.value : todayWeekValue()
}

function weekStorageKey(weekValue){
  return KEY_PREFIX + 'week-' + weekValue
}

function undoStorageKey(weekValue){
  return KEY_PREFIX + 'undo-week-' + weekValue
}

function saveAll(){
  const areas = document.querySelectorAll('[data-key]')
  const data = {}
  areas.forEach(a=> data[a.dataset.key]=a.value)
  const key = weekStorageKey(getWeekValue())
  try{
    localStorage.setItem(key, JSON.stringify(data))
    console.debug('Saved data to', key)
    return true
  }catch(err){
    console.error('Failed to save data', err)
    return false
  }
}

function loadAll(){
  const key = weekStorageKey(getWeekValue())
  const raw = localStorage.getItem(key)
  // clear current fields first
  document.querySelectorAll('[data-key]').forEach(a=> a.value='')
  if(!raw) return
  try{
    const data = JSON.parse(raw)
    Object.keys(data).forEach(k=>{
      const el = document.querySelector(`[data-key="${k}"]`)
      if(el) el.value = data[k]
    })
  }catch(e){console.error('Failed to parse saved data',e)}
}

function clearAll(){
  // Save undo buffer to localStorage in case of reload
  const key = weekStorageKey(getWeekValue())
  const raw = localStorage.getItem(key) || '{}'
  localStorage.setItem(undoStorageKey(getWeekValue()), raw)
  // remove stored week and clear UI
  localStorage.removeItem(key)
  document.querySelectorAll('[data-key]').forEach(a=> a.value='')
  // show toast with Undo action
  showToast('Cleared', 5000, 'Undo', ()=>{ restoreUndo() })
}

function restoreUndo(){
  const undoKey = undoStorageKey(getWeekValue())
  const raw = localStorage.getItem(undoKey)
  if(!raw){ showToast('Nothing to undo'); return }
  try{
    const data = JSON.parse(raw)
    Object.keys(data).forEach(k=>{
      const el = document.querySelector(`[data-key="${k}"]`)
      if(el) el.value = data[k]
    })
    // restore to main storage
    localStorage.setItem(weekStorageKey(getWeekValue()), raw)
    localStorage.removeItem(undoKey)
    showToast('Undo successful')
  }catch(e){ console.error(e); showToast('Undo failed') }
}

function exportJSON(){
  const key = weekStorageKey(getWeekValue())
  const raw = localStorage.getItem(key) || '{}'
  try{
    // Try programmatic download first
    const blob = new Blob([raw],{type:'application/json'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `weekly-planner-${getWeekValue()}.json`
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
    console.debug('Exported JSON for', key)
    return true
  }catch(err){
    console.warn('Programmatic download failed, opening JSON in new tab', err)
    try{
      const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(raw)
      window.open(dataUrl, '_blank')
      return true
    }catch(e){
      console.error('Fallback export failed', e)
      return false
    }
  }
}

// Week navigation helpers
function getISOWeek(d){
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1))
  const weekNo = Math.ceil((((date - yearStart) / 86400000) + 1)/7)
  return { year: date.getUTCFullYear(), week: weekNo }
}

function isoWeekToDate(year, week){
  // return Monday of the ISO week
  const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7))
  const dow = simple.getUTCDay()
  const ISOweekStart = new Date(simple)
  const day = dow === 0 ? 7 : dow
  ISOweekStart.setUTCDate(simple.getUTCDate() - day + 1)
  return ISOweekStart
}

function setWeekPicker(value){
  const el = document.getElementById('weekPicker')
  if(el) el.value = value
}

function prevWeek(){
  const cur = getWeekValue()
  const parts = cur.split('-W')
  let y = parseInt(parts[0],10), w = parseInt(parts[1],10)
  w -= 1
  if(w < 1){ y -= 1; const dec31 = new Date(y,11,31); w = getISOWeek(dec31).week }
  setWeekPicker(`${y}-W${String(w).padStart(2,'0')}`)
  loadAll()
}

function nextWeek(){
  const cur = getWeekValue()
  const parts = cur.split('-W')
  let y = parseInt(parts[0],10), w = parseInt(parts[1],10)
  w += 1
  const lastWeekOfYear = getISOWeek(new Date(y,11,31)).week
  if(w > lastWeekOfYear){ y += 1; w = 1 }
  setWeekPicker(`${y}-W${String(w).padStart(2,'0')}`)
  loadAll()
}

// Toast with optional action button
function showToast(msg, duration = 1800, actionLabel, actionHandler){
  const t = document.getElementById('toast')
  if(!t) return
  t.innerHTML = ''
  const span = document.createElement('span')
  span.textContent = msg
  t.appendChild(span)
  if(actionLabel && typeof actionHandler === 'function'){
    const b = document.createElement('button')
    b.className = 'undo-btn'
    b.textContent = actionLabel
    b.addEventListener('click', ()=>{ actionHandler(); t.hidden = true })
    t.appendChild(b)
  }
  t.hidden = false
  clearTimeout(t._hide)
  t._hide = setTimeout(()=> { t.hidden = true }, duration)
}

// Initialization and events
document.addEventListener('DOMContentLoaded', ()=>{
  // set default week to current week if empty
  const picker = document.getElementById('weekPicker')
  if(picker && !picker.value) picker.value = todayWeekValue()
  // load data for selected week
  loadAll()

  // autosave on input (debounced)
  let t = null
  document.querySelectorAll('[data-key]').forEach(el=>{
    el.addEventListener('input', ()=>{
      if(t) clearTimeout(t)
      t = setTimeout(()=> saveAll(), 600)
    })
  })

  // controls
  const saveBtn = document.getElementById('saveBtn')
  const clearBtn = document.getElementById('clearBtn')
  const printBtn = document.getElementById('printBtn')
  const exportBtn = document.getElementById('exportBtn')
  const prevBtn = document.getElementById('prevWeek')
  const nextBtn = document.getElementById('nextWeek')

  if(saveBtn) saveBtn.addEventListener('click', ()=>{ const ok = saveAll(); showToast(ok? 'Saved' : 'Save failed') })
  if(clearBtn) clearBtn.addEventListener('click', ()=>{ if(confirm('Clear all planner entries? This cannot be undone.')){ clearAll() } })
  if(printBtn) printBtn.addEventListener('click', ()=>{ showToast('Printing...'); window.print() })
  if(exportBtn) exportBtn.addEventListener('click', ()=>{ const ok = exportJSON(); showToast(ok? 'Exported' : 'Export failed') })
  if(prevBtn) prevBtn.addEventListener('click', ()=> prevWeek())
  if(nextBtn) nextBtn.addEventListener('click', ()=> nextWeek())

  if(picker) picker.addEventListener('change', ()=> loadAll())

  // keyboard shortcuts
  document.addEventListener('keydown', (e)=>{
    // Ctrl/Cmd+S -> Save
    if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 's' || e.key === 'S')){
      e.preventDefault(); const ok = saveAll(); showToast(ok? 'Saved (Ctrl+S)' : 'Save failed');
      return
    }
    // Ctrl/Cmd+P -> Print (allow default)
    if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'p' || e.key === 'P')){
      showToast('Printing...')
      return
    }
    // Ctrl/Cmd+E -> Export
    if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'e' || e.key === 'E')){
      e.preventDefault(); const ok = exportJSON(); showToast(ok? 'Exported JSON' : 'Export failed')
      return
    }
    // Ctrl/Cmd+Shift+C -> Clear
    if((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'C' || e.key === 'c')){
      e.preventDefault(); if(confirm('Clear all planner entries? This cannot be undone.')){ clearAll() }
      return
    }
    // Left/Right arrows with Ctrl -> navigate weeks
    if((e.ctrlKey || e.metaKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')){
      e.preventDefault()
      if(e.key === 'ArrowLeft') prevWeek(); else nextWeek()
    }
  })
})


// Helpers for week handling (HTML week input uses format YYYY-Www)
function todayWeekValue(){
  const d = new Date()
  const iso = getISOWeek(d)
  return `${iso.year}-W${String(iso.week).padStart(2,'0')}`
}

function getWeekValue(){
  const el = document.getElementById('weekPicker')
  return (el && el.value) ? el.value : todayWeekValue()
}

function weekStorageKey(weekValue){
  return KEY_PREFIX + 'week-' + weekValue
}

function undoStorageKey(weekValue){
  return KEY_PREFIX + 'undo-week-' + weekValue
}

function saveAll(){
  const areas = document.querySelectorAll('[data-key]')
  const data = {}
  areas.forEach(a=> data[a.dataset.key]=a.value)
  const key = weekStorageKey(getWeekValue())
  try{
    localStorage.setItem(key, JSON.stringify(data))
    console.debug('Saved data to', key)
    return true
  }catch(err){
    console.error('Failed to save data', err)
    return false
  }
}

function loadAll(){
  const key = weekStorageKey(getWeekValue())
  const raw = localStorage.getItem(key)
  // clear current fields first
  document.querySelectorAll('[data-key]').forEach(a=> a.value='')
  if(!raw) return
  try{
    const data = JSON.parse(raw)
    Object.keys(data).forEach(k=>{
      const el = document.querySelector(`[data-key="${k}"]`)
      if(el) el.value = data[k]
    })
  }catch(e){console.error('Failed to parse saved data',e)}
}

function clearAll(){
  // Save undo buffer to localStorage in case of reload
  const key = weekStorageKey(getWeekValue())
  const raw = localStorage.getItem(key) || '{}'
  localStorage.setItem(undoStorageKey(getWeekValue()), raw)
  // remove stored week and clear UI
  localStorage.removeItem(key)
  document.querySelectorAll('[data-key]').forEach(a=> a.value='')
  // show toast with Undo action
  showToast('Cleared', 5000, 'Undo', ()=>{ restoreUndo() })
}

function restoreUndo(){
  const undoKey = undoStorageKey(getWeekValue())
  const raw = localStorage.getItem(undoKey)
  if(!raw){ showToast('Nothing to undo'); return }
  try{
    const data = JSON.parse(raw)
    Object.keys(data).forEach(k=>{
      const el = document.querySelector(`[data-key="${k}"]`)
      if(el) el.value = data[k]
    })
    // restore to main storage
    localStorage.setItem(weekStorageKey(getWeekValue()), raw)
    localStorage.removeItem(undoKey)
    showToast('Undo successful')
  }catch(e){ console.error(e); showToast('Undo failed') }
}

function exportJSON(){
  const key = weekStorageKey(getWeekValue())
  const raw = localStorage.getItem(key) || '{}'
  try{
    // Try programmatic download first
    const blob = new Blob([raw],{type:'application/json'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `weekly-planner-${getWeekValue()}.json`
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
    console.debug('Exported JSON for', key)
    return true
  }catch(err){
    console.warn('Programmatic download failed, opening JSON in new tab', err)
    try{
      const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(raw)
      window.open(dataUrl, '_blank')
      return true
    }catch(e){
      console.error('Fallback export failed', e)
      return false
    }
  }
}

// Week navigation helpers
function getISOWeek(d){
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1))
  const weekNo = Math.ceil((((date - yearStart) / 86400000) + 1)/7)
  return { year: date.getUTCFullYear(), week: weekNo }
}

function isoWeekToDate(year, week){
  // return Monday of the ISO week
  const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7))
  const dow = simple.getUTCDay()
  const ISOweekStart = new Date(simple)
  const day = dow === 0 ? 7 : dow
  ISOweekStart.setUTCDate(simple.getUTCDate() - day + 1)
  return ISOweekStart
}

function setWeekPicker(value){
  const el = document.getElementById('weekPicker')
  if(el) el.value = value
}

function prevWeek(){
  const cur = getWeekValue()
  const parts = cur.split('-W')
  let y = parseInt(parts[0],10), w = parseInt(parts[1],10)
  w -= 1
  if(w < 1){ y -= 1; const dec31 = new Date(y,11,31); w = getISOWeek(dec31).week }
  setWeekPicker(`${y}-W${String(w).padStart(2,'0')}`)
  loadAll()
}

function nextWeek(){
  const cur = getWeekValue()
  const parts = cur.split('-W')
  let y = parseInt(parts[0],10), w = parseInt(parts[1],10)
  w += 1
  const lastWeekOfYear = getISOWeek(new Date(y,11,31)).week
  if(w > lastWeekOfYear){ y += 1; w = 1 }
  setWeekPicker(`${y}-W${String(w).padStart(2,'0')}`)
  loadAll()
}

// Toast with optional action button
function showToast(msg, duration = 1800, actionLabel, actionHandler){
  const t = document.getElementById('toast')
  if(!t) return
  t.innerHTML = ''
  const span = document.createElement('span')
  span.textContent = msg
  t.appendChild(span)
  if(actionLabel && typeof actionHandler === 'function'){
    const b = document.createElement('button')
    b.className = 'undo-btn'
    b.textContent = actionLabel
    b.addEventListener('click', ()=>{ actionHandler(); t.hidden = true })
    t.appendChild(b)
  }
  t.hidden = false
  clearTimeout(t._hide)
  t._hide = setTimeout(()=> { t.hidden = true }, duration)
}

// Initialization and events
document.addEventListener('DOMContentLoaded', ()=>{
  // set default week to current week if empty
  const picker = document.getElementById('weekPicker')
  if(picker && !picker.value) picker.value = todayWeekValue()
  // load data for selected week
  loadAll()

  // autosave on input (debounced)
  let t = null
  document.querySelectorAll('[data-key]').forEach(el=>{
    el.addEventListener('input', ()=>{
      if(t) clearTimeout(t)
      t = setTimeout(()=> saveAll(), 600)
    })
  })

  // controls
  const saveBtn = document.getElementById('saveBtn')
  const clearBtn = document.getElementById('clearBtn')
  const printBtn = document.getElementById('printBtn')
  const exportBtn = document.getElementById('exportBtn')
  const prevBtn = document.getElementById('prevWeek')
  const nextBtn = document.getElementById('nextWeek')
  const helpBtn = document.getElementById('helpBtn')
  const closeHelp = document.getElementById('closeHelp')

  if(saveBtn) saveBtn.addEventListener('click', ()=>{ saveAll(); showToast('Saved') })
  if(clearBtn) clearBtn.addEventListener('click', ()=>{ if(confirm('Clear all planner entries? This cannot be undone.')){ clearAll() } })
  if(printBtn) printBtn.addEventListener('click', ()=>{ showToast('Printing...'); window.print() })
  if(exportBtn) exportBtn.addEventListener('click', ()=>{ exportJSON(); showToast('Exported') })
  if(prevBtn) prevBtn.addEventListener('click', ()=> prevWeek())
  if(nextBtn) nextBtn.addEventListener('click', ()=> nextWeek())

  if(picker) picker.addEventListener('change', ()=> loadAll())

  // help modal
  if(helpBtn){
    helpBtn.addEventListener('click', ()=>{
      const m = document.getElementById('helpModal')
      if(m) m.hidden = false
    })
  }
  if(closeHelp){ closeHelp.addEventListener('click', ()=>{ const m = document.getElementById('helpModal'); if(m) m.hidden = true }) }

  // keyboard shortcuts
  document.addEventListener('keydown', (e)=>{
    // Ctrl/Cmd+S -> Save
    if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 's' || e.key === 'S')){
      e.preventDefault(); saveAll(); showToast('Saved (Ctrl+S)')
      return
    }
    // Ctrl/Cmd+P -> Print (allow default)
    if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'p' || e.key === 'P')){
      showToast('Printing...')
      return
    }
    // Ctrl/Cmd+E -> Export
    if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'e' || e.key === 'E')){
      e.preventDefault(); exportJSON(); showToast('Exported JSON')
      return
    }
    // Ctrl/Cmd+Shift+C -> Clear
    if((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'C' || e.key === 'c')){
      e.preventDefault(); if(confirm('Clear all planner entries? This cannot be undone.')){ clearAll() }
      return
    }
    // H -> open help (when not typing)
    if(!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'h' || e.key === 'H')){
      const active = document.activeElement
      if(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return
      const m = document.getElementById('helpModal')
      if(m) m.hidden = false
    }
    // Left/Right arrows with Ctrl -> navigate weeks
    if((e.ctrlKey || e.metaKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')){
      e.preventDefault()
      if(e.key === 'ArrowLeft') prevWeek(); else nextWeek()
    }
  })
})
const KEY_PREFIX = 'weekly-planner-'

function saveAll(){
  const areas = document.querySelectorAll('[data-key]')
  const data = {}
  areas.forEach(a=> data[a.dataset.key]=a.value)
  localStorage.setItem(KEY_PREFIX + 'data', JSON.stringify(data))
}

function loadAll(){
  const raw = localStorage.getItem(KEY_PREFIX + 'data')
  if(!raw) return
  try{
    const data = JSON.parse(raw)
    Object.keys(data).forEach(k=>{
      const el = document.querySelector(`[data-key="${k}"]`)
      if(el) el.value = data[k]
    })
  }catch(e){console.error('Failed to parse saved data',e)}
}

function clearAll(){
  if(!confirm('Clear all planner entries? This cannot be undone.')) return
  const areas = document.querySelectorAll('[data-key]')
  areas.forEach(a=> a.value='')
  localStorage.removeItem(KEY_PREFIX + 'data')
}

function exportJSON(){
  const raw = localStorage.getItem(KEY_PREFIX + 'data') || '{}'
  const blob = new Blob([raw],{type:'application/json'})
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'weekly-planner.json'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
}

document.addEventListener('DOMContentLoaded', ()=>{
  loadAll()

  // autosave on input (debounced)
  let t = null
  document.querySelectorAll('[data-key]').forEach(el=>{
    el.addEventListener('input', ()=>{
      if(t) clearTimeout(t)
      t = setTimeout(()=> saveAll(), 600)
    })
  })

  document.getElementById('saveBtn').addEventListener('click', ()=>{ saveAll(); alert('Saved') })
  document.getElementById('clearBtn').addEventListener('click', ()=>{ clearAll() })
  document.getElementById('printBtn').addEventListener('click', ()=>{ window.print() })
  document.getElementById('exportBtn').addEventListener('click', ()=>{ exportJSON() })
})

// Utility: show toast messages in a non-blocking way
function showToast(msg, duration = 1800){
  const t = document.getElementById('toast')
  if(!t) return
  t.textContent = msg
  t.hidden = false
  clearTimeout(t._hide)
  t._hide = setTimeout(()=> { t.hidden = true }, duration)
}

// Replace alerts with toasts for save
const saveBtn = document.getElementById('saveBtn')
if(saveBtn) saveBtn.addEventListener('click', (e)=>{ saveAll(); showToast('Saved') })

// Intercept shortcut keys to improve navigation and responsiveness
document.addEventListener('keydown', (e)=>{
  // Ctrl+S -> Save
  if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 's' || e.key === 'S')){
    e.preventDefault(); saveAll(); showToast('Saved (Ctrl+S)')
    return
  }
  // Ctrl+P -> Print (allow default but also show toast)
  if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'p' || e.key === 'P')){
    // let browser handle printing; but show toast briefly
    showToast('Printing...')
    return
  }
  // Ctrl+E -> Export
  if((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'e' || e.key === 'E')){
    e.preventDefault(); exportJSON(); showToast('Exported JSON')
    return
  }
  // Ctrl+Shift+C -> Clear
  if((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'C' || e.key === 'c')){
    e.preventDefault(); if(confirm('Clear all planner entries? This cannot be undone.')){ clearAll(); showToast('Cleared') }
    return
  }
})
