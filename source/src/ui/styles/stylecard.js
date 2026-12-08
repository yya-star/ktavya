import { el } from '../../util.js'
import { app } from '../../ctx.js'
import { fontSelect } from '../../doc/fonts.js'
import { cssFont } from '../../doc/schema.js'
import { dialog } from '../dom.js'

export function editStyleCard(entry) {
  const st = entry.st
  const font = fontSelect({current: st.font})
  const size = el('input', {type:'number', min:5, max:144, step:0.5, value:st.size || 12, required:true})
  const align = el('select', {}, ...Object.entries({right:'לימין',center:'למרכז',left:'לשמאל',justify:'לשני הצדדים'}).map(([k,v]) => el('option', {value:k, selected:k === st.align}, v)))
  const sample = el('div', {class:'style-specimen', dir:'rtl'}, app.view.state.selection.$from.parent.textContent.slice(0,160) || 'כך תיראה הפסקה בגופן ובגודל שנבחרו. אפשר לבדוק גם ניקוד, למשל שָׁלוֹם, ומספרים 123.')
  const para = entry.kind === 'para'
  const number = (value,max) => el('input',{type:'number',min:0,max,step:'any',value:value || 0,required:true})
  const before=number(st.spaceBefore,144), after=number(st.spaceAfter,144), leading=number(st.lh || 1.4,5)
  leading.min=0.8
  const next=el('p',{class:'next-sample'},'השורה הבאה ממחישה את הרווח בין הפסקאות.')
  const preview=el('div',{class:'style-preview-box'},sample,para ? next : null)
  const changed = () => {
    Object.assign(sample.style, {fontFamily:cssFont(font.value),fontSize:size.value+'pt',textAlign:align.value,
      lineHeight:para ? String(leading.value) : '1.35',marginTop:(para ? +before.value : 0)+'pt',marginBottom:(para ? +after.value : 0)+'pt'})
  }
  let count=0, overrides=0
  const matched=entry.kind==='heading' ? 'heading' : 'paragraph'
  app.view.state.doc.descendants(node=>{
    if(node.type.name!==matched) return
    const id=matched==='heading' ? 'h'+node.attrs.level : node.attrs.style || app.meta.settings.defaultStyle || 'body'
    if(id!==entry.id) return
    count++
    if(['font','size','align','lineHeight','lineExact','spaceBefore','spaceAfter'].some(k=>node.attrs[k]!=null)) overrides++
  })
  const impact=el('p',{class:'style-impact'},'הסגנון משמש '+count+' פסקאות או כותרות. ב־'+overrides+' מהן יש הגדרת פסקה מקומית.')
  const form = el('div', {class:'page-setup'}, el('label',{},'גופן',font),el('label',{},'גודל בנקודות',size),el('label',{},'יישור',align))
  if (para) form.append(el('label',{},'ריווח שורות (מכפיל)',leading),el('label',{},'רווח לפני (נק׳)',before),el('label',{},'רווח אחרי (נק׳)',after))
  if (!app.meta.word) {
    const sources=app.tabs.filter(t=>t!==app.tab && !t.meta.word && !t.meta.leaflet)
    const select=el('select',{'aria-label':'טעינת עיצוב מחיבור פתוח'},el('option',{value:''},'בחירת חיבור וסגנון'))
    const options=[]
    for(const tab of sources) {
      const styles=para ? tab.meta.styles.para : tab.meta.styles.heading
      for(const [id,source] of Object.entries(styles)) {
        select.append(el('option',{value:String(options.length)},tab.meta.title+' · '+(source.name || 'כותרת '+id)))
        options.push(source)
      }
    }
    if(options.length) form.append(el('label',{},'טעינת עיצוב מחיבור פתוח',select))
    select.onchange=()=>{
      if(select.value==='') return
      const source=options[Number(select.value)]
      if(source.font && ![...font.options].some(o=>o.value===source.font)) font.append(el('option',{value:source.font},source.font))
      font.value=source.font || '';size.value=source.size || 12;align.value=source.align || 'right'
      if(para){leading.value=source.lh || 1.4;before.value=source.spaceBefore || 0;after.value=source.spaceAfter || 0}
      changed()
    }
  }
  form.oninput = form.onchange = changed; changed()
  dialog({title:'עריכת הסגנון · ' + entry.name, body:el('div',{}, impact,form,preview), buttons:[
    {label:'עדכון הסגנון בחיבור',cls:'pri', click:() => {
      if (![size, ...(para ? [leading,before,after] : [])].every(x=>x.reportValidity())) return false
      Object.assign(st, {font:font.value, size:size.valueAsNumber, align:align.value})
      if (para) {
        if (+leading.value !== (st.lh || 1.4)) { st.lh=+leading.value; delete st.lineExact }
        st.spaceBefore=+before.value; st.spaceAfter=+after.value
      }
      if (app.meta.word && st.word) st.wordDirty = true
      app.metaChanged()
    }}, {label:'ביטול'}
  ]})
}
