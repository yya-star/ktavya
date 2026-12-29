const fs=require('node:fs')
require('./open.cjs')(async page=>{
 const data=await page.evaluate(async()=>{
  const {commands}=await import('ky/src/commands.js')
  const {RIBBON}=await import('ky/src/ui/shell/ribbon/tabs.js')
  const {itemCommands}=await import('ky/src/ui/shell/ribbon/groups.js')
  const paths={}
  const tabs=RIBBON.map(t=>({id:t.id,name:t.name,groups:t.groups.map(g=>{
    for(const i of g.items)for(const id of itemCommands(i))if(id!=='-'){
      (paths[id]??=[]).push({tab:t.id,group:g.id,label:[t.name,g.name,i.menu].filter(Boolean).join(' › '),direct:typeof i==='string'&&!i.startsWith('@')})
    }
    return {id:g.id,name:g.name,items:g.items}
  })}))
  return {tabs,commands:[...Map.prototype.values.call(commands)].map(c=>({id:c.id,name:c.name,group:c.group,module:c.module??null,visible:commands.has(c.id),locations:paths[c.id]??[]}))}
 })
 fs.writeFileSync(process.argv[3],JSON.stringify(data,null,2))
})
