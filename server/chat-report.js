'use strict';
// 本机只读工具。输出到终端或重定向到文件，不接入游戏 HTTP 路由。
const { parseArgs } = require('node:util');
const path = require('node:path');
const Database = require('better-sqlite3');
const {values: options} = parseArgs({options:{
  from:{type:'string'}, to:{type:'string'}, area:{type:'string'},
  kind:{type:'string'}, search:{type:'string'}, csv:{type:'boolean'},
}});
const areas={hall:'研讨厅',plaza:'广场',private:'私聊'};
const kinds={chat:'聊天',quick:'快捷喊话',idea:'想法',suggestion:'建议',comment:'评论'};
const conditions=[], args=[];
function filter(sql,...values){
  conditions.push(sql);
  args.push(...values);
}
function midnight(date){
  const ms=Date.parse(`${date}T00:00:00+08:00`);
  if(!Number.isFinite(ms) || stamp(ms).slice(0,10)!==date) throw Error('日期格式：YYYY-MM-DD');
  return ms;
}
function stamp(ms){
  return new Date(ms+8*3600000).toISOString().slice(0,19).replace('T',' ');
}
if(options.from) filter('sent_at >= ?',midnight(options.from));
if(options.to) filter('sent_at < ?',midnight(options.to)+86400000);
if(options.area){
  if(!Object.hasOwn(areas,options.area)) throw Error('区域：hall / plaza');
  filter('area = ?',options.area);
}
if(options.kind){
  if(!Object.hasOwn(kinds,options.kind)) throw Error('类型：chat / quick / idea / suggestion');
  filter('kind = ?',options.kind);
}
if(options.search) filter('(instr(body,?) OR instr(name,?))',options.search,options.search);
const db=new Database(process.env.MAGIC_DB_PATH || path.join(__dirname,'../data/magic-world.sqlite'),{readonly:true});
const where=conditions.length?' WHERE '+conditions.join(' AND '):'';
function csvCell(value){
  let s=String(value);
  if(/^\s*[=+@-]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
if(options.csv){
  process.stdout.write('\uFEFF序号,北京时间,区域,类型,角色,角色版本,发言\r\n');
  for(const r of db.prepare(`SELECT * FROM chat_messages${where} ORDER BY id`).iterate(...args)){
    const cells=[r.id,stamp(r.sent_at),areas[r.area],kinds[r.kind],r.name,r.character_version,r.body];
    process.stdout.write(cells.map(csvCell).join(',')+'\r\n');
  }
}else{
  const stats=db.prepare(`SELECT area,kind,count(*) n,count(DISTINCT identity_id) participants
    FROM chat_messages${where} GROUP BY area,kind ORDER BY area,kind`).all(...args);
  console.log(`共 ${stats.reduce((sum,r)=>sum+r.n,0)} 条（北京时间）`);
  for(const r of stats) console.log(`${areas[r.area]} · ${kinds[r.kind]}：${r.n} 条，${r.participants} 人`);
  for(const r of db.prepare(`SELECT * FROM chat_messages${where} ORDER BY id`).iterate(...args)){
    console.log(`#${r.id} ${stamp(r.sent_at)} [${areas[r.area]} / ${kinds[r.kind]}] ${r.name}：${r.body}`);
  }
}
db.close();
