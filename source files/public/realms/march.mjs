// The pennant is an order marker, not an actor. Only accepted movement
// writes the bearing; aiming, guarding, knockback and stopping do not turn it.
const MARCH_LEAD=1.45, MARCH_FRONT=3.50, MARCH_COLUMNS=5, MARCH_SPACING=.72;
export function rememberMarchBearing(hero,dx,dy){
 const span=Math.hypot(dx,dy);
 if(!hero||!Number.isFinite(span)||span<1e-5)return false;
 hero.marchX=dx/span;hero.marchY=dy/span;return true;
}
export function marchHeading(hero){
 const x=hero?.marchX,y=hero?.marchY,len=Math.hypot(x,y);
 return Number.isFinite(len)&&len>.00001?{x:x/len,y:y/len}:{x:1,y:0};
}
export function marchBanner(hero){
 if(!hero||hero.offline||hero.ghost||hero.hp<=0||!Number.isFinite(hero.x+hero.y))return null;
 const h=marchHeading(hero);
 return {x:hero.x+h.x*MARCH_LEAD,y:hero.y+h.y*MARCH_LEAD,heading:h,role:hero.role};
}
export function marchPosition(formation,id,hero){
 const goal=marchBanner(hero),members=formation?.members;
 if(!goal||!members?.length)return null;
 const i=members.indexOf(id);
 if(i<0)return null;
 const columns=Math.min(MARCH_COLUMNS,members.length),row=Math.floor(i/columns);
 const first=row*columns,span=Math.min(columns,members.length-first);
 const front=MARCH_FRONT+Math.max(0,(formation.followOffset?.y??3)-3)+row*.73;
 const right=(formation.followOffset?.x??0)+(i-first-(span-1)*.5)*MARCH_SPACING;
 const h=goal.heading;
 return {x:goal.x-h.x*front+h.y*right,y:goal.y-h.y*front-h.x*right,heading:h};
}
// Remain near the king at normal/fast walk instead of steadily losing ground.
// This honors the world NPC speed setting; the bonus fades at the slot.
export function marchPace(s,hero,member,slot,option){
 const gap=Math.hypot(slot.x-member.x,slot.y-member.y);
 const haste=(hero.buffs?.fleet??0)>s.time||(hero.buffs?.rally??0)>s.time;
 const agility=(hero.stats?.agility??0)>=4;
 const pace=option(s,'playerSpeed')??1;
 const desired=5.02*pace*(haste?1.28:1)*(agility?1.08:1);
 return Math.max(2.8,Math.min(18,desired+Math.min(1.7,Math.max(0,gap-.85)*.19)));
}
export function marchBanners(s,poses){
 const seen=new Set(),out=[];
 for(const f of Object.values(s.formations??{})){
  if(f.order!=='follow'||seen.has(f.role)||!f.members?.some(id=>s.people?.[id]?.hp>0))continue;
  const hero=s.players?.[f.role];if(!hero)continue;
  const pose=poses?.get(hero.id);
  const point=marchBanner(pose?{...hero,...pose}:hero);
  if(point){seen.add(f.role);out.push(point);}
 }
 return out;
}
// x,y are the pole's screen-space foot. The cloth is legible at either
// projection, and is small enough not to cover the tiles troops walk over.
export function drawMarchPennant(ctx,x,y,scale){
 if(!Number.isFinite(x+y+scale)||scale<6)return;
 const h=Math.min(32,Math.max(14,scale*1.22)),w=h*.59;
 ctx.save();
 ctx.strokeStyle='#30271c';ctx.lineWidth=Math.max(2.4,h*.12);
 ctx.beginPath();ctx.moveTo(x,y+1);ctx.lineTo(x,y-h);ctx.stroke();
 ctx.strokeStyle='#e6c783';ctx.lineWidth=Math.max(1,h*.049);
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-h);ctx.stroke();
 ctx.fillStyle='#b86640';ctx.strokeStyle='#f6d790';
 ctx.beginPath();ctx.moveTo(x,y-h);ctx.lineTo(x+w,y-h+h*.10);
 ctx.lineTo(x+w*.62,y-h+h*.28);ctx.lineTo(x+w,y-h+h*.47);
 ctx.lineTo(x,y-h+h*.42);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.restore();
}
