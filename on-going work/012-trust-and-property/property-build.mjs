// Transplant the property rules onto the shared solo/host simulation.
// Every anchor must be unique: refuse to produce a partial patch if the base changes.
export function installProperty(simSource) {
 let s=simSource;
 function edit(before,after) {
  const pos=s.indexOf(before);
  if(pos<0||s.indexOf(before,pos+before.length)>=0)throw new Error('Property patch anchor missing or ambiguous: '+before.slice(0,110));
  s=s.slice(0,pos)+after+s.slice(pos+before.length);
 }
 edit('function canRestAt(s,p,bed){',`// A banner grants authority over stock; housing allocated to residents is private.
export function ownsProperty(s,p,b){
 if(!b||!p?.role||b.generated)return false;
 const f=s.buildings[b.flag??b.id];
 if(f?.generated)return false;
 if(f?.type==='flag')return (f.owner??2)===p.role;
 return b.owner===p.role;
}
export function canUseBed(s,p,bed=heroBed(s,p)){
 const b=bed&&s.buildings[bed.id];
 if(!b||b.hp<=0)return false;
 if(b.publicBeds===true)return true;
 if(!ownsProperty(s,p,b)||b.reservedHome!=null&&b.reservedHome!==p.role)return false;
 return !Object.values(s.people).some(n=>alive(n)&&n.home===b.id);
}
export function canTakeDrop(s,p,d){
 if(!d||!p?.role)return false;
 if(d.ownerRole!=null)return d.ownerRole===p.role;
 if(d.ownerPerson)return false;
 if(d.unclaimed===true)return true;
 const b=s.buildings[d.flag??d.inside]??(s.directed?roomAt(s,d.x,d.y):null);
 return !b||ownsProperty(s,p,b);
}
function canReachDrop(s,p,d){
 if(!matchingHouseFloor(p,d)||distance(p,d)>1.7)return false;
 if(!s.directed)return true;
 const inside=d.inside??roomAt(s,d.x,d.y)?.id??null;
 if((p.inside??null)===(inside??null))return true;
 const room=s.buildings[p.inside??inside];
 return Boolean(room&&passableDoor(room)&&distance(p,doorPoint(room))<=1.2&&distance(d,doorPoint(room))<=1.2);
}
function canRestAt(s,p,bed){`);
 edit('return bed&&distance(p,bed)<=.83', 'return bed&&canUseBed(s,p,bed)&&distance(p,bed)<=.83');
 edit(" if(!canRestAt(s,p,bed))return 'Stand next to an unoccupied bed.';", " if(bed&&!canUseBed(s,p,bed))return 'That bed is private. Rest in your own unassigned housing.';\n if(!canRestAt(s,p,bed))return 'Stand next to an unoccupied bed.';");
 edit('function updateDoors(s){',`function clearDoorKnock(s,b){
 const q=b.door?.knock;if(!q)return;
 const n=s.people[q.resident];
 if(n?.answerDoor===b.id)delete n.answerDoor;
 delete b.door.knock;
}
function activeDoorKnock(s,b,q){
 const p=q&&s.players[q.role];
 return p&&alive(p)&&!p.offline&&!p.ghost&&!p.inside&&!houseLevel(p)&&!p.rest&&
  b?.hp>0&&b.door?.hp>0&&!b.door.open&&q.expires>s.time&&distance(p,doorPoint(b))<=1.6;
}
function doorAudience(s,p,n){
 const b=n?.answerDoor&&s.buildings[n.answerDoor],q=b?.door?.knock;
 return Boolean(q?.ready&&q.resident===n.id&&q.role===p.role&&activeDoorKnock(s,b,q)&&
  n.inside===b.id&&!houseLevel(n)&&distance(n,doorPoint(b))<=.72);
}
export function canSpeakToCitizen(s,p,n){
 return Boolean(n&&alive(n)&&distance(p,n)<=2.2&&
  (((p.inside??null)===(n.inside??null)&&matchingHouseFloor(p,n))||doorAudience(s,p,n)));
}
function knockOnDoor(s,p,b){
 if(p.ghost||p.inside||b.door.open||!b.door.locked)return msg(false,'Knock from outside on a closed, locked door.');
 let q=b.door.knock;
 if(q&&(!activeDoorKnock(s,b,q)||!alive(s.people[q.resident]))){clearDoorKnock(s,b);q=null;}
 if(q){
  if(q.role!==p.role)return msg(false,'Someone else is already waiting for the householder.');
  const n=s.people[q.resident];
  if(!doorAudience(s,p,n))return msg(true,'You hear footsteps. Give them a moment.');
  return {...msg(true,n.name+' answers through the door.'),person:n.id};
 }
 const n=Object.values(s.people).filter(n=>alive(n)&&n.inside===b.id&&inRoom(b,n.x,n.y)&&!n.party&&!n.event&&!n.messenger&&
  !n.campDuty&&!n.combat&&!n.construction&&!n.answerDoor&&!houseLevel(n)&&!citizenTalking(s,n))
  .sort((a,c)=>distance(a,doorPoint(b))-distance(c,doorPoint(b))||a.id.localeCompare(c.id))[0];
 if(!n)return msg(true,'You knock, but nobody answers.');
 b.door.knock={role:p.role,resident:n.id,ready:false,expires:s.time+16};n.answerDoor=b.id;n.bed=false;
 return msg(true,'You knock. Someone inside is coming to the door.');
}
function tickDoorAnswer(s,n,dt){
 const b=s.buildings[n.answerDoor],q=b?.door?.knock,p=q&&s.players[q.role];
 if(!q||q.resident!==n.id||!activeDoorKnock(s,b,q)||n.inside!==b.id||n.party||n.combat||houseLevel(n)){
  if(q?.resident===n.id)clearDoorKnock(s,b);
  delete n.answerDoor;return false;
 }
 n.bed=false;
 if(q.ready){aimToward(n,p.x-n.x,p.y-n.y);return true;}
 if(walk(s,n,doorPoint(b,-.37),dt,2.45)){
  q.ready=true;q.expires=s.time+18;
  aimToward(n,p.x-n.x,p.y-n.y);
  pushReport(s,n.name,'Who’s there? Knock again to talk through the door.','dialogue',{person:n.id,town:n.flag,building:b.id,privateTo:p.role});
 }
 return true;
}
function updateDoors(s){`);
 edit('  const d=b.door;if(!d||d.hp<=0||b.hp<=0)continue;\n  if(!isNight(s))d.locked=false;',`  const d=b.door;if(!d)continue;
  if(d.knock&&(!activeDoorKnock(s,b,d.knock)||!alive(s.people[d.knock.resident])))clearDoorKnock(s,b);
  if(d.hp<=0||b.hp<=0)continue;
  const canLock=isNight(s)&&!(d.unlockedUntil>s.time);
  if(!canLock)d.locked=false;`);
 edit("if(isNight(s)&&HOUSING.includes(b.type)&&users.some", "if(canLock&&HOUSING.includes(b.type)&&users.some");
 edit("}else if(!d.open&&isNight(s)&&HOUSING.includes(b.type)&&users.some", "}else if(!d.open&&canLock&&HOUSING.includes(b.type)&&users.some");
 edit(" const d={id:next(s,'d'),x,y,pack:bags(pack),flag:flag??null,reserved:null,", " const d={id:next(s,'d'),x,y,pack:bags(pack),flag:flag??null,reserved:null,...(p.role?{ownerRole:p.role}:{}),");
 edit("...(houseLevel(p)?{inside:p.inside,houseHeight:houseLevel(p)}:{})", "...(s.buildings[p.inside]&&inRoom(s.buildings[p.inside],x,y)?{inside:p.inside,...(houseLevel(p)?{houseHeight:houseLevel(p)}:{})}:{})");
 edit("const eligible=d=>d.flag===b.flag&&(!d.reserved", "const eligible=d=>d.ownerRole==null&&!d.ownerPerson&&!d.unclaimed&&d.flag===b.flag&&(!d.reserved");
 edit("  depositDrop(s,target,realmCost(s,loot,'lootYield'),sector(s,target.x,target.y));", "  const pile=depositDrop(s,target,realmCost(s,loot,'lootYield'),null);if(pile)pile.unclaimed=true;");
 edit("if(citizenTalking(s,n))continue;\n  if(n.mana", "if(citizenTalking(s,n))continue;\n  if(n.answerDoor&&tickDoorAnswer(s,n,dt))continue;\n  if(n.mana");
 edit("...(type==='flag'?{owner:p.role}:{}),radius:def[2]", "owner:p.role,radius:def[2]");
 edit(" if(f?.type==='flag')return (f.owner??2)===p.role;\n return b.owner===p.role;", " if(f?.type==='flag')return (f.owner??2)===p.role;\n return (b.owner??(b.flag===b.id?2:null))===p.role;");
 edit("if(!s.directed||!b||b.type==='flag'||b.hp<=0||houseLevel(p)||distance(p,doorPoint(b))>1.2){err='Move next to the door.';break;}",
 "if(!s.directed||!b||b.type==='flag'||b.hp<=0||p.ghost||p.houseRamp!=null||houseLevel(p)||distance(p,doorPoint(b))>1.2){err='Move next to the door at street level.';break;}");
 edit("  if(door.hp<=0){err='The door has already been broken.';break;}\n  if(a.mode==='strike'){",[
  "  if(door.hp<=0){err='The door has already been broken.';break;}",
  "  if(a.mode==='knock')return knockOnDoor(s,p,b);",
  "  if(a.mode==='pick'){",
  "   if(!door.locked||door.open){err='That door is not locked.';break;}",
  "   if(!pay(p.pack,{lockpick:1})){err='You need a lockpick in your pack.';break;}",
  "   door.locked=false;door.unlockedUntil=s.time+8;",
  "   clearDoorKnock(s,b);",
  "   noteWorld(s,'door.picked',{building:b.id,town:b.flag,actor:p.id});",
  "   return msg(true,'Unlocked. Open the door to enter.');",
  "  }",
  "  if(a.mode==='strike'){"
 ].join('\n'));
 edit("   if(usesDuels(s)){err=playerDuelAttack(s,p,{door:b.id});break;}", [
  "   if(usesDuels(s)){",
  "    const target=doorPoint(b),facing={x:p.aimX,y:p.aimY,face:p.face};aimToward(p,target.x-p.x,target.y-p.y);",
  "    err=playerDuelAttack(s,p,{door:b.id});",
  "    if(err){p.aimX=facing.x;p.aimY=facing.y;p.face=facing.face;}",
  "    break;",
  "   }"
 ].join('\n'));
 edit("  if(door.locked){err='Locked for the night. Press Space to strike the door.';break;}", "  if(door.locked){err='Locked. Knock, use a lockpick, or strike the door.';break;}");
 edit("  door.open=!door.open;delete door.closeAt;", "  door.open=!door.open;delete door.closeAt;if(door.open)clearDoorKnock(s,b);");
 edit("  if(!n||n.hp<=0||(p.inside??null)!==(n.inside??null)||!matchingHouseFloor(p,n)||distance(p,n)>2.2){err='Talk face to face or enter the same building.';break;}", "  if(!canSpeakToCitizen(s,p,n)){err='Talk face to face or wait for someone to answer the door.';break;}");
 edit("n.bed||!inSameSpace(s,n,other)||distance(n,other)>2.4", "n.bed||(!inSameSpace(s,n,other)&&!doorAudience(s,other,n))||distance(n,other)>2.4");
 edit(" n.talking={until:s.time+duration,", " if(other.role&&doorAudience(s,other,n))s.buildings[n.answerDoor].door.knock.expires=Math.max(s.buildings[n.answerDoor].door.knock.expires,s.time+duration);\n n.talking={until:s.time+duration,");
 edit("    !inSameSpace(s,n,partner)||distance(n,partner)>2.4)", "    (!inSameSpace(s,n,partner)&&!doorAudience(s,partner,n))||distance(n,partner)>2.4)");
 edit("  ((p.inside??null)!==(n.inside??null)||!matchingHouseFloor(p,n)||distance(p,n)>2.2))return msg(false,a.banner?'Stand beside the foreign banner.':'Talk face to face or inside the same building.');",
 "  !canSpeakToCitizen(s,p,n))return msg(false,a.banner?'Stand beside the foreign banner.':'Talk face to face or wait for someone to answer the door.');");
 edit(" if(!n||n.hp<=0||(p.inside??null)!==(n.inside??null)||!matchingHouseFloor(p,n)||distance(p,n)>2.2)return 'Speak to the quest giver in person.';", " if(!canSpeakToCitizen(s,p,n))return 'Speak to the quest giver in person.';");
 edit(" if(!q||!n||n.hp<=0||(p.inside??null)!==(n.inside??null)||!matchingHouseFloor(p,n)||distance(p,n)>2.2)return 'Speak to the quest giver in person.';", " if(!q||!canSpeakToCitizen(s,p,n))return 'Speak to the quest giver in person.';");
 edit("  const d=record(s.drops,a.id);if(!d||d.reserved||!matchingHouseFloor(p,d)||distance(p,d)>1.7){err='Walk to an unreserved pile.';break;}", "  const d=record(s.drops,a.id);if(!d||d.reserved||!canReachDrop(s,p,d)){err='Walk to an unreserved pile.';break;}\n  if(!canTakeDrop(s,p,d)){err='Those belongings are not yours to take.';break;}");
 edit("  const d=depositDrop(s,p,bag,sector(s,p.x,p.y),.27);if(p.quality[item])d.qualities={[item]:p.quality[item]};", "  const d=depositDrop(s,p,bag,sector(s,p.x,p.y),.27);\n  if(!d){shift(bag,p.pack,item,qty);err='No clear ground to set that down.';break;}\n  if(p.quality[item])d.qualities={[item]:p.quality[item]};");
 edit(" if(o.role){addProduct(b.stock,b.qualities,o.item,5);}", " if(o.role){\n  addProduct(b.stock,b.qualities,o.item,5);\n  add((b.legacyOrders??={})[o.role]??={},o.item,1);\n }");
 edit("  if(!item||!near()||b.generated&&!(s.localDialogue&&b.type==='smith'&&type==='withdraw'&&GEAR[item])||!['store','bank','smith'].includes(b.type)||b.type==='bank'&&item!=='gold'||b.type==='smith'&&(type!=='withdraw'||!own(GEAR,item))){err='Choose a nearby matching storehouse, bank, or forge output.';break;}\n  const from=type==='withdraw'?b.stock:p.pack,to=type==='withdraw'?p.pack:b.stock;\n  if(!shift(from,to,item,type==='withdraw'?Math.min(qty,freeAt(s,b,item)):qty)){err='None available here, or it is reserved for an order.';break;}",[
  "  if(!item||!near()||!['store','bank','smith'].includes(b.type)||b.type==='bank'&&item!=='gold'||b.type==='smith'&&(type!=='withdraw'||!own(GEAR,item))){err='Choose a nearby matching storehouse, bank, or forge output.';break;}",
  "  const owned=ownsProperty(s,p,b),yourOrder=b.type==='smith'?(b.legacyOrders?.[p.role]?.[item]??0):0;",
  "  if(!owned&&!(type==='withdraw'&&yourOrder)){err='That settlement’s stock is private. Buy goods from one of its vendors.';break;}",
  "  const from=type==='withdraw'?b.stock:p.pack,to=type==='withdraw'?p.pack:b.stock;",
  "  const earmarked=b.type==='smith'&&owned?Object.entries(b.legacyOrders??{}).reduce((sum,[r,bag])=>sum+(Number(r)!==p.role?(bag[item]??0):0),0):0;",
  "  const available=owned?Math.max(0,freeAt(s,b,item)-earmarked):Math.min(yourOrder,b.stock[item]??0);",
  "  const taken=shift(from,to,item,type==='withdraw'?Math.min(qty,available):qty);",
  "  if(!taken){err='None available here, or it is reserved for an order.';break;}",
  "  if(type==='withdraw'&&yourOrder){const bag=b.legacyOrders[p.role];add(bag,item,-Math.min(yourOrder,taken));if(!count(bag))delete b.legacyOrders[p.role];}"
 ].join('\n'));
 edit("else if(s.localDialogue&&b.generated&&!a.self&&a.source!=='pack')err='A foreign smith won’t draw from their town stock for you.';", "else if(!ownsProperty(s,p,b)&&!a.self&&a.source!=='pack')err='A foreign smith won’t draw from their town stock for you.';");
 edit("  if(!near()||b.type!=='market'||b.generated)err='Visit the settlement market.';", "  if(!near()||b.type!=='market'||!ownsProperty(s,p,b))err='Visit your settlement market to dispatch a caravan.';");
 edit("if(!near()||!o||o.abort||['done','cancelled'].includes(o.phase))", "if(!near()||!ownsProperty(s,p,b)||!o||o.abort||['done','cancelled'].includes(o.phase))");
 edit("b=>HOUSING.includes(b.type)&&Object.values(s.people).filter(p=>p.home===b.id)", "b=>HOUSING.includes(b.type)&&b.reservedHome==null&&Object.values(s.people).filter(p=>p.home===b.id)");
 edit(".filter(k=>HOUSING.includes(k.type)).reduce((v,a)=>v+BUILD[a.type][3],0)", ".filter(k=>HOUSING.includes(k.type)&&k.reservedHome==null).reduce((v,a)=>v+BUILD[a.type][3],0)");
 edit(" case 'sleep':err=startHeroRest(s,p,a.mode);", [
  " case 'reserveHome':{",
  "  if(!s.retribution||!b||b.hp<=0||!HOUSING.includes(b.type)||!ownsProperty(s,p,b)||p.ghost||houseLevel(p)||(!near()&&distance(p,doorPoint(b))>1.2))return msg(false,'Stand just inside or beside the door of housing you own.');",
  "  if(a.reserve===false){",
  "   if(b.reservedHome!==p.role)return msg(false,'You have not reserved this home.');",
  "   delete b.reservedHome;return msg(true,'This home is available to residents again.');",
  "  }",
  "  if(b.publicBeds||Object.values(s.people).some(n=>alive(n)&&n.home===b.id))return msg(false,'This home already belongs to its residents.');",
  "  if(Object.values(s.buildings).some(q=>q!==b&&q.hp>0&&q.reservedHome===p.role&&ownsProperty(s,p,q)))return msg(false,'Release your current home before reserving another.');",
  "  b.reservedHome=p.role;return msg(true,'This is now your private home.');",
  " }",
  " case 'sleep':err=startHeroRest(s,p,a.mode);"
 ].join('\n'));
 edit("case 'recruit':if(!near()||b.generated)", "case 'recruit':if(!near()||!ownsProperty(s,p,b))");
 edit("case 'muster':if(!near()||b.generated||role>2&&b.owner!==role)", "case 'muster':if(!near()||!ownsProperty(s,p,b))");
 return s;
}
